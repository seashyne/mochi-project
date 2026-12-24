import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InputController } from '../src/engine/inputController';
import { RuntimeEngine } from '../src/engine/runtimeEngine';
import { FollowCamera } from '../src/engine/camera/followCamera';
import { CharacterPhysicsController, RigidBody } from '../src/engine/physics';
import { createPlayerRigidBody, PLAYER_RADIUS } from '../src/engine/runtime/playerBody';
import { buildHumanoidAvatar } from '../src/engine/avatar/avatarBuilder';
import { bindPlayerFrameLoop } from '../src/components/player/playerFrameLoop';

function frameHarness() {
  const target = new EventTarget();
  vi.stubGlobal('window', target);
  vi.stubGlobal('HTMLElement', class extends EventTarget {});
  vi.spyOn(performance, 'now').mockReturnValue(0);
  let next: FrameRequestCallback | undefined;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { next = callback; return 1; });
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  const input = new InputController();
  input.attach(target as unknown as Window);
  const engine = new RuntimeEngine();
  const world = engine.getPhysicsWorld();
  world.addBody(new RigidBody({
    id: 'floor', type: 'static', position: { x: 0, y: -0.5, z: 0 },
    shape: { type: 'box', halfExtents: { x: 100, y: 0.5, z: 100 } }
  }));
  const playerBody = world.addBody(createPlayerRigidBody('player', { x: 0, y: PLAYER_RADIUS, z: 0 }));
  const controller = new CharacterPhysicsController(playerBody, world);
  const followCamera = new FollowCamera();
  const avatar = buildHumanoidAvatar();
  const loop = bindPlayerFrameLoop(engine, input, {
    playerBody, controller, followCamera, avatar, localPos: new THREE.Vector3(),
    multiplayer: { updateLocalPlayer: () => {} } as never, runtime: null,
    getWorld: () => null, getCapabilities: () => undefined, getCameraMode: () => 'free',
    getVoiceClient: () => null
  });
  engine.start(loop.readInput);
  return {
    body: playerBody, controller, followCamera, input, avatar,
    frame: (time: number) => next?.(time),
    emit(type: string, fields: object) {
      target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), fields));
    },
    dispose() {
      loop.dispose();
      engine.destroy();
      input.detach();
      avatar.dispose();
    }
  };
}

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('Player input and fixed simulation', () => {
  it('integrates movement on the first physics tick', () => {
    const session = frameHarness();
    try {
      session.emit('keydown', { code: 'KeyW', repeat: false });
      session.frame(17);
      expect(session.body.position.z).toBeGreaterThan(0);
    } finally { session.dispose(); }
  });

  it('matches movement over the same time at 30, 60, and 120 FPS', () => {
    const distances = [30, 60, 120].map(fps => {
      const session = frameHarness();
      try {
        session.input.setVirtualJoystick(0, 0.75);
        for (let i = 1; i <= fps * 2; i++) session.frame(i * 1000 / fps);
        session.frame(2001);
        return session.body.position.z;
      } finally { session.dispose(); }
    });
    expect(distances[0]).toBeGreaterThan(8);
    expect(distances[1]).toBeCloseTo(distances[0], 5);
    expect(distances[2]).toBeCloseTo(distances[0], 5);
  });

  it('walks proportionally to virtual stick deflection', () => {
    const speeds = [0.25, 1].map(deflection => {
      const session = frameHarness();
      try {
        session.input.setVirtualJoystick(0, deflection);
        for (let i = 1; i <= 60; i++) session.frame(i * 1000 / 60);
        return session.body.velocity.z;
      } finally { session.dispose(); }
    });
    expect(speeds[1]).toBeGreaterThan(7);
    expect(speeds[0] / speeds[1]).toBeCloseTo(0.25, 1);
  });

  it('retains a short keyboard press through a frame that renders without stepping', () => {
    const session = frameHarness();
    try {
      session.emit('keydown', { code: 'Space', repeat: false });
      session.emit('keyup', { code: 'Space' });
      session.frame(8);
      expect(session.body.velocity.y).toBe(0);
      session.frame(17);
      expect(session.body.velocity.y).toBeGreaterThan(9);
      expect(session.input.poll().actions.jump).toBe(false);
    } finally { session.dispose(); }
  });

  it('keeps a mobile tap through release before the simulation step', () => {
    const session = frameHarness();
    try {
      session.input.setVirtualAction('jump', true);
      session.input.queueTouchJump();
      session.input.setVirtualAction('jump', false);
      session.frame(8);
      expect(session.body.velocity.y).toBe(0);
      session.frame(17);
      expect(session.body.velocity.y).toBeGreaterThan(9);
    } finally { session.dispose(); }
  });

  it('keeps the jump pose through the apex and resumes walking after contact', () => {
    const session = frameHarness();
    try {
      session.input.setVirtualJoystick(0, 1);
      session.input.queueTouchJump();
      let reachedApex = false;
      for (let frame = 1; frame <= 240; frame++) {
        session.frame(frame * 1000 / 60);
        if (!session.controller.getGrounded() && Math.abs(session.body.velocity.y) < 0.6) {
          reachedApex = true;
          expect(session.avatar.state).toBe('jump');
        }
        if (reachedApex && session.controller.getGrounded()) break;
      }
      expect(reachedApex).toBe(true);
      expect(session.controller.getGrounded()).toBe(true);
      expect(session.avatar.state).toBe('walk');
    } finally { session.dispose(); }
  });

  it('keeps gameplay camera input from changing a Lua-controlled camera orbit', () => {
    const camera = new FollowCamera();
    camera.enabled = false;
    camera.orbit(240, 80);
    camera.zoom(-4);
    camera.steerOrbit(1, 0.1);
    expect(camera.getYaw()).toBe(0);
    expect(camera.getRadius()).toBe(7.5);
    camera.enabled = true;
    camera.zoom(-4);
    camera.steerOrbit(1, 0.1);
    expect(camera.getYaw()).toBeCloseTo(-0.115);
    expect(camera.getRadius()).toBe(3.5);
  });

  it('keeps the final delta of a quick right drag and consumes it once', () => {
    const session = frameHarness();
    try {
      const pointer = { pointerId: 1, pointerType: 'mouse', button: 2, clientY: 0 };
      session.emit('pointerdown', { ...pointer, clientX: 1 });
      session.emit('pointermove', { ...pointer, clientX: 51, movementX: 50, movementY: 0 });
      session.emit('pointerup', { ...pointer, clientX: 51 });
      session.frame(8);
      expect(session.followCamera.getYaw()).toBeCloseTo(-50 * session.followCamera.sensitivity);
      session.frame(34);
      expect(session.followCamera.getYaw()).toBeCloseTo(-50 * session.followCamera.sensitivity);
    } finally { session.dispose(); }
  });
});
