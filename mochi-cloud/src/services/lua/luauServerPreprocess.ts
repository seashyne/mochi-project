// Line-preserving backtick string interpolation expander for mochi-cloud server Luau.
// Leaves comments, normal strings, and long strings untouched while keeping 1:1 line numbers.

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

function escapeLua(raw: string): string {
  return raw.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r/g, '\\r');
}

function encodeLiteralLines(raw: string): string {
  if (!raw.includes('\n')) return `"${escapeLua(raw)}"`;
  return raw.split('\n').map((line) => `"${escapeLua(line)}"`).join(' .. "\\n" ..\n');
}

function findMatchingBrace(src: string, open: number): number {
  let depth = 1;
  let i = open + 1;
  while (i < src.length && depth > 0) {
    const ch = src[i];
    if (ch === '"' || ch === "'") { i = readQuotedEnd(src, i); continue; }
    if (ch === '`') { i = findBacktickEnd(src, i); continue; }
    if (ch === '{') depth += 1;
    else if (ch === '}') depth -= 1;
    i += 1;
  }
  return depth === 0 ? i - 1 : -1;
}

function findBacktickEnd(src: string, open: number): number {
  let i = open + 1;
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

function parseBacktick(src: string, start: number): { code: string; next: number } {
  const parts: string[] = [];
  let buf = '';
  let i = start + 1;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '\\' && i + 1 < src.length) {
      const next = src[i + 1];
      if (next === '`' || next === '{' || next === '}') buf += next;
      else if (next === 'n') buf += '\n';
      else if (next === 't') buf += '\t';
      else if (next === '\\') buf += '\\';
      else buf += `\\${next}`;
      i += 2;
      continue;
    }
    if (ch === '`') {
      if (buf.length > 0 || parts.length === 0) parts.push(encodeLiteralLines(buf));
      return { code: parts.length === 1 ? parts[0] : `(${parts.join(' .. ')})`, next: i + 1 };
    }
    if (ch === '{') {
      const close = findMatchingBrace(src, i);
      if (close === -1) { buf += ch; i += 1; continue; }
      if (buf.length > 0) { parts.push(encodeLiteralLines(buf)); buf = ''; }
      const inner = expandServerBackticks(src.slice(i + 1, close));
      parts.push(`tostring(${inner})`);
      i = close + 1;
      continue;
    }
    buf += ch;
    i += 1;
  }
  return { code: src.slice(start), next: src.length };
}

export function expandServerBackticks(source: string): string {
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
      const parsed = parseBacktick(source, i);
      out += parsed.code;
      i = parsed.next;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}
