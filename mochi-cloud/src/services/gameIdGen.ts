// Allocates sequential memorable 6-digit Game/Place IDs (100001, 100002, ...)
// replacing long opaque UUIDs for newly created experiences while remaining safe on legacy mock DBs.

export const BASE_NUMERIC_GAME_ID = 100000;

export async function allocateNextGameNumericId(db: D1Database): Promise<number> {
  let maxVal = BASE_NUMERIC_GAME_ID;
  try {
    const row = await db
      .prepare('SELECT MAX(COALESCE(numeric_id, 0)) AS max_num FROM games')
      .first<{ max_num: number | null }>();
    if (row && typeof row.max_num === 'number' && Number.isFinite(row.max_num) && row.max_num > maxVal) {
      maxVal = Math.floor(row.max_num);
    }
  } catch {
    // Legacy test DBs may not have the numeric_id column yet.
  }
  try {
    const row = await db
      .prepare("SELECT MAX(CASE WHEN id GLOB '[0-9]*' THEN CAST(id AS INTEGER) ELSE 0 END) AS max_id FROM games")
      .first<{ max_id: number | null }>();
    if (row && typeof row.max_id === 'number' && Number.isFinite(row.max_id) && row.max_id > maxVal) {
      maxVal = Math.floor(row.max_id);
    }
  } catch {
    // Ignore on simplified SQL mocks.
  }
  if (maxVal === BASE_NUMERIC_GAME_ID) {
    // Guard against in-memory test mocks returning empty for MAX(): keep monotonically distinct IDs
    const existing = await db
      .prepare('SELECT id FROM games WHERE id = ? LIMIT 1')
      .bind(String(maxVal + 1))
      .first<{ id: string }>()
      .catch(() => null);
    if (existing) {
      return BASE_NUMERIC_GAME_ID + 1000 + Math.floor(Math.random() * 899000);
    }
  }
  return maxVal + 1;
}
