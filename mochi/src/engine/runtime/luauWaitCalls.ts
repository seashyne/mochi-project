// A Lua coroutine cannot yield through a JS method call. Lower the colon
// call into a Lua helper, leaving the receiver as a single evaluated argument.
// Plain Lua methods still receive the original self and all their arguments.
import { tokenizeLuau, type LuauToken } from './luauTransformHelpers';

const keywords = new Set([
  'and', 'break', 'do', 'else', 'elseif', 'end', 'for', 'function', 'goto', 'if',
  'in', 'local', 'not', 'or', 'repeat', 'return', 'then', 'until', 'while'
]);

export function lowerChildWaits(tokens: LuauToken[]): LuauToken[] {
  if (!tokens.some(t => t.text === 'WaitForChild')) return tokens;
  const sig = tokens.filter(t => t.kind !== 'ws' && t.kind !== 'comment');
  const at = (i: number) => sig[i]?.text;
  const name = (i: number) => sig[i]?.kind === 'word' && !keywords.has(at(i));
  const starts: number[] = [];
  const brackets: number[] = [];
  const prefix = new Map<LuauToken, number>();
  const replace = new Map<LuauToken, string>();

  // Track prefix expressions such as getRoot().items[i]:method(...).Parent.
  // Index the original stream so nested waits do not invalidate outer calls.
  for (let i = 0; i < sig.length; i++) {
    const c = at(i);
    if (name(i)) {
      starts[i] = (at(i - 1) === '.' || at(i - 1) === ':') ? starts[i - 2] ?? i : i;
    } else if (c === '(' || c === '[' || c === '{') {
      brackets.push(i);
    } else if (c === ')' || c === ']' || c === '}') {
      const open = brackets.pop();
      if (open !== undefined) starts[i] = starts[open - 1] ?? open;
    }
    if (c !== ':' || at(i + 1) !== 'WaitForChild' || at(i + 2) !== '(') continue;
    const start = starts[i - 1];
    if (start === undefined || at(start - 1) === 'function') continue;
    const receiver = sig[start];
    prefix.set(receiver, (prefix.get(receiver) ?? 0) + 1);
    replace.set(sig[i], at(i + 3) === ')' ? '' : ',');
    replace.set(sig[i + 1], '');
    replace.set(sig[i + 2], '');
  }
  if (!prefix.size) return tokens;
  let source = '';
  for (const token of tokens) {
    const count = prefix.get(token);
    if (count) source += '__mochi_wait_child('.repeat(count);
    source += replace.get(token) ?? token.text;
  }
  return tokenizeLuau(source);
}
