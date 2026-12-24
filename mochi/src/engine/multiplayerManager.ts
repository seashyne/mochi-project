// Multiplayer peer replication and interpolation manager for Mochi 3D runtime
// Synchronizes remote player avatars, orientations, and smooth lerp interpolation

import * as THREE from 'three';
import { RealtimeRoomClient } from '../api/rooms';
import { PlayerPresence, RoomEvent, TransformDeltaPayload } from '../api/types';
import { createPeerAvatar, stepPeerAvatarMotion, triggerPeerEmote, updatePeerAvatarName } from './peerAvatar';

function addListener<T>(set: Set<T>, listener: T): () => void {
  set.add(listener);
  return () => { set.delete(listener); };
}

function lerpAngle(current: number, target: number, t: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * t;
}

const TELEPORT_SNAP_SQ = 18 * 18;

export interface RemotePeer {
  id: string;
  username: string;
  group: THREE.Group;
  targetPosition: THREE.Vector3;
  targetRotation: number;
  lastUpdate: number;
}

export class MultiplayerManager {
  private peers: Map<string, RemotePeer> = new Map();
  private scene: THREE.Scene | null = null;
  private roomClient: RealtimeRoomClient | null = null;
  private unsubscribeRoom: (() => void) | null = null;
  private lastBroadcastTime = 0;
  private readonly BROADCAST_INTERVAL_MS = 50; // 20Hz update tick
  private scriptRpcListeners: Set<(eventName: string, data: unknown) => void> = new Set();
  private stateReplicateListeners: Set<(key: string, value: unknown) => void> = new Set();
  private worldOpListeners: Set<(op: unknown) => void> = new Set();
  private localPlayerId: string | null = null;
  private correctionListeners = new Set<(position: { x: number; y: number; z: number }) => void>();
  private transformDeltaListeners: Set<(payload: TransformDeltaPayload, senderId: string) => void> = new Set();

  public attach(scene: THREE.Scene, client: RealtimeRoomClient): void {
    this.scene = scene;
    this.roomClient = client;
    this.unsubscribeRoom = client.subscribe((event: RoomEvent) => { this.handleRoomEvent(event); });
  }

  public detach(): void {
    if (this.unsubscribeRoom) { this.unsubscribeRoom(); this.unsubscribeRoom = null; }
    this.peers.forEach((peer) => {
      if (this.scene) this.scene.remove(peer.group);
      (peer.group.userData.dispose as (() => void) | undefined)?.();
    });
    this.peers.clear();
    this.scene = null;
    this.roomClient = null;
  }

  public updateLocalPlayer(position: THREE.Vector3, rotationY: number): void {
    if (!this.roomClient || !this.roomClient.isConnected()) return;
    const now = performance.now();
    if (now - this.lastBroadcastTime >= this.BROADCAST_INTERVAL_MS) {
      this.lastBroadcastTime = now;
      this.roomClient.send({
        type: 'player_state',
        timestamp: Date.now(),
        data: {
          x: Number(position.x.toFixed(2)),
          y: Number(position.y.toFixed(2)),
          z: Number(position.z.toFixed(2)),
          rotation: Number(rotationY.toFixed(2))
        }
      });
    }
  }

  /** Informs the room of an authored spawn/respawn so movement validation accepts the reset cleanly. */
  public notifyRespawn(position: { x: number; y: number; z: number }, rotationY = 0): void {
    this.lastBroadcastTime = performance.now();
    if (!this.roomClient || !this.roomClient.isConnected()) return;
    this.roomClient.send({
      type: 'player_respawn',
      timestamp: Date.now(),
      data: {
        x: Number(position.x.toFixed(2)),
        y: Number(position.y.toFixed(2)),
        z: Number(position.z.toFixed(2)),
        rotation: Number(rotationY.toFixed(2))
      }
    });
  }

  // Interpolate remote peer avatars smoothly each render frame
  public update(deltaTime: number): void {
    const dt = Math.max(0.001, Math.min(0.05, deltaTime));
    const lerpFactor = 1 - Math.exp(-14 * dt);
    this.peers.forEach((peer) => {
      if (peer.group.position.distanceToSquared(peer.targetPosition) > TELEPORT_SNAP_SQ) {
        peer.group.position.copy(peer.targetPosition);
      } else {
        peer.group.position.lerp(peer.targetPosition, lerpFactor);
      }
      peer.group.rotation.y = lerpAngle(peer.group.rotation.y, peer.targetRotation, lerpFactor);
      stepPeerAvatarMotion(peer.group, dt);
    });
  }

  public getPeers(): RemotePeer[] { return Array.from(this.peers.values()); }

  public getPeerPositions(): Map<string, { x: number; y: number; z: number }> {
    const out = new Map<string, { x: number; y: number; z: number }>();
    this.peers.forEach((peer, id) => {
      out.set(id, { x: peer.group.position.x, y: peer.group.position.y, z: peer.group.position.z });
    });
    return out;
  }

  public sendLeaderstats(stats: Record<string, number | string>): void {
    if (!this.roomClient || !this.roomClient.isConnected()) return;
    this.roomClient.send({ type: 'leaderstats', timestamp: Date.now(), data: { stats } });
  }

  public sendScriptRpc(eventName: string, data?: unknown): void {
    if (!this.roomClient || !this.roomClient.isConnected()) return;
    this.roomClient.send({ type: 'script_rpc', timestamp: Date.now(), data: { eventName, data } });
  }

  public onScriptRpc(listener: (eventName: string, data: unknown) => void): () => void {
    return addListener(this.scriptRpcListeners, listener);
  }

  public onStateReplicate(listener: (key: string, value: unknown) => void): () => void {
    return addListener(this.stateReplicateListeners, listener);
  }

  public sendWorldOp(op: unknown): void {
    if (!this.roomClient || !this.roomClient.isConnected()) return;
    this.roomClient.send({ type: 'world_op', timestamp: Date.now(), data: op });
  }

  public onWorldOp(listener: (op: unknown) => void): () => void {
    return addListener(this.worldOpListeners, listener);
  }

  /** This client's own player id, preventing self-clones and enabling server corrections. */
  public setLocalPlayerId(id: string | null): void {
    this.localPlayerId = id;
    if (id && this.peers.has(id)) this.removePeer(id);
  }

  public onCorrection(listener: (position: { x: number; y: number; z: number }) => void): () => void {
    return addListener(this.correctionListeners, listener);
  }

  public sendTransformDelta(payload: TransformDeltaPayload): void {
    if (!this.roomClient || !this.roomClient.isConnected()) return;
    this.roomClient.send({ type: 'transform_delta', timestamp: Date.now(), data: payload });
  }

  public onTransformDelta(listener: (payload: TransformDeltaPayload, senderId: string) => void): () => void {
    return addListener(this.transformDeltaListeners, listener);
  }

  private handleRoomEvent(event: RoomEvent): void {
    switch (event.type) {
      case 'script_rpc': {
        const payload = event.data as { eventName?: string; data?: unknown } | undefined;
        if (payload?.eventName) this.scriptRpcListeners.forEach((l) => l(payload.eventName!, payload.data));
        break;
      }
      case 'state_replicate': {
        const payload = event.data as { key?: string; value?: unknown } | undefined;
        if (payload?.key) this.stateReplicateListeners.forEach((l) => l(payload.key!, payload.value));
        break;
      }
      case 'transform_delta': {
        const payload = event.data as TransformDeltaPayload | undefined;
        if (payload && Array.isArray(payload.entries)) {
          const senderId = event.senderId ?? 'peer';
          this.transformDeltaListeners.forEach((l) => l(payload, senderId));
        }
        break;
      }
      case 'world_op': {
        const payload = event.data as { kind?: string } | undefined;
        if (payload && (payload.kind === 'spawn' || payload.kind === 'destroy')) {
          this.worldOpListeners.forEach((l) => l(payload));
        }
        break;
      }
      case 'room_state': {
        const data = event.data as { playerId?: string; players?: PlayerPresence[] } | undefined;
        if (data?.playerId && !this.localPlayerId) this.setLocalPlayerId(data.playerId);
        if (data && Array.isArray(data.players)) {
          data.players.forEach((p) => {
            if (p.id && p.id !== data.playerId && p.id !== this.localPlayerId) this.upsertPeer(p);
          });
        }
        break;
      }
      case 'player_joined': {
        const presence = event.data as PlayerPresence | undefined;
        if (presence?.id && presence.id !== this.localPlayerId) this.upsertPeer(presence);
        break;
      }
      case 'player_state': {
        const presence = event.data as (PlayerPresence & { corrected?: string }) | undefined;
        if (!presence?.id) break;
        if (presence.id === this.localPlayerId) {
          if (presence.corrected) {
            const position = { x: presence.x ?? 0, y: presence.y ?? 0, z: presence.z ?? 0 };
            this.correctionListeners.forEach((l) => l(position));
          }
          break;
        }
        this.upsertPeer(presence);
        break;
      }
      case 'player_emote': {
        const data = event.data as { playerId?: string; emoteId?: string } | undefined;
        const pid = data?.playerId || event.senderId;
        if (!pid || pid === this.localPlayerId) break;
        const peer = this.peers.get(pid);
        if (peer && data?.emoteId) triggerPeerEmote(peer.group, data.emoteId);
        break;
      }
      case 'player_left': {
        const data = event.data as { playerId?: string } | undefined;
        const targetId = data?.playerId || event.senderId;
        if (targetId) this.removePeer(targetId);
        break;
      }
    }
  }

  private upsertPeer(presence: PlayerPresence): void {
    if (!this.scene || (this.localPlayerId && presence.id === this.localPlayerId)) return;
    let peer = this.peers.get(presence.id);
    const incomingName = (presence.username || '').trim();

    if (!peer) {
      const displayName = incomingName || 'Player';
      const group = createPeerAvatar(displayName, presence.id);
      this.scene.add(group);
      peer = {
        id: presence.id,
        username: displayName,
        group,
        targetPosition: new THREE.Vector3(presence.x || 0, presence.y || 0, presence.z || 0),
        targetRotation: presence.rotation || 0,
        lastUpdate: Date.now()
      };
      peer.group.position.copy(peer.targetPosition);
      peer.group.rotation.y = peer.targetRotation;
      this.peers.set(presence.id, peer);
    } else {
      if (incomingName && incomingName !== peer.username && (peer.username === 'Player' || peer.username === peer.id)) {
        peer.username = incomingName;
        updatePeerAvatarName(peer.group, incomingName);
      }
      if (typeof presence.x === 'number' && typeof presence.y === 'number' && typeof presence.z === 'number') {
        peer.targetPosition.set(presence.x, presence.y, presence.z);
      }
      if (typeof presence.rotation === 'number') peer.targetRotation = presence.rotation;
      peer.lastUpdate = Date.now();
    }
  }

  private removePeer(id: string): void {
    const peer = this.peers.get(id);
    if (peer && this.scene) {
      this.scene.remove(peer.group);
      (peer.group.userData.dispose as (() => void) | undefined)?.();
      this.peers.delete(id);
    }
  }
}
