// Tauri v2 native disk project store bridge (`<app_data_dir>/projects/<id>.mochi`).
// Kept separate from `tauriBridge.ts` to stay within the 300-line SRP ceiling.

import { invokeTauri } from './tauriBridge';

export interface NativeProjectSummary {
  id: string;
  title: string;
  slug: string;
  description: string;
  versionNumber: string;
  createdAt: string;
  updatedAt: string;
  objectCount: number;
  sizeBytes: number;
  filePath: string;
}

export async function listNativeProjects(): Promise<NativeProjectSummary[] | null> {
  return invokeTauri<NativeProjectSummary[]>('mochi_project_list');
}

export async function readNativeProject(id: string): Promise<string | null> {
  return invokeTauri<string | null>('mochi_project_read', { id });
}

export async function writeNativeProject(id: string, jsonContent: string): Promise<string | null> {
  return invokeTauri<string>('mochi_project_write', { id, jsonContent });
}

export async function deleteNativeProject(id: string): Promise<boolean | null> {
  return invokeTauri<boolean>('mochi_project_delete', { id });
}
