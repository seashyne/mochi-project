import { tokenizeLuau } from '../../luau';

// Existing places may use Lua 5.4 labels and goto. An explicit header wins.
export function usesLuau(source: string): boolean {
  const header = /^\s*--!(lua54|luau|strict|nonstrict|nocheck)\b/.exec(source);
  if (header) return header[1] !== 'lua54';
  if (!source.includes('::') || !source.includes('goto')) return true;
  const tokens = tokenizeLuau(source).filter(t => t.kind !== 'ws' && t.kind !== 'comment');
  return !tokens.some((token, i) =>
    token.text === '::' && tokens[i + 1]?.kind === 'word' && tokens[i + 2]?.text === '::');
}
