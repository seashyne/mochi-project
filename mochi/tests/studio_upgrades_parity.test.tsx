// Regression and parity tests for the Studio upgrade suite:
// 1. Main Studio scriptCode execution in Playtest
// 2. StudioAdvancedInspector (Terrain, Joint Constraint, Particle Emitter) in Properties dock
// 3. Multi-select batch Appearance & Behavior editing
// 4. Multi-script tab switcher (World Script, ModuleScripts, Part scripts) in StudioScriptTab
// 5. Full Command Bar (`insert <type>`, `time <h>`, `bake`, `export`, `import`, live Luau)
// 6. UV2 Lightmap Baker Studio orchestration & `.mochi` archive parser
// 7. Post-processing (Bloom & Color Grading) in EnvironmentState and Lighting service schema

import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

import { StudioPropertiesPanel } from '../src/components/studio/shell/StudioPropertiesPanel';
import { buildServicePropertyGroups } from '../src/components/studio/shell/servicePropertySchema';
import { StudioScriptTab } from '../src/components/studio/StudioScriptTab';
import {
  normalizeEnvironmentState,
  STARTER_ENVIRONMENT
} from '../src/engine/environment/environmentTypes';
import { PhysicsWorld } from '../src/engine/physics';
import { RuntimeWorld } from '../src/engine/runtime/objectRegistry';
import { startPlaytestScripts } from '../src/engine/runtime/playtestHelpers';
import { SessionConsole } from '../src/engine/runtime/sessionConsole';
import type { ScriptContext } from '../src/engine/runtime/scriptContext';
import {
  applyBatchOrSingleObjectUpdate,
  executeStudioCommand,
  parseStudioArchiveJson,
  runStudioLightmapBake
} from '../src/pages/studio/studioPageActions';
import { part } from './shellFixtures';

describe('Studio Upgrades Parity Suite', () => {
  it('renders StudioAdvancedInspector for terrain, constraint, and particle objects in Properties dock', () => {
    const terrainHtml = renderToString(
      <StudioPropertiesPanel
        selectedObject={part({ id: 't1', name: 'Hills', type: 'terrain' })}
        selectedService={null}
        selectedCount={1}
        objects={[]}
        environment={STARTER_ENVIRONMENT}
        onEnvironmentChange={vi.fn()}
        onUpdateObject={vi.fn()}
        onOpenInScriptEditor={vi.fn()}
      />
    );
    expect(terrainHtml).toContain('Terrain Grid');
    expect(terrainHtml).toContain('Regenerate hills');
    expect(terrainHtml).toContain('Add child Script under Hills');
    expect(terrainHtml).not.toContain('<textarea');

    const particleHtml = renderToString(
      <StudioPropertiesPanel
        selectedObject={part({ id: 'p1', name: 'Sparks', type: 'particle' })}
        selectedService={null}
        selectedCount={1}
        objects={[]}
        environment={STARTER_ENVIRONMENT}
        onEnvironmentChange={vi.fn()}
        onUpdateObject={vi.fn()}
      />
    );
    expect(particleHtml).toContain('FX Presets');
    expect(particleHtml).toContain('Rate / sec');

    const jointHtml = renderToString(
      <StudioPropertiesPanel
        selectedObject={part({ id: 'j1', name: 'BridgeSpring', type: 'constraint' })}
        selectedService={null}
        selectedCount={1}
        objects={[part({ id: 'a', name: 'PartA' }), part({ id: 'b', name: 'PartB' })]}
        environment={STARTER_ENVIRONMENT}
        onEnvironmentChange={vi.fn()}
        onUpdateObject={vi.fn()}
      />
    );
    expect(jointHtml).toContain('Joint Settings');
    expect(jointHtml).toContain('Attachment A');
  });

  it('batch-updates shared Appearance and Behavior fields across multi-selection while keeping identity single', () => {
    const updateObject = vi.fn();
    const selectedIds = ['obj_1', 'obj_2', 'obj_3'];

    applyBatchOrSingleObjectUpdate(selectedIds, 'obj_1', { color: '#ff0055', anchored: false }, updateObject);
    expect(updateObject).toHaveBeenCalledTimes(3);
    expect(updateObject).toHaveBeenNthCalledWith(1, 'obj_1', { color: '#ff0055', anchored: false });
    expect(updateObject).toHaveBeenNthCalledWith(2, 'obj_2', { color: '#ff0055', anchored: false });
    expect(updateObject).toHaveBeenNthCalledWith(3, 'obj_3', { color: '#ff0055', anchored: false });

    updateObject.mockClear();
    applyBatchOrSingleObjectUpdate(selectedIds, 'obj_1', { name: 'RenamedOnlyPrimary' }, updateObject);
    expect(updateObject).toHaveBeenCalledTimes(1);
    expect(updateObject).toHaveBeenCalledWith('obj_1', { name: 'RenamedOnlyPrimary' });
  });

  it('renders multi-script tab switcher in StudioScriptTab for World Script, ModuleScripts, and Part scripts', () => {
    const objects = [
      part({ id: 'mod_math', name: 'MathUtils', type: 'module_script', luaScript: 'return { add = function(a,b) return a+b end }' }),
      part({ id: 'coin_1', name: 'SpinCoin', type: 'coin', luaScript: 'script.parent.rotateY(90)' })
    ];
    const html = renderToString(
      <StudioScriptTab
        code="print('world')"
        onCodeChange={vi.fn()}
        objects={objects}
        activeScriptTargetId="mod_math"
        onSelectScriptTarget={vi.fn()}
        onObjectScriptChange={vi.fn()}
        onRunTest={vi.fn()}
        isTesting={false}
        logs={[]}
        executionTimeMs={null}
        hasError={false}
        errorMessage={null}
        onClear={vi.fn()}
      />
    );
    expect(html).toContain('main.luau (World)');
    expect(html).toContain('MathUtils');
    expect(html).toContain('ModuleScript');
    expect(html).toContain('SpinCoin');
    expect(html).toContain('Luau 5.4');
  });

  it('executes command bar insert aliases, time changes, bake/export/import, and live Luau snippets', () => {
    const onAddObject = vi.fn().mockReturnValue('obj_new_1');
    const onEnvironmentChange = vi.fn();
    const onBakeLightmap = vi.fn();
    const onExportProject = vi.fn();
    const onImportProject = vi.fn();
    const onRunLua = vi.fn().mockResolvedValue(undefined);
    const log = vi.fn();

    const baseCtx = {
      onPlay: vi.fn(),
      onStop: vi.fn(),
      onSave: vi.fn(),
      onPublish: vi.fn(),
      onClearLogs: vi.fn(),
      onSelectAll: vi.fn(),
      onUndo: vi.fn(),
      onRedo: vi.fn(),
      onDeleteSelection: vi.fn(),
      onDuplicateSelection: vi.fn(),
      onAddObject,
      onBakeLightmap,
      onExportProject,
      onImportProject,
      onEnvironmentChange,
      onRunLua,
      log
    };

    executeStudioCommand('insert block', baseCtx);
    expect(onAddObject).toHaveBeenCalledWith('block');

    executeStudioCommand('insert modulescript', baseCtx);
    expect(onAddObject).toHaveBeenCalledWith('module_script');

    executeStudioCommand('add proximityprompt', baseCtx);
    expect(onAddObject).toHaveBeenCalledWith('proximity_prompt');

    executeStudioCommand('time 18', baseCtx);
    expect(onEnvironmentChange).toHaveBeenCalled();

    executeStudioCommand('bake lightmap', baseCtx);
    expect(onBakeLightmap).toHaveBeenCalledTimes(1);

    executeStudioCommand('export', baseCtx);
    expect(onExportProject).toHaveBeenCalledTimes(1);

    executeStudioCommand('import', baseCtx);
    expect(onImportProject).toHaveBeenCalledTimes(1);

    executeStudioCommand("print('hello from command bar')", baseCtx);
    expect(onRunLua).toHaveBeenCalledWith("print('hello from command bar')");
  });

  it('bakes UV2 lightmaps from Studio static geometry and logs utilization', async () => {
    const log = vi.fn();
    const res = await runStudioLightmapBake({
      objects: [
        part({ id: 'b1', type: 'block', scale: { x: 8, y: 1, z: 8 }, position: { x: 0, y: 0, z: 0 } }),
        part({ id: 'b2', type: 'platform', scale: { x: 4, y: 1, z: 4 }, position: { x: 2, y: 3, z: 2 } })
      ],
      environment: STARTER_ENVIRONMENT,
      log
    });
    expect(res).not.toBeNull();
    expect(res?.packedCount).toBe(2);
    expect((res?.texelsBaked ?? 0) > 0).toBe(true);
    expect(log).toHaveBeenCalledWith('success', 'Lightmap', expect.stringContaining('Baked UV2 lightmap'));
  });

  it('parses and normalizes .mochi project archives including post-processing settings', () => {
    const json = JSON.stringify({
      format: 'mochi-studio-project-v1',
      title: 'Cyber Arena',
      slug: 'cyber-arena',
      versionNumber: '1.2.0',
      description: 'Competitive arena',
      objects: [part({ id: 'arena_floor' })],
      scriptCode: 'print("arena ready")',
      environment: {
        ...STARTER_ENVIRONMENT,
        bloomEnabled: true,
        bloomIntensity: 1.25,
        saturation: 1.15,
        contrast: 1.1,
        tintColor: '#ffe0f0'
      }
    });
    const parsed = parseStudioArchiveJson(json);
    expect(parsed?.title).toBe('Cyber Arena');
    expect(parsed?.objects).toHaveLength(1);
    expect(parsed?.environment.bloomEnabled).toBe(true);
    expect(parsed?.environment.bloomIntensity).toBe(1.25);
    expect(parsed?.environment.saturation).toBe(1.15);
    expect(parsed?.environment.tintColor).toBe('#ffe0f0');
    expect(parseStudioArchiveJson('not-json')).toBeNull();
  });

  it('exposes Bloom and Color Grading rows in Lighting service schema while preserving group titles', () => {
    const onChange = vi.fn();
    const groups = buildServicePropertyGroups('lighting', {
      environment: normalizeEnvironmentState(
        { ...STARTER_ENVIRONMENT, bloomEnabled: true, bloomIntensity: 0.8 },
        () => true
      ),
      onEnvironmentChange: onChange,
      objects: []
    });
    expect(groups.map((g) => g.title)).toEqual(['Data', 'Appearance', 'Sun']);
    const appearanceKeys = groups[1].rows.map((r) => r.key);
    expect(appearanceKeys).toEqual(
      expect.arrayContaining(['bloomEnabled', 'bloomIntensity', 'bloomThreshold', 'saturation', 'contrast', 'tintColor'])
    );
  });

  it('runs both per-part luaScript and main Studio scriptCode in startPlaytestScripts', async () => {
    const scene = new THREE.Scene();
    const physics = new PhysicsWorld();
    const world = new RuntimeWorld(scene, physics);
    world.spawn(part({ id: 'p1', name: 'PartScripted', luaScript: '_G.partRan = 10' }));

    const consoleSession = new SessionConsole();
    const contexts: ScriptContext[] = [];
    const logs: string[] = [];
    const deps = {
      world,
      player: {
        getPosition: () => ({ x: 0, y: 2, z: 0 }),
        setPosition: () => undefined,
        getVelocity: () => ({ x: 0, y: 0, z: 0 }),
        setVelocity: () => undefined,
        getSpawnPoint: () => ({ x: 0, y: 2, z: 0 }),
        setSpawnPoint: () => undefined
      },
      audio: { play: () => undefined, stopAll: () => undefined, setMuted: () => undefined, isMuted: () => false },
      state: {
        addScore: () => undefined,
        getScore: () => 0,
        showNotification: () => undefined,
        getSnapshot: () => ({ scores: {}, notification: null })
      },
      log: (_level: string, msg: string) => logs.push(msg),
      setSpawnPoint: () => undefined,
      getSpawnPoint: () => ({ x: 0, y: 2, z: 0 }),
      getTime: () => 0
    };

    await startPlaytestScripts({
      world,
      deps: deps as never,
      consoleSession,
      contexts,
      state: STARTER_ENVIRONMENT,
      mainScriptCode: 'print("main_studio_script_executed")'
    });

    expect(contexts).toHaveLength(2);
    expect(logs).toContain('main_studio_script_executed');
    contexts.forEach((c) => c.dispose());
  });
});
