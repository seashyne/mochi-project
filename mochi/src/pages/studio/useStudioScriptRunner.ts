// Runs the authoring Luau script against the real headless GameRuntime (StudioScriptRunner)
// seeded with live document objects, and pipes output/errors into both ScriptConsole and Output.

import { useCallback, useEffect, useRef, useState } from 'react';
import type { LuaLogEntry } from '../../engine/lua';
import { StudioScriptRunner } from '../../engine/runtime/studioScriptRunner';
import type { StudioObject } from '../../engine/studio/types';
import type { StudioSystemLogApi } from '../../components/studio/shell/useStudioSystemLog';

export interface StudioScriptRunnerApi {
  logs: LuaLogEntry[];
  executionTimeMs: number | null;
  hasError: boolean;
  errorMessage: string | null;
  isTesting: boolean;
  clearLogs: () => void;
  runTest: (code: string, targetObjectId?: string | null) => Promise<void>;
}

export function useStudioScriptRunner(
  log: StudioSystemLogApi,
  getObjects?: () => StudioObject[],
  getActiveTargetId?: () => string | null
): StudioScriptRunnerApi {
  const [logs, setLogs] = useState<LuaLogEntry[]>([]);
  const [executionTimeMs, setExecutionTimeMs] = useState<number | null>(null);
  const [hasError, setHasError] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isTesting, setIsTesting] = useState(false);

  const runnerRef = useRef<StudioScriptRunner | null>(null);
  const getObjectsRef = useRef(getObjects);
  const getActiveTargetRef = useRef(getActiveTargetId);
  getObjectsRef.current = getObjects;
  getActiveTargetRef.current = getActiveTargetId;

  useEffect(() => () => {
    runnerRef.current?.dispose();
    runnerRef.current = null;
  }, []);

  const runTest = useCallback(async (code: string, explicitTargetId?: string | null) => {
    setIsTesting(true);
    setHasError(false);
    setErrorMessage(null);
    if (!runnerRef.current) runnerRef.current = new StudioScriptRunner();
    const runner = runnerRef.current;
    const objects = getObjectsRef.current?.() ?? [];
    const targetId = explicitTargetId !== undefined ? explicitTargetId : (getActiveTargetRef.current?.() ?? null);

    try {
      const summary = await runner.run(code, objects, targetId);
      const entries = runner.consoleSession.getSnapshot().entries;
      const mappedLogs: LuaLogEntry[] = entries.map((entry) => ({
        level: entry.level === 'error' ? 'error' : entry.level === 'warn' ? 'warn' : 'info',
        message: entry.message,
        timestamp: entry.timestamp
      }));
      const elapsedMs = Math.max(0, Math.round(summary.executionTimeMs));
      setLogs(mappedLogs);
      setExecutionTimeMs(elapsedMs);
      setHasError(summary.hasError);
      if (summary.hasError && summary.errorMessage) setErrorMessage(summary.errorMessage);
      mappedLogs.forEach((entry) =>
        log.push(entry.level === 'error' ? 'error' : entry.level === 'warn' ? 'warn' : 'info', 'Lua', entry.message)
      );
      if (summary.hasError && summary.errorMessage && !mappedLogs.some((e) => e.message === summary.errorMessage)) {
        log.push('error', 'Lua', summary.errorMessage);
      }
      log.push(summary.hasError ? 'error' : 'success', 'Lua', `Script finished in ${elapsedMs}ms`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setHasError(true);
      setErrorMessage(message);
      log.push('error', 'Lua', message);
    } finally {
      setIsTesting(false);
    }
  }, [log]);

  const clearLogs = useCallback(() => setLogs([]), []);

  return {
    logs,
    executionTimeMs,
    hasError,
    errorMessage,
    isTesting,
    clearLogs,
    runTest
  };
}
