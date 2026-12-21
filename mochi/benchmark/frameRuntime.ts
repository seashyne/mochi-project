// Compares CPU frame stages in a fixed workload with 60 completed scripts
// and 60 scripts sleeping on the simulation clock. Render submission excludes GPU work.
import * as THREE from 'three';
import { GameRuntime } from '../src/engine/runtime/gameRuntime';
import { createPlayerRigidBody } from '../src/engine/runtime/playerBody';
import { createPlayerHandle } from '../src/engine/runtime/playerSession';
import { CharacterPhysicsController, PhysicsWorld } from '../src/engine/physics';

const FRAME_COUNT = 480;
const WARMUP_COUNT = 30;
const SCRIPT_COUNT = 120;

const samples = (times: number[]) => {
  times.sort((a, b) => a - b);
  return { medianMs: times[Math.floor(times.length / 2)], p95Ms: times[Math.floor(times.length * 0.95)] };
};

async function benchmark() {
  const scene = new THREE.Scene();
  const physics = new PhysicsWorld();
  const body = physics.addBody(createPlayerRigidBody('player'));
  const controller = new CharacterPhysicsController(body, physics);
  const runtime = new GameRuntime({
    scene, physics, controller, playerBodyId: body.id,
    player: createPlayerHandle(controller, body, body.id, 'Player')
  });
  const camera = new THREE.PerspectiveCamera(60, 640 / 360, 0.1, 100);
  camera.position.set(4, 8, 16);
  camera.lookAt(4, 0, 4);
  const canvas = document.querySelector('canvas');
  if (!canvas) throw new Error('Missing benchmark canvas');
  const renderer = new THREE.WebGLRenderer({ canvas });
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), new THREE.MeshBasicMaterial(), SCRIPT_COUNT);
  const transform = new THREE.Matrix4();
  for (let i = 0; i < SCRIPT_COUNT; i++) mesh.setMatrixAt(i, transform.makeTranslation(i % 12, 0, Math.floor(i / 12)));
  scene.add(mesh);
  try {
    for (let i = 0; i < SCRIPT_COUNT; i++) {
      const source = i < SCRIPT_COUNT / 2 ? 'task.wait(120)' : 'local initialized = true';
      await runtime.executeCode(source, 'Benchmark' + i);
    }
    const runtimeTimes: number[] = [];
    const physicsTimes: number[] = [];
    const renderTimes: number[] = [];
    for (let i = 0; i < FRAME_COUNT + WARMUP_COUNT; i++) {
      if (i % 10 === 0) await new Promise(requestAnimationFrame);
      const begin = performance.now();
      runtime.prePhysics();
      physics.step(1 / 60);
      const afterPhysics = performance.now();
      runtime.update(1 / 60);
      const afterRuntime = performance.now();
      renderer.render(scene, camera);
      const afterRender = performance.now();
      if (i >= WARMUP_COUNT) {
        physicsTimes.push(afterPhysics - begin);
        runtimeTimes.push(afterRuntime - afterPhysics);
        renderTimes.push(afterRender - afterRuntime);
      }
    }
    const result = {
      frames: FRAME_COUNT, scripts: SCRIPT_COUNT,
      runtime: samples(runtimeTimes), physics: samples(physicsTimes), renderSubmission: samples(renderTimes),
      scriptsWaiting: runtime.hasWaitingScripts, errors: runtime.consoleSession.getSnapshot().entries.filter(e => e.level === 'error').length
    };
    if (!result.scriptsWaiting || result.errors) throw new Error('Benchmark scripts did not start cleanly');
    return result;
  } finally {
    runtime.dispose();
    renderer.dispose();
    mesh.dispose();
    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
  }
}

const target = window as Window & { __mochiRuntimeBenchmark?: unknown };
const out = document.getElementById('out');
try {
  const result = await benchmark();
  target.__mochiRuntimeBenchmark = { done: true, result };
  if (out) out.textContent = JSON.stringify(result, null, 2);
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  target.__mochiRuntimeBenchmark = { done: true, error: message };
  if (out) out.textContent = message;
}
