// Conservative Studio diagnostics. Reuse the runtime annotation parser, but
// keep original token offsets for CodeMirror and never execute user code.
import type { Action, Diagnostic } from '@codemirror/lint';
import { eraseLuauTypes, tokenizeLuau, type LuauToken } from '@/luau';
import { scanExpressionEnd, scanIfExprEnd } from '@/engine/runtime/luauExprScanner';

type Scope = {
  locals: Map<string, string | undefined>;
  aliases: Map<string, string>;
  returns?: string;
  kind: string;
};

const primitive = new Set(['number', 'boolean', 'string', 'nil']);
const constructors = new Set(['Vector3', 'Vector2', 'CFrame', 'Color3', 'UDim', 'UDim2']);
const directTypes = new Set([...primitive, ...constructors, 'table', 'function', 'Instance']);

function scope(kind: string): Scope {
  return { kind, locals: new Map(), aliases: new Map() };
}

function literalFix(source: string, target: string, label?: string): Action[] | undefined {
  const literal = /^(["'])([^"'\\]*)\1$/.exec(source)?.[2];
  if (!label || literal === undefined) return undefined;
  let replacement: string;
  if (target === 'number' && /^-?\d+(?:\.\d+)?$/.test(literal) && Number.isFinite(Number(literal))) {
    const value = Number(literal);
    if (Math.abs(value) > Number.MAX_SAFE_INTEGER) return undefined;
    replacement = Object.is(value, -0) ? '-0' : String(value);
  } else if (target === 'boolean' && /^(true|false)$/.test(literal)) {
    replacement = literal;
  } else return undefined;
  return [{
    name: label.replace('{type}', target),
    apply(view, from, to) {
      if (view.state.readOnly || view.state.sliceDoc(from, to) !== source) return;
      view.dispatch({ changes: { from, to, insert: replacement }, userEvent: 'input.complete' });
    }
  }];
}

export function luauTypeWarnings(code: string, message: string, fixLabel?: string): Diagnostic[] {
  if (!code.includes(':') || /^\s*--!nocheck\b/.test(code)) return [];
  const raw = tokenizeLuau(code);
  const offsets = new Map<LuauToken, number>();
  let offset = 0;
  for (const token of raw) {
    offsets.set(token, offset);
    offset += token.text.length;
  }
  const annotations = new Map<LuauToken, string>();
  const aliases = new Map<LuauToken, string>();
  eraseLuauTypes(raw, (binding, type, alias) => (alias ? aliases : annotations).set(binding, type));
  if (!annotations.size) return [];

  const tokens: LuauToken[] = [];
  const aliasAt = new Map<number, [string, string][]>();
  for (const token of raw) {
    const alias = aliases.get(token);
    if (alias) {
      const entries = aliasAt.get(tokens.length) ?? [];
      const start = offsets.get(token)!;
      entries.push([code.slice(start, start + token.text.length), alias]);
      aliasAt.set(tokens.length, entries);
    }
    if (token.kind !== 'ws' && token.kind !== 'comment') tokens.push(token);
  }
  const at = (i: number) => tokens[i]?.text;
  const stack = [scope('chunk')];
  const current = () => stack[stack.length - 1];
  const diagnostics: Diagnostic[] = [];
  function lookup(key: string, field: 'locals' | 'aliases'): string | undefined {
    for (let i = stack.length - 1; i >= 0; i--) {
      if (stack[i][field].has(key)) return stack[i][field].get(key);
    }
    return undefined;
  }

  function infer(start: number, end: number): string | undefined {
    const value = at(start);
    if (start === end) {
      if (value === 'nil') return 'nil';
      if (value === 'true' || value === 'false') return 'boolean';
      const kind = tokens[start].kind;
      if (kind === 'string' || kind === 'number') return kind;
    }
    if (value === '-' && end === start + 1 && tokens[end].kind === 'number') return 'number';
    if (value === '{' && at(end) === '}') return 'table';
    if (value === 'function' && at(end) === 'end') return 'function';
    if (constructors.has(value) && at(start + 1) === '.' && at(start + 2) === 'new' &&
        at(start + 3) === '(' && at(end) === ')' && !stack.some(s => s.locals.has(value))) {
      let depth = 0;
      for (let j = start + 3; j < end; j++) {
        if (at(j) === '(') depth++;
        if (at(j) === ')' && --depth === 0) return undefined;
      }
      return value;
    }
    return undefined;
  }

  function check(expected: string | undefined, start: number): number {
    const end = scanExpressionEnd(tokens, start);
    if (!expected || end < start) return end;
    const actual = infer(start, end);
    if (!actual) return end;
    const target = expected.replace(/\?$/, '');
    const resolved = lookup(target, 'aliases') ?? target;
    if (actual === 'nil' && (expected.endsWith('?') || resolved.endsWith('?'))) return end;
    const types = resolved.replace(/\?$/, '').split('|');
    if (!types.every(t => directTypes.has(t)) || types.includes(actual)) return end;
    diagnostics.push({
      from: offsets.get(tokens[start])!,
      to: offsets.get(tokens[end])! + tokens[end].text.length,
      severity: 'warning',
      source: 'Luau',
      actions: start === end && actual === 'string' && types.length === 1
        ? literalFix(at(start), types[0], fixLabel) : undefined,
      message: message.replace('{expected}', expected).replace('{actual}', actual)
    });
    return end;
  }

  let braces = 0;
  for (let i = 0; i < tokens.length && diagnostics.length < 100; i++) {
    for (const [name, type] of aliasAt.get(i) ?? []) current().aliases.set(name, type);
    const text = at(i);
    if (text === '{') braces++;
    if (text === '}') braces--;
    if (text === 'if' && ['=', 'return', '(', ',', 'then', 'else'].includes(at(i - 1))) {
      const end = scanIfExprEnd(tokens, i);
      if (end >= i) { i = end; continue; }
    }
    if (text === 'function') {
      let j = i + 1;
      while (j < tokens.length && at(j) !== '(') j++;
      const fn = scope('function');
      while (++j < tokens.length && at(j) !== ')') {
        if (at(j) !== ',') fn.locals.set(at(j), annotations.get(tokens[j]));
      }
      fn.returns = annotations.get(tokens[j]);
      stack.push(fn);
      i = j;
    } else if (text === 'local') {
      if (at(i + 1) === 'function') {
        current().locals.set(at(i + 2), undefined);
        continue;
      }
      const names: LuauToken[] = [];
      let j = i + 1;
      while (tokens[j]?.kind === 'word') {
        names.push(tokens[j++]);
        if (at(j) !== ',') break;
        j++;
      }
      let rhs = at(j) === '=' ? j + 1 : -1;
      for (const [index, name] of names.entries()) {
        const type = annotations.get(name);
        current().locals.set(name.text, type);
        if (rhs < 0 || (!type && index === names.length - 1)) continue;
        const last = check(type, rhs);
        rhs = last >= rhs && at(last + 1) === ',' ? last + 2 : -1;
      }
      i = j - 1;
    } else if (text === 'return') {
      for (let j = stack.length - 1; j >= 0; j--) {
        if (stack[j].kind !== 'function') continue;
        if (stack[j].returns) check(stack[j].returns, i + 1);
        break;
      }
    } else if (text === 'for') {
      const loop = scope('for');
      let j = i + 1;
      while (tokens[j]?.kind === 'word') {
        loop.locals.set(at(j), annotations.get(tokens[j]));
        if (at(j + 1) !== ',') break;
        j += 2;
      }
      stack.push(loop);
    } else if (text === 'do' && current().kind === 'for') {
      current().kind = 'do';
    } else if (text === 'then' || text === 'do' || text === 'repeat') {
      stack.push(scope(text));
    } else if (text === 'end' || text === 'until' || text === 'else' || text === 'elseif') {
      if (stack.length > 1) stack.pop();
      if (text === 'else') stack.push(scope(text));
    } else if (!braces && tokens[i].kind === 'word' && at(i + 1) === '=' &&
        !['.', ',', 'for'].includes(at(i - 1))) {
      const type = lookup(text, 'locals');
      if (type) check(type, i + 2);
    }
  }
  return diagnostics;
}
