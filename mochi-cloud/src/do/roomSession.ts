// Small session helpers shared by the GameRoomDO transport code.

export interface AlarmCapableState {
  storage: { setAlarm?: (scheduledTime: number) => void | Promise<void> };
}

/**
 * Durable backstop: an alarm wakes the room even after eviction so pending
 * scripted player data is flushed.
 */
export function scheduleFlushAlarm(state: AlarmCapableState, delayMs = 1500): void {
  try {
    state.storage.setAlarm?.(Date.now() + delayMs);
  } catch {
    // Storage alarms are unavailable in local test doubles.
  }
}
