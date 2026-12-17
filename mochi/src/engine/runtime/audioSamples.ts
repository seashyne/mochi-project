// WebAudio side of uploaded samples: fetching and decoding. Id resolution
// lives in engine/assets/assetResolver.ts so models, textures and audio share
// one cache and one refusal policy. Kept out of AudioBus so the bus stays
// routing and mixing.

import { resolveAssetUrl } from '../assets/assetResolver';

/** Resolves `acc_...` through the shared asset resolver. Returns null when it refuses. */
export async function resolveAccessAssetUrl(accessId: string): Promise<string | null> {
  return resolveAssetUrl(accessId);
}

/** Fetches and decodes an audio file. Returns null on any failure, never throws. */
export async function decodeSampleFromUrl(
  ctx: AudioContext,
  url: string
): Promise<AudioBuffer | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    return await ctx.decodeAudioData(await response.arrayBuffer());
  } catch {
    return null;
  }
}
