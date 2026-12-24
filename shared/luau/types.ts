// Runtime type erasure, shared by the Studio compiler, player and room scripts.
// Work on significant tokens only. Whitespace, comments and source locations
// survive, including newlines inside a multiline type or a singleton string.
import type { LuauToken } from './lexer';

const close = new Map([['{', '}'], ['[', ']'], ['(', ')'], ['<', '>']]);
const reserved = new Set([
  'and', 'break', 'do', 'else', 'elseif', 'end', 'for', 'function', 'goto',
  'if', 'in', 'local', 'not', 'or', 'repeat', 'return', 'then', 'until', 'while'
]);

export function eraseLuauTypes(
  tokens: LuauToken[],
  onType?: (binding: LuauToken, type: string, alias: boolean) => void
): LuauToken[] {
  const sig = tokens.filter(t => t.kind !== 'ws' && t.kind !== 'comment');
  const at = (i: number) => sig[i]?.text;
  const word = (i: number) => sig[i]?.kind === 'word' && !reserved.has(at(i));
  const arrow = (i: number) => at(i) === '-' && at(i + 1) === '>';
  const erased = new Set<number>();

  // Skip complete structural types, parameter lists, generic arguments and
  // typeof expressions. A comparison in typeof(...) is not a generic bracket.
  function group(i: number): number {
    const stack: string[] = [];
    for (; i < sig.length; i++) {
      const c = at(i);
      if (arrow(i)) { i++; continue; }
      const closing = close.get(c);
      if (closing && (c !== '<' || !stack.length || stack[stack.length - 1] === '>')) {
        stack.push(closing);
      } else if (c === stack[stack.length - 1]) {
        stack.pop();
        if (!stack.length) return i + 1;
      } else if (c === ')' || c === ']' || c === '}') return -1;
    }
    return -1;
  }

  // The exclusive end is the next executable token, even on the same line.
  // Leave incomplete annotations in place so the compiler can diagnose them.
  function readType(i: number): number {
    if (at(i) === '|' || at(i) === '&') i++;
    for (;;) {
      if (at(i) === '...') i++;
      if (at(i) === '<') {
        i = group(i);
        if (i < 0 || at(i) !== '(') return -1;
      }
      if (at(i) === '(' || at(i) === '{') {
        i = group(i);
      } else if (at(i) === 'typeof' && at(i + 1) === '(') {
        i = group(i + 1);
      } else if (sig[i]?.kind === 'string') {
        i++;
      } else if (word(i)) {
        i++;
        while (at(i) === '.' && word(i + 1)) i += 2;
        if (at(i) === '<') {
          const end = group(i);
          if (end > 0) i = end;
        }
      } else return -1;
      if (i < 0) return -1;
      if (at(i) === '...') i++;
      while (at(i) === '?') i++;
      if (arrow(i)) i += 2;
      else if (at(i) === '|' || at(i) === '&') i++;
      else return i;
    }
  }

  function erase(start: number, end: number): number {
    for (let i = start; i < end; i++) erased.add(i);
    return end;
  }

  function annotation(i: number): number {
    if (at(i) !== ':') return i;
    const end = readType(i + 1);
    if (end < 0) return i;
    if (onType) onType(sig[i - 1], sig.slice(i + 1, end).map(t => t.text).join(''), false);
    return erase(i, end);
  }

  function bindings(i: number): number {
    while (word(i) || at(i) === '...') {
      i = annotation(i + 1);
      if (at(i) !== ',') break;
      i++;
    }
    return i;
  }

  for (let i = 0; i < sig.length; i++) {
    const c = at(i);
    if ((c === 'local' && at(i + 1) !== 'function') || c === 'for') {
      i = bindings(i + 1) - 1;
    } else if (c === 'function') {
      let j = i + 1;
      if (word(j)) {
        j++;
        while ((at(j) === '.' || at(j) === ':') && word(j + 1)) j += 2;
      }
      if (at(j) === '<') {
        const end = group(j);
        if (end < 0 || at(end) !== '(') continue;
        j = erase(j, end);
      }
      if (at(j) !== '(') continue;
      const end = bindings(j + 1);
      if (at(end) === ')') i = annotation(end + 1) - 1;
    } else if (c === 'type' && word(i + 1) && at(i - 1) !== '.' && at(i - 1) !== ':') {
      let j = i + 2;
      if (at(j) === '<') j = group(j);
      if (j < 0 || at(j) !== '=') continue;
      const end = readType(j + 1);
      if (end > 0 && onType) onType(sig[i + 1], sig.slice(j + 1, end).map(t => t.text).join(''), true);
      if (end > 0) i = erase(at(i - 1) === 'export' ? i - 1 : i, end) - 1;
    } else if (c === '::') {
      // Preserve Lua 5.4 labels and goto in existing games.
      if (word(i + 1) && at(i + 2) === '::' && at(i + 3) !== '::') {
        i += 2;
        continue;
      }
      const end = readType(i + 1);
      if (end > 0) i = erase(i, end) - 1;
    }
  }
  for (const index of erased) {
    const token = sig[index];
    token.kind = 'ws';
    token.text = token.text.replace(/[^\r\n]/g, ' ');
  }
  return tokens;
}
