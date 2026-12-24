// Tests for hybrid room transport URL resolution (Edge DO vs Dedicated Rust 60 Hz)
// and binary Frame 1 (player_state) + Frame 2 (60 Hz rigidbody transform_delta) decoding.

import { describe, expect, it } from 'vitest';
import { decodeRoomFrame } from '../src/api/roomBinary';
import { buildAssignedWebSocketUrl } from '../src/api/rooms';

function buildRigidBodyFrame(
  tick: number,
  entries: Array<{ id: string; x: number; y: number; z: number; ry: number }>
): ArrayBuffer {
  const encoder = new TextEncoder();
  const parts = entries.map((e) => ({ ...e, id: encoder.encode(e.id) }));
  const byteLen = 10 + parts.reduce((sum, p) => sum + 1 + p.id.length + 16, 0);
  const buf = new ArrayBuffer(byteLen);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);
  view.setUint8(0, 0x4d);
  view.setUint8(1, 1);
  view.setUint8(2, 2); // RIGIDBODY_DELTA_FRAME
  view.setUint8(3, 0);
  view.setUint32(4, tick, true);
  view.setUint16(8, parts.length, true);
  let off = 10;
  for (const p of parts) {
    view.setUint8(off, p.id.length);
    off += 1;
    bytes.set(p.id, off);
    off += p.id.length;
    view.setFloat32(off, p.x, true);
    view.setFloat32(off + 4, p.y, true);
    view.setFloat32(off + 8, p.z, true);
    view.setFloat32(off + 12, p.ry, true);
    off += 16;
  }
  return buf;
}

describe('Hybrid Room Transport & 60 Hz Binary Frame Codec', () => {
  it('decodes Frame 2 rigid-body delta snapshots emitted by mochi-game-server', () => {
    const frame = buildRigidBodyFrame(420, [
      { id: 'crate_1', x: 1.5, y: 0.5, z: -2.25, ry: 0.75 },
      { id: 'car_0', x: 12.0, y: 1.0, z: 4.0, ry: 1.5 }
    ]);
    const decoded = decodeRoomFrame(frame);
    expect(decoded).not.toBeNull();
    expect(decoded?.type).toBe('transform_delta');
    const data = decoded?.data as { tick: number; entries: Array<{ id: string; x: number; y: number; z: number; ry: number }> };
    expect(data.tick).toBe(420);
    expect(data.entries).toHaveLength(2);
    expect(data.entries[0].id).toBe('crate_1');
    expect(data.entries[0].x).toBeCloseTo(1.5, 4);
    expect(data.entries[1].id).toBe('car_0');
    expect(data.entries[1].ry).toBeCloseTo(1.5, 4);
  });

  it('builds WebSocket URLs cleanly for both Edge DO paths and Dedicated Rust server URLs', () => {
    const edgeUrl = buildAssignedWebSocketUrl(
      { endpoint: '/api/v1/rooms/obby%230/ws?shard=0' },
      { fallbackBaseUrl: 'https://api.tonnam.online', playerId: 'u1', binary: true, gameId: 'g1' }
    );
    expect(edgeUrl).toContain('wss://api.tonnam.online/api/v1/rooms/obby%230/ws');
    expect(edgeUrl).toContain('shard=0');
    expect(edgeUrl).toContain('binary=1');
    expect(edgeUrl).toContain('gameId=g1');

    const rustUrl = buildAssignedWebSocketUrl(
      { endpoint: 'https://sg-game.tonnam.online/rooms/arena%230?shard=0' },
      { playerId: 'u2', binary: true, token: 'jwt_tok' }
    );
    expect(rustUrl).toContain('wss://sg-game.tonnam.online/rooms/arena%230');
    expect(rustUrl).toContain('playerId=u2');
    expect(rustUrl).toContain('binary=1');
    expect(rustUrl).toContain('token=jwt_tok');
  });
});
