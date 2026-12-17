// Multi-select property editing: shared-field policy, mixed-row marking,
// and whole-selection writes.
//
// A shared field is one whose value every selected part can carry. The grid
// marks a row mixed when the selection disagrees, so one part's value is never
// presented as the selection's, and one edit writes the whole selection.

import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { StudioObjectProperties } from '../src/components/studio/shell/StudioObjectProperties';
import { StudioSelectionNotice } from '../src/components/studio/shell/StudioSelectionNotice';
import {
  isSharedFieldMixed,
  mixedSharedFieldKeys,
  sharedFieldValue
} from '../src/engine/studio/sharedPropertyFields';
import { applyBatchOrSingleObjectUpdate } from '../src/pages/studio/studioPageActions';
import { part, plain } from './shellFixtures';

describe('Shared-field policy', () => {
  it('normalises engine defaults so unset and explicit default read the same', () => {
    const unset = part({ id: 'a' });
    const explicit = part({ id: 'b', material: 'plastic', transparency: 0, anchored: true, visible: true });

    expect(sharedFieldValue(unset, 'material')).toBe('plastic');
    expect(sharedFieldValue(unset, 'anchored')).toBe(true);
    expect(sharedFieldValue(unset, 'visible')).toBe(true);
    expect(isSharedFieldMixed([unset, explicit], 'material')).toBe(false);
    expect(isSharedFieldMixed([unset, explicit], 'anchored')).toBe(false);
    expect(isSharedFieldMixed([unset, explicit], 'transparency')).toBe(false);
  });

  it('detects a disagreement and ignores differences that are not real', () => {
    const red = part({ id: 'a', color: '#ff0000' });
    const blue = part({ id: 'b', color: '#0000ff' });
    const blueToo = part({ id: 'c', color: '#0000ff' });

    expect(isSharedFieldMixed([red, blue], 'color')).toBe(true);
    expect(isSharedFieldMixed([blue, blueToo], 'color')).toBe(false);
    expect(isSharedFieldMixed([red], 'color')).toBe(false);
  });

  it('compares attribute maps by content rather than key order', () => {
    const first = part({ id: 'a', attributes: { hp: 10, speed: 2 } });
    const second = part({ id: 'b', attributes: { speed: 2, hp: 10 } });
    const third = part({ id: 'c', attributes: { hp: 11, speed: 2 } });

    expect(isSharedFieldMixed([first, second], 'attributes')).toBe(false);
    expect(isSharedFieldMixed([first, third], 'attributes')).toBe(true);
  });

  it('collects every shared field the selection disagrees on', () => {
    const a = part({ id: 'a', color: '#ff0000', anchored: true });
    const b = part({ id: 'b', color: '#0000ff', anchored: false });

    const mixed = mixedSharedFieldKeys([a, b]);
    expect(mixed.has('color')).toBe(true);
    expect(mixed.has('anchored')).toBe(true);
    expect(mixed.has('material')).toBe(false);
    expect(mixedSharedFieldKeys([a]).size).toBe(0);
  });
});

describe('Multi-select property grid', () => {
  const renderGrid = (mixedKeys?: ReadonlySet<string>) =>
    renderToString(
      <StudioObjectProperties
        object={part({ id: 'a', color: '#ff0000' })}
        onUpdate={vi.fn()}
        mixedKeys={mixedKeys as never}
      />
    );

  it('marks a row mixed when the selection disagrees on its shared field', () => {
    const html = plain(renderGrid(new Set(['color'])));
    expect(html).toContain('Mixed');
  });

  it('leaves a single selection unmarked', () => {
    expect(plain(renderGrid())).not.toContain('Mixed');
  });

  it('shows a toggle with no definite state when the selection disagrees', () => {
    const html = renderGrid(new Set(['anchored']));
    expect(html).toContain('aria-checked="mixed"');
  });

  it('names the primary part and the shared groups in the selection notice', () => {
    const html = plain(renderToString(<StudioSelectionNotice count={3} primaryName="Wall" />));
    expect(html).toContain('3 parts selected');
    expect(html).toContain('editing Wall');
    // renderToString escapes the ampersand, so match the entity, not the raw text.
    expect(html).toContain('Appearance &amp; Behavior sync to all');
  });

  it('falls back to a generic label when the selection has no primary part', () => {
    const html = plain(renderToString(<StudioSelectionNotice count={2} primaryName={null} />));
    expect(html).toContain('editing the primary part');
  });
});

describe('Whole-selection writes', () => {
  it('writes a shared field to every selected part', () => {
    const updateObject = vi.fn();
    const selectedIds = ['obj_1', 'obj_2', 'obj_3'];

    applyBatchOrSingleObjectUpdate(selectedIds, 'obj_1', { color: '#ff0055' }, updateObject);
    expect(updateObject).toHaveBeenCalledTimes(3);
    expect(updateObject).toHaveBeenNthCalledWith(2, 'obj_2', { color: '#ff0055' });
  });

  it('keeps identity fields on the edited part alone', () => {
    const updateObject = vi.fn();

    applyBatchOrSingleObjectUpdate(['obj_1', 'obj_2'], 'obj_1', { name: 'Renamed' }, updateObject);
    expect(updateObject).toHaveBeenCalledTimes(1);
    expect(updateObject).toHaveBeenCalledWith('obj_1', { name: 'Renamed' });
  });

  it('keeps transform edits on the edited part alone', () => {
    const updateObject = vi.fn();

    applyBatchOrSingleObjectUpdate(
      ['obj_1', 'obj_2'],
      'obj_1',
      { position: { x: 1, y: 2, z: 3 } },
      updateObject
    );
    expect(updateObject).toHaveBeenCalledTimes(1);
  });
});
