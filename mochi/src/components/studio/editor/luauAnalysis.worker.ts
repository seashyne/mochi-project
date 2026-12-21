import { analyzeLuau, completeLuau } from './luauAnalysis';

self.onmessage = async ({ data: { id, code, position } }) => {
  try {
    const result = position ? await completeLuau(code, position) : await analyzeLuau(code);
    self.postMessage({ id, result });
  } catch {
    self.postMessage({ id, result: [] });
  }
};
