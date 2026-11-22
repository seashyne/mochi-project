// WebRTC 3D Spatial Voice Chat client: negotiates peer connections through
// GameRoomDO voice_signal events and attenuates/pans remote voices via audioSpatial.

import type { RoomEvent } from '../../api/types';
import type { RealtimeRoomClient } from '../../api/rooms';
import type { SpatialPoint } from './audioSpatial';
import {
  applySpatialPeerGain,
  attachLocalAudioTracks,
  mountRemoteStreamAudio,
  type PeerVoiceLink
} from './voiceAudioGraph';

const ICE_SERVERS: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];

export class VoiceChatClient {
  private roomClient: RealtimeRoomClient | null = null;
  private unsubscribeRoom: (() => void) | null = null;
  private selfId: string | null = null;
  private localStream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private readonly peers = new Map<string, PeerVoiceLink>();
  private mutedPeerIds = new Set<string>();
  private micMuted = true;
  private micDeviceId = 'default';
  private outputDeviceId = 'default';
  private spatialEnabled = true;
  private knownPeerIds: string[] = [];
  private disposed = false;

  attach(roomClient: RealtimeRoomClient, selfId: string): void {
    this.detach();
    this.roomClient = roomClient;
    this.selfId = selfId;
    this.unsubscribeRoom = roomClient.subscribe(this.handleRoomEvent);
  }

  detach(): void {
    this.unsubscribeRoom?.();
    this.unsubscribeRoom = null;
    for (const id of [...this.peers.keys()]) this.closePeer(id);
    this.roomClient = null;
    this.selfId = null;
  }

  updatePeerList(peerIds: string[]): void {
    this.knownPeerIds = peerIds.filter((id) => id !== this.selfId);
    for (const activeId of [...this.peers.keys()]) {
      if (!this.knownPeerIds.includes(activeId)) this.closePeer(activeId);
    }
    if (!this.micMuted && this.localStream) {
      for (const id of this.knownPeerIds) {
        if (!this.peers.has(id) && this.selfId && this.selfId < id) void this.initiateOffer(id);
      }
    }
  }

  setMutedPeers(muted: Set<string>): void {
    this.mutedPeerIds = muted;
  }

  setSpatialEnabled(enabled: boolean): void {
    this.spatialEnabled = enabled;
  }

  async setOutputDevice(deviceId: string): Promise<void> {
    this.outputDeviceId = deviceId || 'default';
    for (const peer of this.peers.values()) {
      const el = peer.audioEl as (HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }) | null;
      if (el?.setSinkId) {
        await el.setSinkId(this.outputDeviceId === 'default' ? '' : this.outputDeviceId).catch(() => {});
      }
    }
  }

  async setMicState(muted: boolean, micDeviceId = 'default'): Promise<void> {
    this.micMuted = muted;
    const deviceChanged = micDeviceId !== this.micDeviceId;
    this.micDeviceId = micDeviceId || 'default';

    if (muted) {
      if (this.localStream) {
        this.localStream.getAudioTracks().forEach((track) => { track.enabled = false; });
      }
      this.publishVoiceState(true, false);
      return;
    }

    await this.ensureLocalStream(deviceChanged);
    if (this.localStream) {
      this.localStream.getAudioTracks().forEach((track) => { track.enabled = true; });
    }
    this.publishVoiceState(false, false);

    if (this.localStream && this.selfId) {
      for (const peerId of this.knownPeerIds) {
        if (!this.peers.has(peerId) && this.selfId < peerId) void this.initiateOffer(peerId);
      }
    }
  }

  updateSpatial(
    listener: SpatialPoint,
    listenerYaw: number,
    peerPositions: Map<string, SpatialPoint>
  ): void {
    applySpatialPeerGain(
      this.peers, this.mutedPeerIds, this.spatialEnabled,
      listener, listenerYaw, peerPositions
    );
  }

  dispose(): void {
    this.disposed = true;
    this.detach();
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }

  private async ensureLocalStream(forceReacquire: boolean): Promise<void> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;
    if (this.localStream && !forceReacquire) return;

    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({
        audio: this.micDeviceId !== 'default' ? { deviceId: { exact: this.micDeviceId } } : true,
        video: false
      });
      for (const link of this.peers.values()) attachLocalAudioTracks(link.pc, this.localStream);
    } catch {
      this.micMuted = true;
    }
  }

  private getOrCreateAudioContext(): AudioContext | null {
    if (this.audioCtx) return this.audioCtx;
    if (typeof window === 'undefined') return null;
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    this.audioCtx = new Ctor();
    return this.audioCtx;
  }

  private createPeerConnection(peerId: string): PeerVoiceLink | null {
    if (typeof RTCPeerConnection === 'undefined') return null;
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const link: PeerVoiceLink = { pc, remoteStream: null, gainNode: null, pannerNode: null, audioEl: null };
    this.peers.set(peerId, link);

    attachLocalAudioTracks(pc, this.localStream);

    pc.onicecandidate = (ev) => {
      if (!ev.candidate || !this.roomClient) return;
      this.roomClient.send({
        type: 'voice_signal', timestamp: Date.now(),
        data: { targetPlayerId: peerId, signalType: 'ice', candidate: ev.candidate.toJSON() }
      });
    };
    pc.ontrack = (ev) => {
      const stream = ev.streams[0] ?? new MediaStream([ev.track]);
      link.remoteStream = stream;
      mountRemoteStreamAudio(link, stream, this.getOrCreateAudioContext(), this.outputDeviceId);
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') this.closePeer(peerId);
    };
    return link;
  }

  private async initiateOffer(peerId: string): Promise<void> {
    const link = this.peers.get(peerId) ?? this.createPeerConnection(peerId);
    if (!link || !this.roomClient) return;
    try {
      const offer = await link.pc.createOffer();
      await link.pc.setLocalDescription(offer);
      this.roomClient.send({
        type: 'voice_signal', timestamp: Date.now(),
        data: { targetPlayerId: peerId, signalType: 'offer', sdp: offer }
      });
    } catch {
      // Ignore transient signaling failures
    }
  }

  private handleRoomEvent = (event: RoomEvent): void => {
    if (this.disposed || event.type !== 'voice_signal' || !event.data) return;
    const data = event.data as {
      fromPlayerId?: string; signalType?: string;
      sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit;
    };
    const fromId = data.fromPlayerId ?? event.senderId;
    if (fromId && fromId !== this.selfId) void this.processSignal(fromId, data);
  };

  private async processSignal(
    fromId: string,
    data: { signalType?: string; sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit }
  ): Promise<void> {
    const link = this.peers.get(fromId) ?? this.createPeerConnection(fromId);
    if (!link) return;
    try {
      if (data.signalType === 'offer' && data.sdp) {
        await link.pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
        if (!this.micMuted) await this.ensureLocalStream(false);
        const answer = await link.pc.createAnswer();
        await link.pc.setLocalDescription(answer);
        this.roomClient?.send({
          type: 'voice_signal', timestamp: Date.now(),
          data: { targetPlayerId: fromId, signalType: 'answer', sdp: answer }
        });
      } else if (data.signalType === 'answer' && data.sdp) {
        await link.pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
      } else if (data.signalType === 'ice' && data.candidate) {
        await link.pc.addIceCandidate(new RTCIceCandidate(data.candidate));
      }
    } catch {
      // Ignore out-of-order signaling packets
    }
  }

  private closePeer(peerId: string): void {
    const link = this.peers.get(peerId);
    if (!link) return;
    link.pc.close();
    if (link.audioEl) {
      link.audioEl.srcObject = null;
      link.audioEl = null;
    }
    link.gainNode?.disconnect();
    link.pannerNode?.disconnect();
    this.peers.delete(peerId);
  }

  private publishVoiceState(muted: boolean, speaking: boolean): void {
    this.roomClient?.send({
      type: 'voice_state', timestamp: Date.now(),
      data: { muted, speaking, enabled: !muted }
    });
  }
}
