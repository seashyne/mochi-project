// Zlib inflate for PNG IDAT/zTXt payloads. Uses the platform DecompressionStream
// (available on Cloudflare Workers and Node >= 18), so no dependency is added.

/** Inflates a zlib (RFC 1950) stream. Returns null when the payload is corrupt. */
export async function inflateZlib(data: Uint8Array): Promise<Uint8Array | null> {
  if (data.length === 0) return null;
  const Decompressor = (globalThis as { DecompressionStream?: typeof DecompressionStream }).DecompressionStream;
  if (!Decompressor) return null;
  try {
    // Copy into a standalone buffer: the source may be a view on a larger body.
    const source = new Uint8Array(data.byteLength);
    source.set(data);
    const input = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(source);
        controller.close();
      }
    });
    const stream = input.pipeThrough(new Decompressor('deflate'));
    const buffer = await new Response(stream).arrayBuffer();
    return new Uint8Array(buffer);
  } catch {
    return null;
  }
}
