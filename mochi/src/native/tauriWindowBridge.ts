// Native desktop window controls bridge for frameless Tauri v2 apps.
// Degrades cleanly to no-ops on pure web builds.

import { invokeTauri, isTauri } from './tauriBridge';

export async function minimizeNativeWindow(): Promise<void> {
  if (!isTauri()) return;
  try {
    await invokeTauri<void>('mochi_window_minimize');
  } catch {
    /* ignore window control error */
  }
}

export async function toggleMaximizeNativeWindow(): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    const res = await invokeTauri<boolean>('mochi_window_toggle_maximize');
    return res === true;
  } catch {
    return false;
  }
}

export async function isNativeWindowMaximized(): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    const res = await invokeTauri<boolean>('mochi_window_is_maximized');
    return res === true;
  } catch {
    return false;
  }
}

export async function closeNativeWindow(): Promise<void> {
  if (!isTauri()) return;
  try {
    await invokeTauri<void>('mochi_window_close');
  } catch {
    /* ignore window control error */
  }
}

export async function startNativeWindowDrag(): Promise<void> {
  if (!isTauri()) return;
  try {
    await invokeTauri<void>('mochi_window_start_drag');
  } catch {
    /* ignore window drag error */
  }
}
