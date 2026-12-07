// M5 unit & integration tests: real StudioScriptRunner target execution, Playtest/Player Runtime
// auto-run parity, ServerScriptService <-> serverManifest sync, non-geometry scripts, and compliance.

import { readFileSync } from 'fs';
import { join } from 'path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { StudioScriptRunner } from '../src/engine/runtime/studioScriptRunner';
import { shouldAutoRunNode } from '../src/engine/runtime/gameRuntimeHelpers';
import { buildRuntimeGlobals } from '../src/engine/runtime/luaGlobals';
import { buildObjectMesh, loadWorldFromManifest } from '../src/engine/scene/sceneLoader';
import { buildSyncedServerScripts } from '../src/pages/studio/useServerScriptSync';
import { StudioServerScriptsPanel } from '../src/components/studio/StudioServerScriptsPanel';
import { makeHeadlessRuntime, makeProdPart, makeRuntimeDeps, plain } from './e2e_prod_helpers';

const M5_FILES = [
  'src/engine/runtime/studioScriptRunner.ts',
  'src/engine/runtime/gameRuntime.ts',
  'src/engine/runtime/gameRuntimeHelpers.ts',
  'src/engine/runtime/luaGlobals.ts',
  'src/components/player/playWorldLoader.ts',
  'src/pages/studio/useStudioScriptRunner.ts',
  'src/pages/studio/useServerScriptSync.ts',
  'src/components/studio/StudioScriptTab.tsx',
  'src/components/studio/StudioServerScriptsPanel.tsx',
  'src/components/studio/StudioPublicToolboxPanel.tsx',
  'src/components/studio/shell/StudioToolboxPanel.tsx',
  'src/components/studio/shell/ribbonTypes.ts',
  'src/components/studio/shell/ribbonGroups.tsx',
  'src/components/studio/shell/StudioShell.tsx',
  'src/pages/StudioPage.tsx'
];

describe('M5 Usable Script System & Cross-System Integration', () => {
  it('StudioScriptRunner binds targetObjectId script.Parent and executes Instance.new against live Workspace', async () => {
    const runner = new StudioScriptRunner();
    const host = makeProdPart('door_1', 'block', { name: 'VaultDoor' });
    const childScript = makeProdPart('scr_door', 'script', { name: 'DoorLogic', parentId: 'door_1' });
    const code = [
      'local p = Instance.new("Part")',
      'p.Name = "SpawnedCheck"',
      'local found = Workspace:FindFirstChild("SpawnedCheck")',
      'print(script.Name .. ":" .. script.Parent.Name .. ":" .. tostring(found ~= nil))'
    ].join('\n');

    const summary = await runner.run(code, [host, childScript], 'scr_door');
    expect(summary.hasError).toBe(false);
    expect(
      runner.consoleSession.getSnapshot().entries.some((e) => e.message === 'DoorLogic:VaultDoor:true')
    ).toBe(true);
    runner.dispose();
  });

  it('GameRuntime.sync aligns with Playtest: skips boilerplate stubs, ModuleScripts, and Storage services', async () => {
    const objects = [
      makeProdPart('ws_s', 'script', { name: 'WsRun', serviceId: 'workspace', luaScript: 'print("ws_ok")' }),
      makeProdPart('sss_s', 'script', { name: 'SrvRun', serviceId: 'serverscriptservice', luaScript: 'print("sss_ok")' }),
      makeProdPart('ss_s', 'script', { name: 'HiddenSS', serviceId: 'serverstorage', luaScript: 'print("ss_bad")' }),
      makeProdPart('rs_s', 'script', { name: 'HiddenRS', serviceId: 'replicatedstorage', luaScript: 'print("rs_bad")' }),
      makeProdPart('mod_s', 'module_script', { name: 'ModLib', serviceId: 'replicatedstorage', luaScript: 'print("mod_bad"); return {}' }),
      makeProdPart('stub_b', 'block', { name: 'PlainBlock', luaScript: '-- Solid static geometry block\nprint("Block placed")' })
    ];

    expect(shouldAutoRunNode(objects[0])).toBe(true);
    expect(shouldAutoRunNode(objects[1])).toBe(true);
    expect(shouldAutoRunNode(objects[2])).toBe(false);
    expect(shouldAutoRunNode(objects[3])).toBe(false);
    expect(shouldAutoRunNode(objects[4])).toBe(false);
    expect(shouldAutoRunNode(objects[5])).toBe(false);

    const { scene, physics, runtime, logs } = makeHeadlessRuntime();
    const loaded = loadWorldFromManifest(scene, JSON.stringify({ objects }), physics);
    runtime.sync(loaded.objects, loaded.bindings);
    await runtime.whenIdle();
    const msgs = logs.map((l) => l.message);
    expect(msgs).toContain('ws_ok');
    expect(msgs).toContain('sss_ok');
    for (const forbidden of ['ss_bad', 'rs_bad', 'mod_bad', 'Block placed']) {
      expect(msgs).not.toContain(forbidden);
    }
    runtime.dispose();
  });

  it('ModuleScript resolves script.Parent and script object types spawn zero solid geometry meshes', () => {
    const folder = makeProdPart('f_lib', 'folder', { name: 'SharedLib', serviceId: 'replicatedstorage' });
    const mod = makeProdPart('m_1', 'module_script', { name: 'Util', parentId: 'f_lib', serviceId: 'replicatedstorage' });
    const { runtime, logs } = makeHeadlessRuntime([folder, mod]);
    const globals = buildRuntimeGlobals(runtime.world.get('m_1')!, makeRuntimeDeps(runtime.world, logs));
    const scriptGlobal = globals.script as { ClassName: string; Parent: { Name: string } };
    expect(scriptGlobal.ClassName).toBe('ModuleScript');
    expect(scriptGlobal.Parent.Name).toBe('SharedLib');
    runtime.dispose();

    for (const kind of ['script', 'local_script', 'module_script'] as const) {
      const built = buildObjectMesh(makeProdPart(`s_${kind}`, kind));
      let meshCount = 0;
      built.traverse((child) => {
        if (child instanceof THREE.Mesh) meshCount += 1;
      });
      expect(meshCount).toBe(0);
    }
  });

  it('buildSyncedServerScripts mirrors ServerScriptService objects into serverManifest without duplicates', () => {
    const docObjs = [
      makeProdPart('srv_1', 'script', { name: 'RoundManager', serviceId: 'serverscriptservice', luaScript: 'print("v2")' }),
      makeProdPart('ws_1', 'script', { name: 'DoorScript', serviceId: 'workspace', luaScript: 'print("door")' })
    ];
    const manifestScripts = [
      { id: 'srv_1', name: 'OldName', code: 'print("v1")', enabled: false },
      { id: 'legacy_2', name: 'LegacySrv', code: 'print("legacy")', enabled: true }
    ];
    const synced = buildSyncedServerScripts(docObjs, manifestScripts);
    expect(synced).toHaveLength(2);
    expect(synced[0]).toEqual({ id: 'srv_1', name: 'RoundManager', code: 'print("v2")', enabled: false });
    expect(synced[1]).toEqual({ id: 'legacy_2', name: 'LegacySrv', code: 'print("legacy")', enabled: true });

    const html = plain(
      renderToString(
        <StudioServerScriptsPanel
          serverScripts={synced}
          remoteEvents={[]}
          errors={[]}
          onAddScript={vi.fn()}
          onUpdateScript={vi.fn()}
          onRemoveScript={vi.fn()}
          onAddEvent={vi.fn()}
          onUpdateEvent={vi.fn()}
          onRemoveEvent={vi.fn()}
          onValidate={vi.fn()}
          onOpenInEditor={vi.fn()}
        />
      )
    );
    expect(html).toContain('RoundManager');
    expect(html).toContain('Open in Luau Script Editor');
  });

  it('all M5 files obey line ceilings, Studio token rules, and zero Unicode emojis', () => {
    const forbiddenTokens =
      /(\b(bg|text|border|accent)-(emerald|amber|rose|violet|indigo|sky|red|green|purple|pink|orange|slate|gray|zinc|neutral)-[0-9]{3})|mochi-input|mochi-btn-primary|shadow-mochi-cyan/;
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    for (const rel of M5_FILES) {
      const content = readFileSync(join(__dirname, '..', rel), 'utf-8');
      const lineCount = content.split('\n').length;
      if (rel === 'src/pages/StudioPage.tsx') {
        expect(lineCount, `${rel} exceeded 275 lines`).toBeLessThanOrEqual(275);
      } else {
        expect(lineCount, `${rel} exceeded 300 lines`).toBeLessThanOrEqual(300);
      }
      expect(content, `${rel} has forbidden CSS class`).not.toMatch(forbiddenTokens);
      expect(content, `${rel} contains Unicode emoji`).not.toMatch(emojiRegex);
    }
  });
});
