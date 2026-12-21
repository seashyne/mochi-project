import { hoverTooltip, type EditorView, type Tooltip } from '@codemirror/view';
import { syntaxTree } from '@codemirror/language';
import { usesLuau } from '@/engine/runtime/luauMode';
import { queryLuau } from './luauWorkerClient';

export async function luauTypeTooltip(view: EditorView, pos: number, side: -1 | 1): Promise<Tooltip | null> {
  const { state } = view;
  const line = state.doc.lineAt(pos);
  const token = [...line.text.matchAll(/[a-zA-Z_]\w*/g)].find(match => {
    const start = line.from + (match.index ?? 0);
    const end = start + match[0].length;
    return (pos > start || (pos === start && side > 0)) && (pos < end || (pos === end && side < 0));
  });
  if (!token || token.index === undefined) return null;
  const from = line.from + token.index;
  const end = from + token[0].length;
  if (/comment|string/i.test(syntaxTree(state).resolveInner(from, 1).name)) return null;
  const code = state.doc.toString();
  if (!usesLuau(code) || /^\s*--!nocheck\b/.test(code)) return null;
  const info = await queryLuau({
    kind: 'inspect',
    code,
    position: { line: line.number - 1, column: token.index }
  }).catch(() => undefined);
  if (!info || view.state.doc !== state.doc) return null;
  return {
    pos: from,
    end,
    above: true,
    arrow: true,
    create() {
      const dom = document.createElement('code');
      dom.className = 'cm-luau-type';
      dom.textContent = `${info.name ?? token[0]}: ${info.type}`;
      return { dom };
    }
  };
}

export const luauHover = hoverTooltip(luauTypeTooltip, { hoverTime: 400 });
