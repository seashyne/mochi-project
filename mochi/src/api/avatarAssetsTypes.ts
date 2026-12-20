// Types for registry-backed wearable descriptors and appearance manifests.
// Split out of api/types.ts, which sits at the 300-line ceiling.

export type AvatarRender =
  | { type: 'primitive'; style: string; color: string }
  | { type: 'glb'; url: string; bounds: [number, number, number] }
  | { type: 'texture'; url: string }
  | null;

export interface AvatarAssetDescriptor {
  assetId: string;
  name?: string | null;
  accessId: string | null;
  slot: string;
  kind: string;
  versionHash: string | null;
  status: 'active' | 'delisted' | 'blocked' | 'unknown';
  render: AvatarRender;
  reason: string | null;
}

export interface AvatarAppearanceManifest {
  userId: string;
  rigId: string;
  appearanceVersion: number;
  colors: {
    headColor: string;
    torsoColor: string;
    leftArmColor: string;
    rightArmColor: string;
    leftLegColor: string;
    rightLegColor: string;
  };
  layers: Record<string, string | null>;
  emotePackId: string | null;
  emoteIds: string[];
}
