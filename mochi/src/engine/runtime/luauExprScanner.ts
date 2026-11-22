// Token navigation and expression boundary scanner for the Luau preprocessor.

import type { LuauToken } from './luauTransformHelpers';

const BINARY_OPS = new Set([
  '+', '-', '*', '/', '//', '%', '^', '..', '==', '~=', '<', '<=', '>', '>=', 'and', 'or'
]);
const UNARY_OPS = new Set(['-', 'not', '#']);
const STOP_WORDS = new Set([
  'end', 'else', 'elseif', 'then', 'do', 'until', 'local', 'return',
  'for', 'while', 'repeat', 'break', 'continue', 'if'
]);

export function nextSig(tokens: LuauToken[], from: number): number {
  let i = from;
  while (i < tokens.length && (tokens[i].kind === 'ws' || tokens[i].kind === 'comment')) i += 1;
  return i;
}

export function prevSig(tokens: LuauToken[], from: number): number {
  let i = from;
  while (i >= 0 && (tokens[i].kind === 'ws' || tokens[i].kind === 'comment')) i -= 1;
  return i;
}

export function hasNewlineBetween(tokens: LuauToken[], a: number, b: number): boolean {
  for (let i = a + 1; i < b; i += 1) {
    if (tokens[i].kind === 'ws' && tokens[i].text.includes('\n')) return true;
  }
  return false;
}

export function skipBalanced(tokens: LuauToken[], openIdx: number, openCh: string, closeCh: string): number {
  let depth = 0;
  let i = openIdx;
  while (i < tokens.length) {
    if (tokens[i].kind === 'op') {
      if (tokens[i].text === openCh) depth += 1;
      else if (tokens[i].text === closeCh) {
        depth -= 1;
        if (depth === 0) return i;
      }
    }
    i += 1;
  }
  return tokens.length - 1;
}

export function skipFunctionLiteral(tokens: LuauToken[], fnIdx: number): number {
  const stack: Array<{ awaitingDo?: boolean }> = [{}];
  let i = fnIdx + 1;
  while (i < tokens.length && stack.length > 0) {
    if (tokens[i].kind === 'word') {
      const w = tokens[i].text;
      if (w === 'function' || w === 'if' || w === 'repeat') {
        stack.push({});
      } else if (w === 'for' || w === 'while') {
        stack.push({ awaitingDo: true });
      } else if (w === 'do') {
        const top = stack[stack.length - 1];
        if (top?.awaitingDo) top.awaitingDo = false;
        else stack.push({});
      } else if (w === 'end' || w === 'until') {
        stack.pop();
        if (stack.length === 0) return i;
      }
    }
    i += 1;
  }
  return tokens.length - 1;
}

/** Scans the end token index (inclusive) of one complete Lua expression starting at `start`. */
export function scanExpressionEnd(tokens: LuauToken[], start: number): number {
  let i = nextSig(tokens, start);
  let lastVal = -1;
  let expectingOperand = true;

  while (i < tokens.length) {
    const tok = tokens[i];
    if (tok.kind === 'ws' || tok.kind === 'comment') { i += 1; continue; }

    if (expectingOperand) {
      if (UNARY_OPS.has(tok.text)) { i += 1; continue; }
      if (tok.kind === 'word' && tok.text === 'if') {
        const end = scanIfExprEnd(tokens, i);
        if (end === -1) return lastVal;
        lastVal = end;
        expectingOperand = false;
        i = end + 1;
        continue;
      }
      if (tok.kind === 'word' && tok.text === 'function') {
        lastVal = skipFunctionLiteral(tokens, i);
        expectingOperand = false;
        i = lastVal + 1;
        continue;
      }
      if (tok.kind === 'op' && tok.text === '(') {
        lastVal = skipBalanced(tokens, i, '(', ')');
        expectingOperand = false;
        i = lastVal + 1;
        continue;
      }
      if (tok.kind === 'op' && tok.text === '{') {
        lastVal = skipBalanced(tokens, i, '{', '}');
        expectingOperand = false;
        i = lastVal + 1;
        continue;
      }
      if (tok.kind === 'word' || tok.kind === 'number' || tok.kind === 'string' || tok.text === '...') {
        lastVal = i;
        expectingOperand = false;
        i += 1;
        continue;
      }
      return lastVal;
    }

    if (tok.kind === 'op' && (tok.text === '.' || tok.text === ':')) {
      const member = nextSig(tokens, i + 1);
      if (member < tokens.length && tokens[member].kind === 'word') {
        lastVal = member;
        i = member + 1;
        continue;
      }
      return lastVal;
    }
    if (tok.kind === 'op' && tok.text === '[') {
      lastVal = skipBalanced(tokens, i, '[', ']');
      i = lastVal + 1;
      continue;
    }
    if (tok.kind === 'op' && tok.text === '(' && !hasNewlineBetween(tokens, lastVal, i)) {
      lastVal = skipBalanced(tokens, i, '(', ')');
      i = lastVal + 1;
      continue;
    }
    if (tok.kind === 'op' && tok.text === '{' && !hasNewlineBetween(tokens, lastVal, i)) {
      lastVal = skipBalanced(tokens, i, '{', '}');
      i = lastVal + 1;
      continue;
    }
    if (tok.kind === 'string' && !hasNewlineBetween(tokens, lastVal, i)) {
      lastVal = i;
      i += 1;
      continue;
    }
    if (BINARY_OPS.has(tok.text)) {
      expectingOperand = true;
      i += 1;
      continue;
    }
    if (tok.kind === 'word' && STOP_WORDS.has(tok.text)) return lastVal;
    return lastVal;
  }
  return lastVal;
}

export function scanIfExprEnd(tokens: LuauToken[], ifIdx: number): number {
  let i = ifIdx;
  while (i < tokens.length) {
    const condEnd = scanExpressionEnd(tokens, i + 1);
    if (condEnd === -1) return -1;
    const thenIdx = nextSig(tokens, condEnd + 1);
    if (thenIdx >= tokens.length || tokens[thenIdx].text !== 'then') return -1;
    const branchEnd = scanExpressionEnd(tokens, thenIdx + 1);
    if (branchEnd === -1) return -1;
    const nextIdx = nextSig(tokens, branchEnd + 1);
    if (nextIdx >= tokens.length) return -1;
    if (tokens[nextIdx].text === 'elseif') {
      i = nextIdx;
      continue;
    }
    if (tokens[nextIdx].text === 'else') {
      return scanExpressionEnd(tokens, nextIdx + 1);
    }
    return -1;
  }
  return -1;
}
