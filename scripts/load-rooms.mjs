#!/usr/bin/env node
// M36 Multi-Room Live WebSocket Load Bench for Cloudflare Durable Object GameRoomDO.
// Usage: node scripts/load-rooms.mjs --url ws://127.0.0.1:8787 --rooms 2 --clients 15 --ticks 40 --interval 50

import { pathToFileURL } from 'node:url';

export function parseLoadArgs(argv) {
  const opts = {
    url: process.env.MOCHI_WS_URL || 'ws://127.0.0.1:8787',
    rooms: 2,
    clients: 15,
    ticks: 40,
    intervalMs: 50,
    gameId: 'bench-world'
  };
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    const next = argv[i + 1];
    if (key === '--url' && next) { opts.url = next; i += 1; }
    else if (key === '--rooms' && next) { opts.rooms = Math.max(1, Number(next) || 2); i += 1; }
    else if (key === '--clients' && next) { opts.clients = Math.max(1, Number(next) || 15); i += 1; }
    else if (key === '--ticks' && next) { opts.ticks = Math.max(1, Number(next) || 40); i += 1; }
    else if (key === '--interval' && next) { opts.intervalMs = Math.max(10, Number(next) || 50); i += 1; }
    else if (key === '--game' && next) { opts.gameId = next; i += 1; }
  }
  return opts;
}

export function buildRoomWsUrl(baseUrl, roomId, playerId, gameId) {
  const normalized = String(baseUrl)
    .trim()
    .replace(/\/+$/, '')
    .replace(/^http:\/\//i, 'ws://')
    .replace(/^https:\/\//i, 'wss://');
  const params = new URLSearchParams({
    playerId,
    username: `Bench_${playerId}`,
    binary: '0',
    gameId
  });
  return `${normalized}/api/v1/rooms/${encodeURIComponent(roomId)}/ws?${params.toString()}`;
}

export function summarizeLatencies(samplesMs) {
  if (!samplesMs.length) {
    return { count: 0, p50Ms: 0, p95Ms: 0, maxMs: 0, avgMs: 0 };
  }
  const sorted = [...samplesMs].sort((a, b) => a - b);
  const pick = (ratio) => sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * ratio))];
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  return {
    count: sorted.length,
    p50Ms: Number(pick(0.5).toFixed(2)),
    p95Ms: Number(pick(0.95).toFixed(2)),
    maxMs: Number(sorted[sorted.length - 1].toFixed(2)),
    avgMs: Number((sum / sorted.length).toFixed(2))
  };
}

function connectClient(wsUrl, createSocket) {
  return new Promise((resolve, reject) => {
    const ws = createSocket(wsUrl);
    const rtts = [];
    let messagesIn = 0;
    let joined = false;
    const timer = setTimeout(() => reject(new Error(`Connect timeout: ${wsUrl}`)), 8000);

    const onOpen = () => {
      clearTimeout(timer);
      joined = true;
      resolve({ ws, rtts, stats: () => ({ joined, messagesIn, rtts }) });
    };

    const onMessage = (ev) => {
      messagesIn += 1;
      try {
        const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : '{}');
        if (msg.type === 'pong' && typeof msg.data?.sentAt === 'number') {
          rtts.push(Math.max(0, performance.now() - msg.data.sentAt));
        }
      } catch {
        // Ignore binary or non-JSON frames
      }
    };

    if (typeof ws.addEventListener === 'function') {
      ws.addEventListener('open', onOpen);
      ws.addEventListener('message', onMessage);
      ws.addEventListener('error', (err) => { clearTimeout(timer); reject(err instanceof Error ? err : new Error('WebSocket error')); });
    } else {
      ws.onopen = onOpen;
      ws.onmessage = onMessage;
      ws.onerror = (err) => { clearTimeout(timer); reject(err instanceof Error ? err : new Error('WebSocket error')); };
    }
  });
}

export async function runRoomLoadBench(options, createSocket = (u) => new WebSocket(u)) {
  const startedAt = performance.now();
  const totalClients = options.rooms * options.clients;
  const pending = [];
  for (let r = 0; r < options.rooms; r += 1) {
    const roomId = `bench-room-${r + 1}`;
    for (let c = 0; c < options.clients; c += 1) {
      const playerId = `bench_r${r}_p${c}`;
      pending.push(connectClient(buildRoomWsUrl(options.url, roomId, playerId, options.gameId), createSocket));
    }
  }

  const settled = await Promise.allSettled(pending);
  const clients = [];
  let connectErrors = 0;
  for (const res of settled) {
    if (res.status === 'fulfilled') clients.push(res.value);
    else connectErrors += 1;
  }

  let sentFrames = 0;
  let sendErrors = 0;
  const pingEvery = options.pingEvery ?? Math.max(1, Math.ceil(600 / Math.max(1, options.intervalMs)));
  for (let tick = 0; tick < options.ticks; tick += 1) {
    const sendPing = tick === 0 || tick % pingEvery === 0;
    for (let i = 0; i < clients.length; i += 1) {
      const { ws } = clients[i];
      try {
        const angle = (tick + i) * 0.12;
        ws.send(JSON.stringify({
          type: 'player_state',
          senderId: 'client',
          timestamp: Date.now(),
          data: { x: Math.cos(angle) * 0.45, y: 0, z: Math.sin(angle) * 0.45, rotation: angle }
        }));
        sentFrames += 1;
        if (sendPing) {
          ws.send(JSON.stringify({
            type: 'ping',
            senderId: 'client',
            timestamp: Date.now(),
            data: { sentAt: performance.now(), tick }
          }));
          sentFrames += 1;
        }
      } catch {
        sendErrors += 1;
      }
    }
    if (options.intervalMs > 0 && clients.length > 0) {
      await new Promise((r) => setTimeout(r, options.intervalMs));
    }
  }

  await new Promise((r) => setTimeout(r, Math.min(200, Math.max(25, options.intervalMs))));

  const allRtts = [];
  let totalReceived = 0;
  for (const client of clients) {
    const { messagesIn, rtts } = client.stats();
    totalReceived += messagesIn;
    allRtts.push(...rtts);
    try { client.ws.close(); } catch { /* ignore */ }
  }

  return {
    rooms: options.rooms,
    targetClients: totalClients,
    connectedClients: clients.length,
    connectErrors,
    sendErrors,
    sentFrames,
    totalReceived,
    elapsedMs: Number((performance.now() - startedAt).toFixed(2)),
    latency: summarizeLatencies(allRtts)
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const opts = parseLoadArgs(process.argv.slice(2));
  const summary = await runRoomLoadBench(opts);
  console.log(JSON.stringify(summary, null, 2));
  if (summary.connectErrors > 0 || summary.sendErrors > 0 || summary.latency.count === 0) {
    process.exitCode = 1;
  }
}
