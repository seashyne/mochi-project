import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { StudioScriptTab } from '../src/components/studio/StudioScriptTab';
import { StudioPropertiesPanel } from '../src/components/studio/shell/StudioPropertiesPanel';
import { STARTER_ENVIRONMENT } from '../src/engine/environment/environmentTypes';
import { shouldAutoRunNode } from '../src/engine/runtime/gameRuntimeHelpers';
import { isEditableScriptTabObject } from '../src/engine/studio/scriptTargetHelpers';
import type { StudioObject } from '../src/engine/studio/types';

function makeObj(overrides: Partial<StudioObject>): StudioObject {
  return {
    id: overrides.id ?? 'obj_1',
    name: overrides.name ?? 'Part',
    type: overrides.type ?? 'block',
    position: { x: 0, y: 0, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
    scale: { x: 2, y: 2, z: 2 },
    color: '#6366f1',
    ...overrides
  };
}

describe('Script-Object-First architecture & Full-Bleed Script IDE UX', () => {
  it('excludes SpawnLocation default boilerplate from Script IDE tabs', () => {
    const spawn = makeObj({
      id: 'spawn_1',
      name: 'SpawnLocation',
      type: 'spawn',
      luaScript: '-- Player spawn origin\nworld.setSpawnPoint(script.parent.position)'
    });
    expect(isEditableScriptTabObject(spawn)).toBe(false);
  });

  it('respects Enabled (visible !== false) on Script and LocalScript in shouldAutoRunNode', () => {
    const enabled = makeObj({ id: 's1', type: 'script', luaScript: 'print(1)', visible: true });
    const disabled = makeObj({ id: 's2', type: 'script', luaScript: 'print(1)', visible: false });
    const disabledLocal = makeObj({ id: 's3', type: 'local_script', luaScript: 'print(1)', visible: false });
    expect(shouldAutoRunNode(enabled)).toBe(true);
    expect(shouldAutoRunNode(disabled)).toBe(false);
    expect(shouldAutoRunNode(disabledLocal)).toBe(false);
  });

  it('renders Child Scripts list and +Script buttons in Part Properties without raw Lua textarea', () => {
    const block = makeObj({ id: 'blk_1', name: 'DoorPart', type: 'block' });
    const child = makeObj({
      id: 'scr_child',
      name: 'OpenDoor',
      type: 'script',
      parentId: 'blk_1',
      serviceId: 'workspace',
      luaScript: 'print("open")'
    });
    const html = renderToString(
      <StudioPropertiesPanel
        selectedObject={block}
        selectedService={null}
        selectedCount={1}
        objects={[block, child]}
        environment={STARTER_ENVIRONMENT}
        onEnvironmentChange={vi.fn()}
        onUpdateObject={vi.fn()}
        onAddObject={vi.fn()}
        onOpenInScriptEditor={vi.fn()}
      />
    );
    expect(html).not.toContain('<textarea');
    expect(html).toContain('OpenDoor');
    expect(html).toContain('Add child Script under DoorPart');
    expect(html).toContain('Add child LocalScript under DoorPart');
  });

  it('offers Convert action only when a legacy Part still carries custom inline luaScript', () => {
    const legacyBlock = makeObj({ id: 'blk_leg', name: 'OldBrick', type: 'block', luaScript: 'print("legacy")' });
    const html = renderToString(
      <StudioPropertiesPanel
        selectedObject={legacyBlock}
        selectedService={null}
        selectedCount={1}
        objects={[legacyBlock]}
        environment={STARTER_ENVIRONMENT}
        onEnvironmentChange={vi.fn()}
        onUpdateObject={vi.fn()}
        onAddObject={vi.fn()}
        onOpenInScriptEditor={vi.fn()}
      />
    );
    expect(html).toContain('Legacy inline script');
    expect(html).toContain('Convert');
    expect(html).not.toContain('<textarea');
  });

  it('renders full-bleed Script IDE with sidebar groups, breadcrumb, Templates dropdown, and status bar', () => {
    const block = makeObj({ id: 'blk_1', name: 'TrapFloor', type: 'block' });
    const childScript = makeObj({
      id: 'scr_1',
      name: 'KillBrick',
      type: 'script',
      parentId: 'blk_1',
      serviceId: 'workspace',
      luaScript: 'local part = script.Parent\nprint(part.Name)'
    });
    const serverScript = makeObj({
      id: 'srv_1',
      name: 'GameLoop',
      type: 'script',
      serviceId: 'serverscriptservice',
      luaScript: 'print("loop")'
    });
    const html = renderToString(
      <StudioScriptTab
        code="print('world')"
        onCodeChange={vi.fn()}
        objects={[block, childScript, serverScript]}
        activeScriptTargetId="scr_1"
        onSelectScriptTarget={vi.fn()}
        onObjectScriptChange={vi.fn()}
        onToggleScriptEnabled={vi.fn()}
        onRunTest={vi.fn()}
        onCreateScript={vi.fn()}
        isTesting={false}
        logs={[]}
        executionTimeMs={2.4}
        hasError={false}
        errorMessage={null}
        onClear={vi.fn()}
      />
    );
    expect(html).toContain('Script Explorer');
    expect(html).toContain('Server Scripts');
    expect(html).toContain('Part &amp; Object Scripts');
    expect(html).toContain('TrapFloor');
    expect(html).toContain('KillBrick');
    expect(html).toContain('Templates');
    expect(html).toContain('Enabled');
    expect(html).toContain('Luau 5.4');
    expect(html).toContain('2.4ms');
    expect(html).toContain('Ready');
  });
});
