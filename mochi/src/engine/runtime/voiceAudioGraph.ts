// WebAudio spatial graph & media element helpers extracted from VoiceChatClient.

import { attenuationGain, MAX_AUDIBLE_DISTANCE, panFor, type SpatialPoint } from './audioSpatial';

export interface PeerVoiceLink {
  pc: RTCPeerConnection;
  remoteStream: MediaStream | null;
  gainNode: GainNode | null;
  pannerNode: StereoPannerNode | null;
  audioEl: HTMLAudioElement | null;
}

export function attachLocalAudioTracks(pc: RTCPeerConnection, localStream: MediaStream | null): void {
  if (!localStream) return;
  const existingSenders = pc.getSenders();
  for (const track of localStream.getAudioTracks()) {
    if (!existingSenders.some((s) => s.track?.id === track.id)) {
      pc.addTrack(track, localStream);
    }
  }
}

export function mountRemoteStreamAudio(
  link: PeerVoiceLink,
  stream: MediaStream,
  audioCtx: AudioContext | null,
  outputDeviceId: string
): void {
  if (typeof document !== 'undefined') {
    const audio = document.createElement('audio');
    audio.srcObject = stream;
    audio.muted = true;
    void audio.play().catch(() => {});
    const sinkEl = audio as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };
    if (sinkEl.setSinkId && outputDeviceId !== 'default') {
      void sinkEl.setSinkId(outputDeviceId).catch(() => {});
    }
    link.audioEl = audio;
  }

  if (!audioCtx) return;
  if (audioCtx.state === 'suspended') void audioCtx.resume().catch(() => {});
  try {
    const src = audioCtx.createMediaStreamSource(stream);
    const panner = audioCtx.createStereoPanner();
    const gain = audioCtx.createGain();
    src.connect(panner);
    panner.connect(gain);
    gain.connect(audioCtx.destination);
    link.pannerNode = panner;
    link.gainNode = gain;
  } catch {
    // Fallback safely when browser environment lacks WebAudio MediaStream nodes
  }
}

export function applySpatialPeerGain(
  peers: Map<string, PeerVoiceLink>,
  mutedPeerIds: Set<string>,
  spatialEnabled: boolean,
  listener: SpatialPoint,
  listenerYaw: number,
  peerPositions: Map<string, SpatialPoint>
): void {
  for (const [peerId, link] of peers.entries()) {
    if (!link.gainNode) continue;
    if (mutedPeerIds.has(peerId)) {
      link.gainNode.gain.value = 0;
      continue;
    }
    const pos = peerPositions.get(peerId);
    if (!pos || !spatialEnabled) {
      link.gainNode.gain.value = 1;
      if (link.pannerNode) link.pannerNode.pan.value = 0;
      continue;
    }
    const dist = Math.hypot(pos.x - listener.x, pos.y - listener.y, pos.z - listener.z);
    link.gainNode.gain.value = attenuationGain(dist, {
      refDistance: 2.5,
      maxDistance: MAX_AUDIBLE_DISTANCE
    });
    if (link.pannerNode) {
      link.pannerNode.pan.value = panFor({ ...listener, yaw: listenerYaw }, pos);
    }
  }
}
