export interface LoadBenchOptions {
  url: string;
  rooms: number;
  clients: number;
  ticks: number;
  intervalMs: number;
  gameId: string;
  pingEvery?: number;
}

export interface LatencySummary {
  count: number;
  p50Ms: number;
  p95Ms: number;
  maxMs: number;
  avgMs: number;
}

export interface LoadBenchSummary {
  rooms: number;
  targetClients: number;
  connectedClients: number;
  connectErrors: number;
  sendErrors: number;
  sentFrames: number;
  totalReceived: number;
  elapsedMs: number;
  latency: LatencySummary;
}

export function parseLoadArgs(argv: string[]): LoadBenchOptions;
export function buildRoomWsUrl(baseUrl: string, roomId: string, playerId: string, gameId: string): string;
export function summarizeLatencies(samplesMs: number[]): LatencySummary;
export function runRoomLoadBench(
  options: LoadBenchOptions,
  createSocket?: (url: string) => WebSocket
): Promise<LoadBenchSummary>;
