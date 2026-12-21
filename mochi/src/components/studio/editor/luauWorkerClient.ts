import type { AnalysisDiagnostic, AnalysisInspection, AnalysisPosition, AutocompleteEntry } from '@luau-rs/luau/analysis';

interface Results {
  diagnostics: AnalysisDiagnostic[];
  complete: AutocompleteEntry[];
  inspect: AnalysisInspection;
}

export type LuauRequest =
  | { kind: 'diagnostics'; code: string }
  | { kind: 'complete' | 'inspect'; code: string; position: AnalysisPosition };

type Response = Results[keyof Results] | undefined;
let worker: Worker | undefined;
let sequence = 0;
const pending = new Map<number, (result: Response) => void>();

function resetWorker() {
  worker?.terminate();
  worker = undefined;
  for (const finish of pending.values()) finish(undefined);
  pending.clear();
}

export function queryLuau<K extends keyof Results>(
  request: Extract<LuauRequest, { kind: K }> | (LuauRequest & { kind: K })
): Promise<Results[K] | undefined>;
export async function queryLuau(request: LuauRequest): Promise<Response> {
  if (typeof Worker === 'undefined') {
    const analysis = await import('./luauAnalysis');
    switch (request.kind) {
      case 'diagnostics': return analysis.analyzeLuau(request.code);
      case 'complete': return analysis.completeLuau(request.code, request.position);
      case 'inspect': return analysis.inspectLuau(request.code, request.position);
    }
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
    try { worker!.postMessage({ id, request }); }
    catch { resetWorker(); }
  });
}
