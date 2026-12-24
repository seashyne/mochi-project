// Decoder for compact binary room frames emitted by GameRoomDO and
// mochi-game-server (60 Hz Rust dedicated server):
//   Frame 1: PLAYER_STATE_FRAME (player x, y, z, rotation f32 LE)
//   Frame 2: RIGIDBODY_DELTA_FRAME (60 Hz authoritative dynamic body transforms)

import { PlayerPresence, RoomEvent, TransformDeltaPayload } from './types';

const MAGIC = 0x4d;
const VERSION = 1;
const PLAYER_STATE_FRAME = 1;
const RIGIDBODY_DELTA_FRAME = 2;
const HEADER_BYTES = 9;
const POSITION_BYTES = 16;

export interface BinaryPlayerState extends PlayerPresence {
  serverTick: number;
}

export function decodeRoomFrame(
  buffer: ArrayBuffer
): RoomEvent<BinaryPlayerState> | RoomEvent<TransformDeltaPayload> | null {
  if (buffer.byteLength < HEADER_BYTES) return null;

  const view = new DataView(buffer);
  if (view.getUint8(0) !== MAGIC || view.getUint8(1) !== VERSION) return null;

  const frameType = view.getUint8(2);
  const tick = view.getUint32(4, true);

  if (frameType === PLAYER_STATE_FRAME) {
    if (buffer.byteLength < HEADER_BYTES + POSITION_BYTES) return null;
    const idLength = view.getUint8(8);
    const stateOffset = HEADER_BYTES + idLength;
    if (idLength === 0 || buffer.byteLength < stateOffset + POSITION_BYTES) return null;

    const id = new TextDecoder().decode(new Uint8Array(buffer, HEADER_BYTES, idLength));
    return {
      type: 'player_state',
      senderId: id,
      timestamp: Date.now(),
      data: {
        id,
        username: '',
        x: view.getFloat32(stateOffset, true),
        y: view.getFloat32(stateOffset + 4, true),
        z: view.getFloat32(stateOffset + 8, true),
        rotation: view.getFloat32(stateOffset + 12, true),
        joinedAt: 0,
        serverTick: tick
      }
    };
  }

  if (frameType === RIGIDBODY_DELTA_FRAME) {
    if (buffer.byteLength < 10) return null;
    const count = view.getUint16(8, true);
    const entries: TransformDeltaPayload['entries'] = [];
    const decoder = new TextDecoder();
    let offset = 10;
    for (let i = 0; i < count; i++) {
      if (offset + 1 > buffer.byteLength) break;
      const idLen = view.getUint8(offset);
      offset += 1;
      if (idLen === 0 || offset + idLen + POSITION_BYTES > buffer.byteLength) break;
      const id = decoder.decode(new Uint8Array(buffer, offset, idLen));
      offset += idLen;
      entries.push({
        id,
        x: view.getFloat32(offset, true),
        y: view.getFloat32(offset + 4, true),
        z: view.getFloat32(offset + 8, true),
        ry: view.getFloat32(offset + 12, true)
      });
      offset += POSITION_BYTES;
    }
    return {
      type: 'transform_delta',
      senderId: 'server',
      timestamp: Date.now(),
      data: { tick, entries, removed: [] }
    };
  }

  return null;
}
