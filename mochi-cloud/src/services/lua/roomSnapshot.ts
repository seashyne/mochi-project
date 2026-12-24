// Only public, previously replicated room values belong in the initial frame.
// Private player data and the platform stores stay on the server.
export function joinSnapshot(state: ReadonlyMap<string, unknown>): Record<string, unknown> {
  const entries: Array<[string, unknown]> = [];
  const encoder = new TextEncoder();
  let remaining = 24 * 1024;
  let visited = 0;
  for (const [key, value] of state) {
    if (++visited > 64) break;
    try {
      const bytes = encoder.encode(JSON.stringify([key, value])).length;
      if (bytes > remaining || bytes > 8192) continue;
      entries.push([key, value]);
      remaining -= bytes;
    } catch {
      // A non-serializable value should not prevent other players from joining.
    }
  }
  return Object.fromEntries(entries);
}
