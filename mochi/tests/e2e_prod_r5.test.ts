// Opaque-box E2E tests (Tiers 1-3) for R5 (Usable Script System, Luau Runtime Parity,
// Server Scripts & Cross-System Sync) and R3 x R5 pairwise combinations.

import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { computeExplorerVisibility } from '../src/components/studio/shell/explorerFilter';
import { collectClipboard, remapClipboard } from '../src/engine/studio/studioClipboard';
import { StudioScriptRunner } from '../src/engine/runtime/studioScriptRunner';
import { buildRuntimeGlobals } from '../src/engine/runtime/luaGlobals';
import { startPlaytestScripts } from '../src/engine/runtime/playtestHelpers';
import { SessionConsole } from '../src/engine/runtime/sessionConsole';
import { ScriptContext } from '../src/engine/runtime/scriptContext';
import { loadWorldFromManifest, parseManifestObjects } from '../src/engine/scene/sceneLoader';
import { StudioScriptTab } from '../src/components/studio/StudioScriptTab';
import { StudioPublicToolboxPanel } from '../src/components/studio/StudioPublicToolboxPanel';
import { COMMUNITY_STARTER_PREFABS, instantiateToolboxEntry } from '../src/components/studio/toolboxCommunityPrefabs';
import { StudioServerScriptsPanel } from '../src/components/studio/StudioServerScriptsPanel';
import { normalizeServerManifest, serializeServerManifest } from '../src/engine/scripting/serverManifest';
import { isEditableScriptTabObject } from '../src/engine/studio/scriptTargetHelpers';
import { resolvePlayableGameDetails } from '../src/components/player/playWorldLoader';
import { STARTER_ENVIRONMENT } from '../src/engine/environment/environmentTypes';
import {
  makeHeadlessRuntime, makeProdPart, makeRuntimeDeps, mockJsonResponse,
  plain, withMockFetchAsync
} from './e2e_prod_helpers';

describe('E2E Production R5: Usable Script System & Cross-System Integration', () => {
  describe('Tier 1: R5 Core Happy Path', () => {
    it('T1-R5-1: StudioScriptRunner executes Luau against live objects and records logs', async () => {
      const runner = new StudioScriptRunner();
      const summary = await runner.run(
        'local p = world.findPart("TargetBlock")\np.Transparency = 0.5\nprint("ok:" .. p.Name .. ":" .. tostring(p.Transparency))',
        [makeProdPart('part_live', 'block', { name: 'TargetBlock' })]
      );
      expect(summary.hasError).toBe(false);
      expect(runner.consoleSession.getSnapshot().entries.some((e) => e.message.includes('ok:TargetBlock:0.5'))).toBe(true);
      runner.dispose();
    });

    it('T1-R5-2: buildRuntimeGlobals binds Script.Parent, ClassName (including ModuleScript), and require()', async () => {
      const { runtime, logs } = makeHeadlessRuntime([
        makeProdPart('parent_part', 'block', { name: 'HostPart' }),
        makeProdPart('child_scr', 'script', { name: 'ChildScr', parentId: 'parent_part' }),
        makeProdPart('mod_1', 'module_script', { name: 'MathLib', serviceId: 'replicatedstorage', luaScript: 'local M = {}\nfunction M.double(n) return n * 2 end\nreturn M' })
      ]);
      const deps = makeRuntimeDeps(runtime.world, logs);
      expect((buildRuntimeGlobals(runtime.world.get('mod_1')!, deps).script as { ClassName: string }).ClassName).toBe('ModuleScript');
      const ctx = new ScriptContext({
        node: runtime.world.get('child_scr')!,
        code: 'local m = require("MathLib")\nprint(script.Parent.Name .. ":" .. tostring(m.double(7)))',
        deps
      });
      await ctx.start();
      expect(logs.some((l) => l.message === 'HostPart:14')).toBe(true);
      ctx.dispose();
      runtime.dispose();
    });

    it('T1-R5-3: startPlaytestScripts runs Workspace/ServerScriptService scripts and skips ModuleScript/stubs/Storage', async () => {
      const { runtime, logs } = makeHeadlessRuntime([
        makeProdPart('ws_scr', 'script', { name: 'WsScr', serviceId: 'workspace', luaScript: 'print("ws_ran")' }),
        makeProdPart('sss_scr', 'script', { name: 'SrvScr', serviceId: 'serverscriptservice', luaScript: 'print("sss_ran")' }),
        makeProdPart('rep_mod', 'module_script', { name: 'RepMod', serviceId: 'replicatedstorage', luaScript: 'print("mod_ran"); return {}' }),
        makeProdPart('ss_scr', 'script', { name: 'HiddenScr', serviceId: 'serverstorage', luaScript: 'print("ss_ran")' }),
        makeProdPart('stub_blk', 'block', { name: 'PlainBlock', luaScript: '-- Solid static geometry block\nprint("Block placed")' })
      ]);
      const contexts: ScriptContext[] = [];
      await startPlaytestScripts({ world: runtime.world, deps: makeRuntimeDeps(runtime.world, logs), consoleSession: new SessionConsole(), contexts, state: STARTER_ENVIRONMENT });
      const msgs = logs.map((l) => l.message);
      expect(msgs).toContain('ws_ran');
      expect(msgs).toContain('sss_ran');
      for (const skipped of ['mod_ran', 'ss_ran', 'Block placed']) expect(msgs).not.toContain(skipped);
      contexts.forEach((c) => c.dispose());
      runtime.dispose();
    });

    it('T1-R5-4: StudioScriptTab and StudioPublicToolboxPanel render tabs, breadcrumbs, +Script, and script insert', () => {
      const scr = makeProdPart('scr_1', 'script', { name: 'GameLoop', serviceId: 'serverscriptservice', luaScript: 'print(1)' });
      const html = plain(renderToString(React.createElement(StudioScriptTab, {
        code: 'print(0)', onCodeChange: vi.fn(), objects: [scr], activeScriptTargetId: 'scr_1',
        onSelectScriptTarget: vi.fn(), onObjectScriptChange: vi.fn(), onRunTest: vi.fn(),
        onCreateScript: vi.fn(), isTesting: false, logs: [], executionTimeMs: null,
        hasError: false, errorMessage: null, onClear: vi.fn()
      })));
      for (const tok of ['main.luau (World)', 'GameLoop', 'ServerScriptService', 'title="Create new Server Script in ServerScriptService"', 'title="Create new LocalScript in StarterPlayer"']) {
        expect(html).toContain(tok);
      }
      const noCreateHtml = plain(renderToString(React.createElement(StudioScriptTab, {
        code: 'print(0)', onCodeChange: vi.fn(), objects: [scr], activeScriptTargetId: 'scr_1',
        onSelectScriptTarget: vi.fn(), onObjectScriptChange: vi.fn(), onRunTest: vi.fn(),
        isTesting: false, logs: [], executionTimeMs: null,
        hasError: false, errorMessage: null, onClear: vi.fn()
      })));
      expect(noCreateHtml).not.toContain('title="Create new Server Script in ServerScriptService"');
      const scriptEntry = COMMUNITY_STARTER_PREFABS.find((item) => item.kind === 'script');
      expect(Boolean(scriptEntry?.payload.luaScript)).toBe(true);
      const tbHtml = plain(renderToString(React.createElement(StudioPublicToolboxPanel, {
        token: null, onInsertObject: vi.fn(), onInsertScript: vi.fn()
      })));
      for (const tok of ['Search Toolbox', 'Turbo Speed Boost Script', 'by LuauLab', 'draggable="false"', '<option value="script">Scripts</option>']) {
        expect(tbHtml).toContain(tok);
      }
      const inserted = vi.fn();
      expect(instantiateToolboxEntry(scriptEntry!, inserted)).toBe(1);
      expect(inserted).toHaveBeenCalledWith('jump_pad', expect.objectContaining({ name: 'SpeedPad', luaScript: expect.stringContaining('player.setVelocity') }));
    });

    it('T1-R5-5: StudioServerScriptsPanel and serverManifest validation manage server scripts & remote events', () => {
      const norm = normalizeServerManifest({
        serverScripts: [{ id: 'srv_1', name: 'RoundLoop', code: 'print("srv")', enabled: true }],
        remoteEvents: [{ id: 'ev_1', name: 'ScoreChanged', direction: 'toClient', rateLimitPerSecond: 10 }]
      });
      expect(norm.errors).toEqual([]);
      expect(JSON.parse(serializeServerManifest(norm.serverScripts, norm.remoteEvents)).serverScripts).toHaveLength(1);
      const html = plain(renderToString(React.createElement(StudioServerScriptsPanel, {
        serverScripts: norm.serverScripts, remoteEvents: norm.remoteEvents, errors: [],
        onAddScript: vi.fn(), onUpdateScript: vi.fn(), onRemoveScript: vi.fn(),
        onAddEvent: vi.fn(), onUpdateEvent: vi.fn(), onRemoveEvent: vi.fn(), onValidate: vi.fn()
      })));
      expect(html).toContain('RoundLoop');
      expect(html).toContain('ScoreChanged');
    });
  });

  describe('Tier 2: R5 Boundaries, Guards & Edge Cases', () => {
    it('T2-R5-1: StudioScriptRunner captures syntax/runtime Luau errors and cleans up on dispose', async () => {
      const runner = new StudioScriptRunner();
      const err = await runner.run('local broken = (', []);
      expect(err.hasError && Boolean(err.errorMessage)).toBe(true);
      runner.dispose();
    });

    it('T2-R5-2: parseManifestObjects preserves serviceId so game:GetService resolves children in Runtime', async () => {
      const raw = JSON.stringify({
        objects: [
          makeProdPart('rep_cfg', 'folder', { name: 'SharedConfig', serviceId: 'replicatedstorage' }),
          makeProdPart('srv_1', 'script', { name: 'MainServer', serviceId: 'serverscriptservice', luaScript: 'local cfg = game:GetService("ReplicatedStorage"):FindFirstChild("SharedConfig")\nprint(cfg and cfg.Name or "MISSING")' })
        ]
      });
      expect(parseManifestObjects(raw).find((o) => o.id === 'rep_cfg')?.serviceId).toBe('replicatedstorage');
      const { scene, physics, runtime, logs } = makeHeadlessRuntime();
      const loaded = loadWorldFromManifest(scene, raw, physics);
      runtime.sync(loaded.objects, loaded.bindings);
      await runtime.whenIdle();
      expect(logs.some((l) => l.message === 'SharedConfig')).toBe(true);
      runtime.dispose();
    });

    it('T2-R5-3: Empty world scripts and ModuleScript are never auto-executed in GameRuntime', async () => {
      const { scene, physics, runtime, logs } = makeHeadlessRuntime();
      const loaded = loadWorldFromManifest(scene, JSON.stringify({ objects: [makeProdPart('m_only', 'module_script', { name: 'M', luaScript: 'print("SHOULD_NOT_RUN"); return {}' })] }), physics);
      runtime.runWorldScript('   \n  ');
      runtime.sync(loaded.objects, loaded.bindings);
      await runtime.whenIdle();
      expect(runtime.world.get('world_script')).toBeUndefined();
      expect(logs.some((l) => l.message === 'SHOULD_NOT_RUN')).toBe(false);
      runtime.dispose();
    });

    it('T2-R5-4: resolvePlayableGameDetails gracefully handles missing manifest or failed API fetch', async () => {
      expect((await resolvePlayableGameDetails(null)).gameMeta).toBeNull();
      const stubGame = { id: 'missing_g', slug: 'missing_g', title: 'G' } as never;
      await withMockFetchAsync(async () => mockJsonResponse({ error: 'Not found' }, 404), async () => {
        expect((await resolvePlayableGameDetails(stubGame)).gameMeta).toEqual(stubGame);
      });
    });

    it('T2-R5-5: isEditableScriptTabObject excludes plain unscripted blocks but includes real scripts', () => {
      expect(isEditableScriptTabObject(makeProdPart('b1', 'block', { luaScript: '-- Solid static geometry block\nprint("Block placed")' }))).toBe(false);
      expect(isEditableScriptTabObject(makeProdPart('s1', 'script', { luaScript: '' }))).toBe(true);
      expect(isEditableScriptTabObject(makeProdPart('b2', 'block', { luaScript: 'print("custom")' }))).toBe(true);
    });
  });

  describe('Tier 3: R3 x R5 Pairwise Combinations', () => {
    it('T3-R3xR5-1: Insert block+script -> filter scripts -> ScriptTab -> ScriptRunner -> loadWorldFromManifest sync', async () => {
      const blk = makeProdPart('blk_1', 'block', { name: 'DoorPart', serviceId: 'workspace' });
      const scr = makeProdPart('scr_1', 'script', { name: 'DoorScript', parentId: 'blk_1', serviceId: 'workspace', luaScript: 'script.Parent.Transparency = 0.5\nprint("door_ready")' });
      const vis = computeExplorerVisibility([blk, scr], '', 'scripts');
      expect(vis.visibleIds?.has('blk_1') && vis.visibleIds?.has('scr_1')).toBe(true);
      const tabHtml = plain(renderToString(React.createElement(StudioScriptTab, {
        code: '', onCodeChange: vi.fn(), objects: [blk, scr], activeScriptTargetId: 'scr_1',
        onSelectScriptTarget: vi.fn(), onRunTest: vi.fn(), isTesting: false, logs: [],
        executionTimeMs: null, hasError: false, errorMessage: null, onClear: vi.fn()
      })));
      expect(tabHtml).toContain('DoorScript');
      expect(tabHtml).toContain('DoorPart');
      const { scene, physics, runtime, logs } = makeHeadlessRuntime();
      const loaded = loadWorldFromManifest(scene, JSON.stringify({ objects: [blk, scr] }), physics);
      runtime.sync(loaded.objects, loaded.bindings);
      await runtime.whenIdle();
      expect(logs.some((l) => l.message === 'door_ready')).toBe(true);
      runtime.dispose();
    });

    it('T3-R3xR5-2: Clipboard duplicate of ReplicatedStorage ModuleScript + ServerScript executes require() in Runtime', async () => {
      const mod = makeProdPart('mod_a', 'module_script', { name: 'Calc', serviceId: 'replicatedstorage', luaScript: 'return { add = function(a, b) return a + b end }' });
      const srv = makeProdPart('srv_a', 'script', { name: 'Runner', serviceId: 'serverscriptservice', luaScript: 'local c = require("Calc")\nprint("sum=" .. tostring(c.add(4, 5)))' });
      let i = 0;
      const duped = remapClipboard(collectClipboard([mod, srv], ['mod_a', 'srv_a']), (t) => `${t}_d_${++i}`);
      const { scene, physics, runtime, logs } = makeHeadlessRuntime();
      const loaded = loadWorldFromManifest(scene, JSON.stringify({ objects: duped }), physics);
      runtime.sync(loaded.objects, loaded.bindings);
      await runtime.whenIdle();
      expect(logs.filter((l) => l.message === 'sum=9')).toHaveLength(1);
      runtime.dispose();
    });
  });
});
