// Mock D1 handler for player_reports queries in vitest

export interface StoredPlayerReport {
  id: string;
  reporter_id: string;
  reporter_username: string;
  target_type: string;
  target_user_id: string | null;
  target_username: string | null;
  game_id: string | null;
  room_id: string | null;
  category: string;
  description: string;
  status: string;
  created_at: string;
}

export function handleReportsMockSelect<T>(
  q: string,
  boundParams: unknown[],
  reports: StoredPlayerReport[]
): T[] | null {
  if (!q.includes('FROM player_reports')) return null;
  const reporterId = String(boundParams[0] ?? '');
  const list = reports
    .filter((row) => row.reporter_id === reporterId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 20);
  return list as unknown as T[];
}

export function handleReportsMockMutation(
  q: string,
  boundParams: unknown[],
  reports: StoredPlayerReport[]
): boolean {
  if (!q.startsWith('INSERT INTO player_reports')) return false;
  reports.push({
    id: String(boundParams[0]),
    reporter_id: String(boundParams[1]),
    reporter_username: String(boundParams[2]),
    target_type: String(boundParams[3]),
    target_user_id: (boundParams[4] as string) ?? null,
    target_username: (boundParams[5] as string) ?? null,
    game_id: (boundParams[6] as string) ?? null,
    room_id: (boundParams[7] as string) ?? null,
    category: String(boundParams[8]),
    description: String(boundParams[9]),
    status: String(boundParams[10]),
    created_at: String(boundParams[11])
  });
  return true;
}
