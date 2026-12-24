import type { Diagnostic } from '@codemirror/lint';
import type { CompletionContext, CompletionResult } from '@codemirror/autocomplete';
import { usesLuau } from '@/engine/runtime/luauMode';
import { queryLuau } from './luauWorkerClient';
import { luauTypeWarnings } from './luauTypeWarnings';

export async function luauDiagnostics(code: string, message: string, fixLabel?: string): Promise<Diagnostic[]> {
  if (!code.trim() || /^\s*--!nocheck\b/.test(code)) return [];
  const diagnostics = luauTypeWarnings(code, message, fixLabel);
  const issues = (await queryLuau({ kind: 'diagnostics', code }).catch(() => undefined)) ?? [];
  const lines = [0];
  for (let i = 0; i < code.length; i++) if (code[i] === '\n') lines.push(i + 1);
  const offset = ({ line, column }: { line: number; column: number }) =>
    Math.min(code.length, (lines[line] ?? code.length) + column);
  for (const issue of issues) {
    const from = offset(issue.location.begin);
    const to = offset(issue.location.end);
    if (diagnostics.some(d => d.from < to && d.to > from)) continue;
    const mismatch = /^Expected this to be '([^']+)', but got '([^']+)'$/.exec(issue.message);
    diagnostics.push({
      from, to, severity: 'warning', source: 'Luau',
      message: mismatch
        ? message.replace('{expected}', mismatch[1]).replace('{actual}', mismatch[2])
        : issue.message
    });
  }
  return diagnostics;
}

export async function luauCompletionSource(context: CompletionContext): Promise<CompletionResult | null> {
  const token = context.matchBefore(/[a-zA-Z_]\w*$/);
  if (!token && !context.explicit && !context.matchBefore(/[.:]$/)) return null;
  const doc = context.state.doc;
  const code = doc.toString();
  if (!usesLuau(code)) return null;
  const line = doc.lineAt(context.pos);
  const position = { line: line.number - 1, column: context.pos - line.from };
  const entries = (await queryLuau({ kind: 'complete', code, position }).catch(() => undefined)) ?? [];
  if (context.aborted || !entries.length) return null;
  return {
    from: token?.from ?? context.pos,
    options: entries.filter(e => !e.deprecated && !e.wrongIndexType).map(e => ({
      label: e.label,
      type: e.parentheses !== 'none' ? 'function' : e.kind === 'binding' ? 'variable' : e.kind,
      detail: e.type,
      boost: e.typeCorrect === 'correct' ? 5 : 0
    }))
  };
}
