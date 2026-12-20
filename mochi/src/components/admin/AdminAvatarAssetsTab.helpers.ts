// Presentation helpers for the Admin avatar assets tab.

import type { AdminAssetStatus } from '../../api/adminAssets';

export interface AssetStatusCopy {
  assetStatusActive: string;
  assetStatusDelisted: string;
  assetStatusBlocked: string;
}

export function badgeClass(status: AdminAssetStatus): string {
  if (status === 'active') return 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300';
  if (status === 'delisted') return 'bg-amber-500/15 border-amber-500/30 text-amber-300';
  return 'bg-rose-500/15 border-rose-500/30 text-rose-300';
}

export function statusLabel(status: AdminAssetStatus, copy: AssetStatusCopy): string {
  if (status === 'active') return copy.assetStatusActive;
  if (status === 'delisted') return copy.assetStatusDelisted;
  return copy.assetStatusBlocked;
}
