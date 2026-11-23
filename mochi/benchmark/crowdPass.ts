// Gate G2 client density benchmark pass: spawns 30 animated 7-slot avatars inside the
// room scene and measures real requestAnimationFrame frame rate alongside draw calls.

import * as THREE from 'three';
import { buildHumanoidAvatar, type HumanoidAvatarInstance } from '@/engine/avatar/avatarBuilder';
import { updateDistanceCulling } from '@/engine/scene/distanceCulling';
import { updateOcclusionCulling } from '@/engine/scene/occlusionCulling';

export const CROWD_PLAYER_COUNT = 30;
const CROWD_WARMUP_FRAMES = 15;
const CROWD_MEASURE_FRAMES = 90;

export interface CrowdBenchmarkResult {
  players: number;
  drawCalls: number;
  triangles: number;
  fps: number;
  medianFrameMs: number;
  p95FrameMs: number;
  medianSubmitMs: number;
  p95SubmitMs: number;
}

const HAT_CYCLE = ['cap', 'crown', 'beanie', 'halo'] as const;
const BACK_CYCLE = ['wings', 'pack', 'katana'] as const;
const FACE_CYCLE = ['visor', 'shades', 'smile'] as const;
const PANTS_CYCLE = ['cargo', 'stripe', 'shorts'] as const;

function nextAnimationFrame(): Promise<number> {
  return new Promise((resolve) => requestAnimationFrame(resolve));
}

function percentile(sorted: number[], ratio: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * ratio));
  return sorted[idx];
}

export async function runCrowdBenchmark(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera
): Promise<CrowdBenchmarkResult> {
  const avatars: HumanoidAvatarInstance[] = [];

  for (let i = 0; i < CROWD_PLAYER_COUNT; i += 1) {
    const col = i % 6;
    const row = Math.floor(i / 6);
    const avatar = buildHumanoidAvatar(
      { torsoColor: i % 2 === 0 ? '#0284c7' : '#e11d48' },
      {
        hat: { style: HAT_CYCLE[i % HAT_CYCLE.length], color: '#38bdf8' },
        hair: { style: 'spikes', color: '#1e293b' },
        face: { style: FACE_CYCLE[i % FACE_CYCLE.length], color: '#f8fafc' },
        back: { style: BACK_CYCLE[i % BACK_CYCLE.length], color: '#f59e0b' },
        pants: { style: PANTS_CYCLE[i % PANTS_CYCLE.length], color: '#334155' }
      }
    );
    avatar.root.position.set(4 + col * 3.2, 1.35, 4 + row * 3.2);
    scene.add(avatar.root);
    avatars.push(avatar);
  }

  camera.position.set(12, 5.5, 22);
  camera.lookAt(12, 1.4, 10);
  camera.updateMatrixWorld();

  for (let i = 0; i < CROWD_WARMUP_FRAMES; i += 1) {
    await nextAnimationFrame();
    for (let a = 0; a < avatars.length; a += 1) {
      avatars[a].stepWalkCycle(4, 1 / 60);
    }
    updateDistanceCulling(camera);
    updateOcclusionCulling(camera);
    renderer.render(scene, camera);
  }

  const frameDeltas: number[] = [];
  const submitSamples: number[] = [];
  let drawCalls = 0;
  let triangles = 0;
  let prevTs = await nextAnimationFrame();

  for (let i = 0; i < CROWD_MEASURE_FRAMES; i += 1) {
    const ts = await nextAnimationFrame();
    const dtMs = Math.max(0.1, ts - prevTs);
    frameDeltas.push(dtMs);
    prevTs = ts;

    const dtSec = Math.min(0.05, dtMs / 1000);
    const started = performance.now();
    for (let a = 0; a < avatars.length; a += 1) {
      avatars[a].stepWalkCycle(4, dtSec);
    }
    updateDistanceCulling(camera);
    updateOcclusionCulling(camera);
    renderer.render(scene, camera);
    submitSamples.push(performance.now() - started);
    drawCalls += renderer.info.render.calls;
    triangles += renderer.info.render.triangles;
  }

  for (const avatar of avatars) {
    scene.remove(avatar.root);
    avatar.dispose();
  }

  const sortedFrame = [...frameDeltas].sort((a, b) => a - b);
  const sortedSubmit = [...submitSamples].sort((a, b) => a - b);
  const totalSec = frameDeltas.reduce((acc, v) => acc + v, 0) / 1000;

  return {
    players: CROWD_PLAYER_COUNT,
    drawCalls: drawCalls / CROWD_MEASURE_FRAMES,
    triangles: triangles / CROWD_MEASURE_FRAMES,
    fps: totalSec > 0 ? CROWD_MEASURE_FRAMES / totalSec : 0,
    medianFrameMs: percentile(sortedFrame, 0.5),
    p95FrameMs: percentile(sortedFrame, 0.95),
    medianSubmitMs: percentile(sortedSubmit, 0.5),
    p95SubmitMs: percentile(sortedSubmit, 0.95)
  };
}
