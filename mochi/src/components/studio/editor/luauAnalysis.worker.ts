import { analyzeLuau, completeLuau, inspectLuau } from './luauAnalysis';
import type { LuauRequest } from './luauWorkerClient';

self.onmessage = async ({ data: { id, request } }: MessageEvent<{ id: number; request: LuauRequest }>) => {
  try {
    const { code } = request;
    const result = request.kind === 'diagnostics' ? await analyzeLuau(code)
      : request.kind === 'complete' ? await completeLuau(code, request.position)
      : await inspectLuau(code, request.position);
    self.postMessage({ id, result });
  } catch {
    self.postMessage({ id, result: undefined });
  }
};
