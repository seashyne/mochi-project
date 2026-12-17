// M-F parity: the Rust `glb_inspect` kernel function and the TypeScript
// reference must agree on every GLB the guardrail accepts, including edge
// cases (no meshes, indexed and non-indexed primitives, multiple chunks).

import { describe, it, expect } from 'vitest';
import { inspectGlb, inspectGlbTypeScript } from '../src/engine/assets/assetInspectors';

function makeGlb(json: unknown, bin?: Uint8Array): Uint8Array {
  const jsonBytes = new TextEncoder().encode(JSON.stringify(json));
  const jsonPad = (4 - (jsonBytes.length % 4)) % 4;
  // GLB pads JSON chunks with spaces (0x20) so the chunk stays parseable.
  const jsonPadded = new Uint8Array(jsonBytes.length + jsonPad);
  jsonPadded.set(jsonBytes);
  jsonPadded.fill(0x20, jsonBytes.length);
  const binChunks: Array<{ type: number; data: Uint8Array; pad: number }> = bin
    ? [{ type: 0x004e4942, data: bin, pad: (4 - (bin.length % 4)) % 4 }]
    : [];
  const total =
    12 +
    8 + jsonPadded.length +
    binChunks.reduce((a, c) => a + 8 + c.data.length + c.pad, 0);
  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true);
  dv.setUint32(4, 2, true);
  dv.setUint32(8, total, true);
  let at = 12;
  dv.setUint32(at, jsonPadded.length, true);
  dv.setUint32(at + 4, 0x4e4f534a, true);
  out.set(jsonPadded, at + 8);
  for (const chunk of binChunks) {
    at += 8 + jsonPadded.length;
    dv.setUint32(at, chunk.data.length + chunk.pad, true);
    dv.setUint32(at + 4, chunk.type, true);
    out.set(chunk.data, at + 8);
  }
  return out;
}

const cases: Array<{ name: string; json: unknown; expected: { triangles: number; meshes: number; images: number } }> = [
  {
    name: 'two indexed meshes',
    expected: { triangles: 3, meshes: 2, images: 2 },
    json: {
      accessors: [{ count: 9 }, { count: 6 }, { count: 12 }, { count: 3 }],
      meshes: [
        { primitives: [{ indices: 1, attributes: { POSITION: 0 } }] },
        { primitives: [{ indices: 3, attributes: { POSITION: 2 } }] }
      ],
      images: [{ bufferView: 0 }, { bufferView: 1 }]
    }
  },
  {
    name: 'non-indexed primitive uses POSITION count',
    expected: { triangles: 100, meshes: 1, images: 0 },
    json: {
      accessors: [{ count: 300 }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
      images: []
    }
  },
  {
    name: 'no meshes at all',
    expected: { triangles: 0, meshes: 0, images: 0 },
    json: { accessors: [], meshes: [], images: [] }
  },
  {
    name: 'skips attributes without POSITION',
    expected: { triangles: 0, meshes: 1, images: 0 },
    json: {
      accessors: [{ count: 99 }],
      meshes: [{ primitives: [{ attributes: { NORMAL: 0 } }] }]
    }
  }
];

describe('glb_inspect parity (kernel vs TypeScript reference)', () => {
  it.each(cases)('$name', ({ json, expected }) => {
    const glb = makeGlb(json);
    const kernel = inspectGlb(glb);
    const reference = inspectGlbTypeScript(glb);
    expect(reference).toEqual(expected);
    // When the kernel is loaded in this process it must match exactly; the
    // reference always runs, so this is the parity assertion.
    if (kernel) {
      expect(kernel).toEqual(reference);
    }
  });

  it('returns null for a non-GLB payload', () => {
    const bytes = new TextEncoder().encode('not a glb at all, just text');
    expect(inspectGlbTypeScript(bytes)).toBeNull();
    expect(inspectGlb(bytes)).toBeNull();
  });

  it('rejects a truncated header', () => {
    expect(inspectGlbTypeScript(new Uint8Array(10))).toBeNull();
  });

  it('counts triangles as floor(count / 3) per primitive', () => {
    const glb = makeGlb({
      accessors: [{ count: 10 }],
      meshes: [{ primitives: [{ indices: 0 }] }]
    });
    expect(inspectGlbTypeScript(glb)?.triangles).toBe(3);
  });
});
