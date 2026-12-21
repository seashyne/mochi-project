import { describe, expect, it, vi } from 'vitest';
import { EditorState } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import { syntaxTree } from '@codemirror/language';
import { luauLanguage } from '../src/components/studio/editor/luauLanguage';
import { luauTypeTooltip } from '../src/components/studio/editor/luauHover';
import { luauTypeWarnings } from '../src/components/studio/editor/luauTypeWarnings';

describe('Luau editor intelligence', () => {
  it('highlights Luau syntax and keeps brackets in strings out of nested interpolations', () => {
    const doc = 'export type Count = number\nlocal n: Count = 0b10_10\n'
      + 'local s = `{if true then `{buffer.len(x)}` else "}" } text`\n'
      + '--[[ continue\nstill string ` ]]\ncontinue';
    const state = EditorState.create({ doc, extensions: luauLanguage });
    const nodeName = (value: string, index = doc.indexOf(value)) => syntaxTree(state).resolveInner(index, 1).name;
    expect(nodeName('export')).toBe('keyword');
    expect(nodeName('number')).toBe('luauType');
    expect(nodeName('0b10_10')).toBe('number');
    expect(nodeName('buffer.len')).toBe('variableName.standard');
    expect(nodeName(' text')).toBe('string');
    expect(nodeName('continue')).toBe('comment');
    expect(nodeName('continue', doc.lastIndexOf('continue'))).toBe('keyword');
  });

  it('inspects a tracked symbol and skips comments and nocheck documents', async () => {
    const doc = '--!strict\nlocal stats = { speed = 100 }\nprint(stats.speed)\n-- stats';
    const view = {
      state: EditorState.create({ doc, extensions: luauLanguage })
    } as EditorView;
    const result = await luauTypeTooltip(view, doc.indexOf('stats') + 1, 1);
    expect(result?.pos).toBe(doc.indexOf('stats'));
    expect(result?.end).toBe(doc.indexOf('stats') + 5);
    expect(await luauTypeTooltip(view, doc.lastIndexOf('stats') + 1, 1)).toBeNull();
    const nocheck = doc.replace('strict', 'nocheck');
    expect(await luauTypeTooltip({
      state: EditorState.create({ doc: nocheck, extensions: luauLanguage })
    } as EditorView, nocheck.indexOf('stats') + 1, 1)).toBeNull();
  });

  it('only applies localized literal conversion when the document still matches', () => {
    const doc = 'local hp: number = "100"\nlocal ready: boolean = "true"\nlocal bad: number = "none"';
    const [hp, ready, bad] = luauTypeWarnings(doc, '{expected} != {actual}', 'แก้เป็น {type}');
    expect(hp.actions?.[0].name).toBe('แก้เป็น number');
    expect(ready.actions?.[0].name).toBe('แก้เป็น boolean');
    expect(bad.actions).toBeUndefined();
    const dispatch = vi.fn();
    const apply = hp.actions?.[0].apply;
    apply?.({ state: EditorState.create({ doc }), dispatch } as unknown as EditorView, hp.from, hp.to);
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ changes: { from: hp.from, to: hp.to, insert: '100' } }));
    dispatch.mockClear();
    apply?.({ state: EditorState.create({ doc: doc.replace('100', '200') }), dispatch } as unknown as EditorView, hp.from, hp.to);
    expect(dispatch).not.toHaveBeenCalled();
  });
});
