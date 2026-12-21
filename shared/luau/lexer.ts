// Lossless Luau tokenizer and backtick string interpolation expander.
// Every transform preserves exact newline counts (1:1 line mapping) so Lua
// compiler errors and runtime stack traces always point to the real source line.

export type LuauTokenKind = 'ws' | 'comment' | 'string' | 'word' | 'number' | 'op';

export interface LuauToken {
  kind: LuauTokenKind;
  text: string;
}

const COMPOUND_OPS = ['..=', '+=', '-=', '*=', '/=', '%=', '^='];
const MULTI_OPS = ['...', '==', '~=', '<=', '>=', '//', '::', '..'];

function readLongBracketEnd(src: string, start: number): number {
  if (src[start] !== '[') return -1;
  let eq = 0;
  let i = start + 1;
  while (i < src.length && src[i] === '=') { eq += 1; i += 1; }
  if (src[i] !== '[') return -1;
  const close = `]${'='.repeat(eq)}]`;
  const endIdx = src.indexOf(close, i + 1);
  return endIdx === -1 ? src.length : endIdx + close.length;
}

function readQuotedEnd(src: string, start: number): number {
  const quote = src[start];
  let i = start + 1;
  while (i < src.length) {
    if (src[i] === '\\') { i += 2; continue; }
    if (src[i] === quote) return i + 1;
    if (src[i] === '\n') return i;
    i += 1;
  }
  return src.length;
}

function escapeLuaString(raw: string): string {
  return raw
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r/g, '\\r');
}

function encodeLiteralLines(raw: string): string {
  if (!raw.includes('\n')) return `"${escapeLuaString(raw)}"`;
  const lines = raw.split('\n');
  return lines.map((line) => `"${escapeLuaString(line)}"`).join(' .. "\\n" ..\n');
}

function findMatchingBrace(src: string, openBrace: number): number {
  let depth = 1;
  let i = openBrace + 1;
  while (i < src.length && depth > 0) {
    const ch = src[i];
    if (ch === '"' || ch === "'") { i = readQuotedEnd(src, i); continue; }
    if (ch === '`') {
      i = findBacktickEnd(src, i);
      continue;
    }
    if (ch === '-' && src[i + 1] === '-') {
      const longEnd = readLongBracketEnd(src, i + 2);
      if (longEnd !== -1) { i = longEnd; continue; }
      const nl = src.indexOf('\n', i + 2);
      i = nl === -1 ? src.length : nl + 1;
      continue;
    }
    if (ch === '{') depth += 1;
    else if (ch === '}') depth -= 1;
    i += 1;
  }
  return depth === 0 ? i - 1 : -1;
}

function findBacktickEnd(src: string, openTick: number): number {
  let i = openTick + 1;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '\\') { i += 2; continue; }
    if (ch === '{') {
      const close = findMatchingBrace(src, i);
      i = close === -1 ? src.length : close + 1;
      continue;
    }
    if (ch === '`') return i + 1;
    i += 1;
  }
  return src.length;
}

/**
 * Expands Luau backtick interpolated strings (`` `Hello {name}!` ``) into
 * standard Lua string concatenations while preserving every newline 1:1.
 */
export function expandBacktickStrings(
  source: string,
  transformExpr: (expr: string) => string
): string {
  if (!source.includes('`')) return source;
  let out = '';
  let i = 0;
  while (i < source.length) {
    const ch = source[i];
    if (ch === '-' && source[i + 1] === '-') {
      const longEnd = readLongBracketEnd(source, i + 2);
      if (longEnd !== -1) { out += source.slice(i, longEnd); i = longEnd; continue; }
      const nl = source.indexOf('\n', i + 2);
      const end = nl === -1 ? source.length : nl;
      out += source.slice(i, end);
      i = end;
      continue;
    }
    if (ch === '[') {
      const longEnd = readLongBracketEnd(source, i);
      if (longEnd !== -1) { out += source.slice(i, longEnd); i = longEnd; continue; }
    }
    if (ch === '"' || ch === "'") {
      const end = readQuotedEnd(source, i);
      out += source.slice(i, end);
      i = end;
      continue;
    }
    if (ch === '`') {
      const result = parseBacktickLiteral(source, i, transformExpr);
      out += result.code;
      i = result.nextIndex;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

function parseBacktickLiteral(
  src: string,
  start: number,
  transformExpr: (expr: string) => string
): { code: string; nextIndex: number } {
  const parts: string[] = [];
  let buf = '';
  let i = start + 1;

  while (i < src.length) {
    const ch = src[i];
    if (ch === '\\' && i + 1 < src.length) {
      const next = src[i + 1];
      if (next === '`' || next === '{' || next === '}') {
        buf += next;
      } else if (next === 'n') {
        buf += '\n';
      } else if (next === 't') {
        buf += '\t';
      } else if (next === '\\') {
        buf += '\\';
      } else {
        buf += `\\${next}`;
      }
      i += 2;
      continue;
    }
    if (ch === '`') {
      if (buf.length > 0 || parts.length === 0) parts.push(encodeLiteralLines(buf));
      const joined = parts.length === 1 ? parts[0] : `(${parts.join(' .. ')})`;
      return { code: joined, nextIndex: i + 1 };
    }
    if (ch === '{') {
      const close = findMatchingBrace(src, i);
      if (close === -1) {
        buf += ch;
        i += 1;
        continue;
      }
      if (buf.length > 0) {
        parts.push(encodeLiteralLines(buf));
        buf = '';
      }
      const rawExpr = src.slice(i + 1, close);
      const inner = transformExpr(rawExpr);
      parts.push(`tostring(${inner})`);
      i = close + 1;
      continue;
    }
    buf += ch;
    i += 1;
  }

  // Unterminated backtick: leave as-is so the Lua compiler reports the syntax error cleanly.
  return { code: src.slice(start), nextIndex: src.length };
}

/** Lossless tokenizer: `tokens.map(t => t.text).join('') === source`. */
export function tokenizeLuau(source: string): LuauToken[] {
  const tokens: LuauToken[] = [];
  let i = 0;
  while (i < source.length) {
    const ch = source[i];
    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
      let j = i + 1;
      while (j < source.length && (source[j] === ' ' || source[j] === '\t' || source[j] === '\r' || source[j] === '\n')) {
        j += 1;
      }
      tokens.push({ kind: 'ws', text: source.slice(i, j) });
      i = j;
      continue;
    }
    if (ch === '-' && source[i + 1] === '-') {
      const longEnd = readLongBracketEnd(source, i + 2);
      if (longEnd !== -1) {
        tokens.push({ kind: 'comment', text: source.slice(i, longEnd) });
        i = longEnd;
        continue;
      }
      const nl = source.indexOf('\n', i + 2);
      const end = nl === -1 ? source.length : nl;
      tokens.push({ kind: 'comment', text: source.slice(i, end) });
      i = end;
      continue;
    }
    if (ch === '[') {
      const longEnd = readLongBracketEnd(source, i);
      if (longEnd !== -1) {
        tokens.push({ kind: 'string', text: source.slice(i, longEnd) });
        i = longEnd;
        continue;
      }
    }
    if (ch === '"' || ch === "'") {
      const end = readQuotedEnd(source, i);
      tokens.push({ kind: 'string', text: source.slice(i, end) });
      i = end;
      continue;
    }
    if (ch === '`') {
      const end = findBacktickEnd(source, i);
      tokens.push({ kind: 'string', text: source.slice(i, end) });
      i = end;
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let j = i + 1;
      while (j < source.length && /[A-Za-z0-9_]/.test(source[j])) j += 1;
      tokens.push({ kind: 'word', text: source.slice(i, j) });
      i = j;
      continue;
    }
    if (/[0-9]/.test(ch) || (ch === '.' && i + 1 < source.length && /[0-9]/.test(source[i + 1]))) {
      let j = i + 1;
      while (j < source.length && /[0-9A-Fa-fxX._eE]/.test(source[j])) {
        if ((source[j] === 'e' || source[j] === 'E') && (source[j + 1] === '+' || source[j + 1] === '-')) {
          j += 2;
        } else {
          j += 1;
        }
      }
      tokens.push({ kind: 'number', text: source.slice(i, j) });
      i = j;
      continue;
    }
    const matchedCompound = COMPOUND_OPS.find((op) => source.startsWith(op, i));
    if (matchedCompound) {
      tokens.push({ kind: 'op', text: matchedCompound });
      i += matchedCompound.length;
      continue;
    }
    const matchedMulti = MULTI_OPS.find((op) => source.startsWith(op, i));
    if (matchedMulti) {
      tokens.push({ kind: 'op', text: matchedMulti });
      i += matchedMulti.length;
      continue;
    }
    tokens.push({ kind: 'op', text: ch });
    i += 1;
  }
  return tokens;
}
