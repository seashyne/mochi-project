import type { Diagnostic } from '@codemirror/lint';
import type { CompletionContext, CompletionResult } from '@codemirror/autocomplete';
import { usesLuau } from '@/engine/runtime/luauMode';
import type { AnalysisDiagnostic, AnalysisPosition, AutocompleteEntry } from '@luau-rs/luau/analysis';
import { luauTypeWarnings } from './luauTypeWarnings';

let worker: Worker | undefined;
let sequence = 0;
type Response = AnalysisDiagnostic[] | AutocompleteEntry[];
const pending = new Map<number, (result: Response) => void>();

function resetWorker() {
  worker?.terminate();
  worker = undefined;
  for (const finish of pending.values()) finish([]);
  pending.clear();
}

function analyze(code: string): Promise<AnalysisDiagnostic[]>;
function analyze(code: string, position: AnalysisPosition): Promise<AutocompleteEntry[]>;
async function analyze(code: string, position?: AnalysisPosition): Promise<Response> {
  if (typeof Worker === 'undefined') {
    const analysis = await import('./luauAnalysis');
    return position ? analysis.completeLuau(code, position) : analysis.analyzeLuau(code);
  }
  if (!worker) {
    worker = new Worker(new URL('./luauAnalysis.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => pending.get(data.id)?.(data.result);
    worker.onerror = resetWorker;
  }
  const id = ++sequence;
  return new Promise(resolve => {
    const timeout = setTimeout(resetWorker, 10000);
    pending.set(id, result => {
      clearTimeout(timeout);
      pending.delete(id);
      resolve(result);
    });
    worker!.postMessage({ id, code, position });
  });
}

export async function luauDiagnostics(code: string, message: string): Promise<Diagnostic[]> {
  if (!code.trim() || /^\s*--!nocheck\b/.test(code)) return [];
  const diagnostics = luauTypeWarnings(code, message);
  const issues = await analyze(code).catch(() => []);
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
  const entries = await analyze(code, position).catch(() => []);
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
