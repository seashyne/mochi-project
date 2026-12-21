// Line-preserving Luau -> Lua 5.4 preprocessor.
// Type annotations are erased before expression rewriting.
// Supports:
//  1. Backtick string interpolation (`Hello {name}, {a + b}!`)
//  2. `if <cond> then <e1> [elseif <c2> then <e2>]* else <e3>` expressions
//  3. Compound assignments (`+=`, `-=`, `*=`, `/=`, `%=`, `^=`, `..=`)
//  4. Generalized iteration (`for k, v in tbl do`) via `__mochi_iter`
//  5. `continue` inside `for` / `while` / `repeat` loops via Lua 5.4 `goto` labels

import { lowerChildWaits } from './luauWaitCalls';
import { nextSig, prevSig, scanExpressionEnd, scanIfExprEnd } from './luauExprScanner';
import { eraseLuauTypes, expandBacktickStrings, tokenizeLuau, type LuauToken } from '../../luau';

export interface LuauPreprocessOptions {
  rewriteContinue?: boolean;
  rewriteGeneralizedFor?: boolean;
}

const COMPOUND_SET = new Set(['+=', '-=', '*=', '/=', '%=', '^=', '..=']);
const EXPR_PREV_TOKENS = new Set([
  '=', '(', ',', '{', '[', 'return', 'and', 'or', 'not',
  '+', '-', '*', '/', '//', '%', '^', '..', '==', '~=', '<', '<=', '>', '>=', '#',
  '+=', '-=', '*=', '/=', '%=', '^=', '..=', 'then', 'else'
]);
const STANDARD_ITERS = new Set(['pairs', 'ipairs', 'next', '__mochi_iter']);

function rewriteIfExpressions(tokens: LuauToken[]): LuauToken[] {
  const out: LuauToken[] = [];
  let i = 0;
  while (i < tokens.length) {
    const tok = tokens[i];
    if (tok.kind === 'word' && tok.text === 'if') {
      const pIdx = prevSig(out, out.length - 1);
      const isExprPos = pIdx >= 0 && EXPR_PREV_TOKENS.has(out[pIdx].text);
      if (isExprPos) {
        const endIdx = scanIfExprEnd(tokens, i);
        if (endIdx !== -1) {
          out.push(...tokenizeLuau(buildIfExprIife(tokens, i, endIdx)));
          i = endIdx + 1;
          continue;
        }
      }
    }
    out.push(tok);
    i += 1;
  }
  return out;
}

function buildIfExprIife(tokens: LuauToken[], start: number, end: number): string {
  let out = '(function() ';
  let i = start;
  while (i <= end) {
    const kw = tokens[i].text;
    const condEnd = scanExpressionEnd(tokens, i + 1);
    const thenIdx = nextSig(tokens, condEnd + 1);
    const branchEnd = scanExpressionEnd(tokens, thenIdx + 1);
    const nextIdx = nextSig(tokens, branchEnd + 1);

    const condCode = tokens.slice(i + 1, thenIdx).map((t) => t.text).join('');
    const branchCode = rewriteIfExpressions(tokens.slice(thenIdx + 1, branchEnd + 1))
      .map((t) => t.text)
      .join('');
    const gapBeforeNext = tokens.slice(branchEnd + 1, nextIdx).map((t) => t.text).join('');

    out += `${kw}${condCode}then return ${branchCode}${gapBeforeNext}`;
    if (tokens[nextIdx]?.text === 'elseif') {
      i = nextIdx;
      continue;
    }
    const elseCode = rewriteIfExpressions(tokens.slice(nextIdx + 1, end + 1))
      .map((t) => t.text)
      .join('');
    out += `else return ${elseCode} end end)()`;
    break;
  }
  return out;
}

function findLhsStart(out: LuauToken[]): number {
  let idx = prevSig(out, out.length - 1);
  if (idx < 0) return -1;
  while (idx >= 0) {
    const tok = out[idx];
    if (tok.kind === 'op' && tok.text === ']') {
      let depth = 1;
      idx -= 1;
      while (idx >= 0 && depth > 0) {
        if (out[idx].kind === 'op' && out[idx].text === ']') depth += 1;
        else if (out[idx].kind === 'op' && out[idx].text === '[') depth -= 1;
        idx -= 1;
      }
      idx = prevSig(out, idx);
      continue;
    }
    if (tok.kind === 'word') {
      const before = prevSig(out, idx - 1);
      if (before >= 0 && out[before].kind === 'op' && out[before].text === '.') {
        idx = prevSig(out, before - 1);
        continue;
      }
      return idx;
    }
    return -1;
  }
  return -1;
}

function rewriteCompoundAssignments(tokens: LuauToken[]): LuauToken[] {
  const out: LuauToken[] = [];
  let i = 0;
  while (i < tokens.length) {
    const tok = tokens[i];
    if (tok.kind === 'op' && COMPOUND_SET.has(tok.text)) {
      const lhsStart = findLhsStart(out);
      const rhsStart = nextSig(tokens, i + 1);
      const rhsEnd = scanExpressionEnd(tokens, rhsStart);
      if (lhsStart !== -1 && rhsEnd !== -1) {
        const lhsExpr = out.slice(lhsStart).map((t) => t.text).join('').trim();
        const baseOp = tok.text.slice(0, -1);
        const gapBeforeRhs = tokens.slice(i + 1, rhsStart).map((t) => t.text).join('');
        const rhsCode = tokens.slice(rhsStart, rhsEnd + 1).map((t) => t.text).join('');
        out.push({ kind: 'op', text: ` = ${lhsExpr} ${baseOp} (` });
        if (gapBeforeRhs) out.push({ kind: 'ws', text: gapBeforeRhs });
        out.push({ kind: 'op', text: `${rhsCode})` });
        i = rhsEnd + 1;
        continue;
      }
    }
    out.push(tok);
    i += 1;
  }
  return out;
}

function rewriteGeneralizedFor(tokens: LuauToken[]): LuauToken[] {
  const out: LuauToken[] = [];
  let i = 0;
  while (i < tokens.length) {
    const tok = tokens[i];
    if (tok.kind === 'word' && tok.text === 'for') {
      let cursor = nextSig(tokens, i + 1);
      while (cursor < tokens.length && tokens[cursor].text !== 'in' && tokens[cursor].text !== '=' && tokens[cursor].text !== 'do') {
        cursor += 1;
      }
      if (cursor < tokens.length && tokens[cursor].text === 'in') {
        const inIdx = cursor;
        let scan = inIdx + 1;
        let depth = 0;
        let hasComma = false;
        while (scan < tokens.length) {
          const s = tokens[scan];
          if (s.kind === 'op' && (s.text === '(' || s.text === '[' || s.text === '{')) depth += 1;
          else if (s.kind === 'op' && (s.text === ')' || s.text === ']' || s.text === '}')) depth -= 1;
          else if (depth === 0 && s.kind === 'op' && s.text === ',') hasComma = true;
          else if (depth === 0 && s.kind === 'word' && s.text === 'do') break;
          scan += 1;
        }
        const doIdx = scan;
        const firstIter = nextSig(tokens, inIdx + 1);
        const isStdIter = firstIter < doIdx && tokens[firstIter].kind === 'word' && STANDARD_ITERS.has(tokens[firstIter].text);
        if (doIdx < tokens.length && !hasComma && !isStdIter && firstIter < doIdx) {
          for (let k = i; k <= inIdx; k += 1) out.push(tokens[k]);
          out.push({ kind: 'ws', text: ' ' });
          out.push({ kind: 'word', text: '__mochi_iter' });
          out.push({ kind: 'op', text: '(' });
          out.push(...rewriteGeneralizedFor(tokens.slice(inIdx + 1, doIdx)));
          out.push({ kind: 'op', text: ') ' });
          out.push(tokens[doIdx]);
          i = doIdx + 1;
          continue;
        }
      }
    }
    out.push(tok);
    i += 1;
  }
  return out;
}

function rewriteContinue(tokens: LuauToken[]): LuauToken[] {
  interface Frame { kind: 'loop' | 'fn' | 'block'; id: number; used: boolean; awaitingDo?: boolean }
  const stack: Frame[] = [];
  const out = tokens.map((t) => ({ ...t }));
  let seq = 0;

  for (let i = 0; i < out.length; i += 1) {
    const tok = out[i];
    if (tok.kind !== 'word') continue;
    const w = tok.text;
    const prev = prevSig(out, i - 1);
    if (prev >= 0 && out[prev].kind === 'op' && (out[prev].text === '.' || out[prev].text === ':')) continue;

    if (w === 'for' || w === 'while') {
      seq += 1;
      stack.push({ kind: 'loop', id: seq, used: false, awaitingDo: true });
    } else if (w === 'repeat') {
      seq += 1;
      stack.push({ kind: 'loop', id: seq, used: false });
    } else if (w === 'do') {
      const top = stack[stack.length - 1];
      if (top?.awaitingDo) top.awaitingDo = false;
      else stack.push({ kind: 'block', id: 0, used: false });
    } else if (w === 'function') {
      stack.push({ kind: 'fn', id: 0, used: false });
    } else if (w === 'if') {
      stack.push({ kind: 'block', id: 0, used: false });
    } else if (w === 'continue') {
      const next = nextSig(out, i + 1);
      if (next < out.length && (out[next].text === '(' || out[next].text === '=')) continue;
      for (let s = stack.length - 1; s >= 0; s -= 1) {
        if (stack[s].kind === 'fn') break;
        if (stack[s].kind === 'loop') {
          stack[s].used = true;
          tok.text = `goto __mochi_c_${stack[s].id}`;
          break;
        }
      }
    } else if (w === 'end' || w === 'until') {
      const top = stack.pop();
      if (top && top.kind === 'loop' && top.used) {
        tok.text = `::__mochi_c_${top.id}:: ${w}`;
      }
    }
  }
  return out;
}

/** Transforms Luau source into Lua 5.4 while preserving exact line numbers 1:1. */
export function preprocessLuau(source: string, options: LuauPreprocessOptions = {}): string {
  if (!source) return source;
  const expanded = expandBacktickStrings(source, (expr) =>
    preprocessLuau(expr, { rewriteContinue: false, rewriteGeneralizedFor: false })
  );
  let tokens = lowerChildWaits(eraseLuauTypes(tokenizeLuau(expanded)));
  tokens = rewriteIfExpressions(tokens);
  tokens = rewriteCompoundAssignments(tokens);
  if (options.rewriteGeneralizedFor !== false) tokens = rewriteGeneralizedFor(tokens);
  if (options.rewriteContinue !== false) tokens = rewriteContinue(tokens);
  return tokens.map((t) => t.text).join('');
}
