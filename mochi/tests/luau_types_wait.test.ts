import * as THREE from 'three';
import { describe, it, expect } from 'vitest';
import { checkLuaSyntax } from '../src/components/studio/editor/luaSyntaxChecker';
import { GameRuntime } from '../src/engine/runtime/gameRuntime';
import { StudioScriptRunner } from '../src/engine/runtime/studioScriptRunner';
import { createPlayerRigidBody } from '../src/engine/runtime/playerBody';
import { createPlayerHandle } from '../src/engine/runtime/playerSession';
import { CharacterPhysicsController, PhysicsWorld } from '../src/engine/physics';
import { preprocessLuau } from '../src/engine/runtime/luauPreprocessor';

function session() {
  const physics = new PhysicsWorld();
  const body = physics.addBody(createPlayerRigidBody('p'));
  const controller = new CharacterPhysicsController(body, physics);
  const messages: string[] = [];
  const runtime = new GameRuntime({
    scene: new THREE.Scene(), physics, controller, playerBodyId: body.id,
    player: createPlayerHandle(controller, body, body.id, 'Player'),
    log: (_, message) => messages.push(message)
  });
  return { runtime, messages, results: () => messages.filter(m => m.startsWith('result:') || m.includes('Script error')) };
}

describe('Luau type syntax', () => {
  it('runs typed locals, tables, casts, generic functions and methods through Studio', async () => {
    const source = `--!strict
      export type Box<T> = {
        value: T,
        apply: ((T) -> T)?,
      }
      type Maybe = number | nil
      local health: number, extra: Maybe = 100, nil
      local function id<T>(x: T): T return x end
      local box: Box<number> = { value = id(health) }
      function box:read(v: number?): (number, boolean)
        return self.value + (v or 0), true
      end
      local answer: number, ok: boolean = box:read(extra)
      for i: number = 1, 2 do answer += i end
      local inc: (number) -> number = function(n: number): number return n + 1 end
      local p: BasePart = Instance.new("Part") :: BasePart
      p.Position = Vector3.new(inc(answer), 0, 0)
      assert(ok and p.Position.x == 104)
      assert(type(box) == "table")
      print("result:typed")`;
    expect(preprocessLuau(source).split('\n')).toHaveLength(source.split('\n').length);
    expect(await checkLuaSyntax(source)).toBeNull();
    const runner = new StudioScriptRunner();
    try {
      expect((await runner.run(source, [])).errorMessage).toBeNull();
      expect(runner.consoleSession.getSnapshot().entries.some(e => e.message === 'result:typed')).toBe(true);
    } finally { runner.dispose(); }
  });

  it('preserves comments, strings, Lua labels, custom methods and diagnostic lines', async () => {
    const source = `-- type Ghost = string
local text = [=[local a: B = obj:WaitForChild("x")]=]
goto done
::done::
local obj = {}
function obj:WaitForChild(a: string): string return a end
assert(obj:WaitForChild(text) == text)`;
    expect(preprocessLuau(source)).toContain('[=[local a: B = obj:WaitForChild("x")]=]');
    const { runtime, results } = session();
    try {
      await runtime.executeCode(source + '\nprint("result:ok")');
      expect(results()).toEqual(['result:ok']);
      const error = await checkLuaSyntax('type A = {\n n: number\n}\nlocal n: number = )');
      expect(error?.line).toBe(4);
    } finally { runtime.dispose(); }
  });

  it('loads typed ModuleScripts from ReplicatedStorage with the same transformation', async () => {
    const { runtime, results } = session();
    try {
      await runtime.executeCode(`
        local rs = game:GetService("ReplicatedStorage")
        local m = Instance.new("ModuleScript", rs)
        m.Name = "Math"
        m.Source = "export type Count = number\\nreturn function(x: Count): Count return x * 2 end"
        local double = require(game:GetService("ReplicatedStorage"):WaitForChild("Math"))
        print("result:" .. double(21))
      `);
      expect(results()).toEqual(['result:42']);
    } finally { runtime.dispose(); }
  });
});

describe('WaitForChild on the simulation clock', () => {
  it('lets Studio preview delayed objects and timeouts without a running game', async () => {
    const runner = new StudioScriptRunner();
    try {
      const result = await runner.run(`
        local f = Instance.new("Folder", workspace)
        f.Name = "Parent"
        assert(workspace:WaitForChild("Parent") == f, "folder identity")
        task.delay(0.1, function() Instance.new("Part", f).Name = "Ready" end)
        assert(f:WaitForChild("Ready", 1).ClassName == "Part", "late child")
        assert(f:WaitForChild("Missing", 0.1) == nil)
        print("result:preview")
      `, []);
      expect(result.errorMessage).toBeNull();
      expect(runner.consoleSession.getSnapshot().entries.at(-1)?.message).toBe('result:preview');
    } finally { runner.dispose(); }
  });

  it('resumes on a late child, without reevaluating the receiver or searching descendants', async () => {
    const { runtime, results } = session();
    try {
      await runtime.executeCode(`
        local root = Instance.new("Folder")
        local nested = Instance.new("Folder", root)
        Instance.new("Part", nested).Name = "Key"
        Instance.new("Part", root).Name = "key"
        local calls = 0
        local function getRoot() calls += 1 return root end
        task.delay(0.2, function()
          local key = Instance.new("Part")
          key.Name = "Key"
          key.Parent = root
        end)
        local key: BasePart? = getRoot():WaitForChild("Key", 1)
        assert(key and key:IsA("BasePart") and key.ClassName == "Part")
        print("result:" .. key.Name .. calls)
        key.Parent = nil
        assert(root:WaitForChild("Key", 0) == nil)
      `);
      runtime.update(0.1);
      expect(results()).toEqual([]);
      runtime.update(0.11);
      runtime.update(0.01);
      expect(results()).toEqual(['result:Key1']);
    } finally { runtime.dispose(); }
  });

  it('uses independent deadlines and never confuses Workspace and service children', async () => {
    const { runtime, results } = session();
    try {
      await runtime.executeCode(`
        local rs = game:GetService("ReplicatedStorage")
        Instance.new("Part", rs).Name = "Door"
        task.spawn(function()
          assert(workspace:WaitForChild("Door", 0.5) == nil)
          print("result:timeout")
        end)
        task.delay(0.2, function()
          local f = Instance.new("Folder", rs)
          f.Name = "Live"
          Instance.new("Part", f).Name = "Late"
        end)
        local item = rs:WaitForChild("Live"):WaitForChild("Late")
        print("result:" .. item.Name)
      `);
      expect(results()).toEqual([]);
      runtime.update(0.25);
      expect(results()).toEqual(['result:Late']);
      runtime.update(0.25);
      runtime.update(2);
      expect(results()).toEqual(['result:Late', 'result:timeout']);
    } finally { runtime.dispose(); }
  });

  it('resumes script.Parent on a newly synced child and cancels waits on disposal', async () => {
    const { runtime, results } = session();
    try {
      const zero = { x: 0, y: 0, z: 0 };
      const parent = { id: 'a', name: 'a', type: 'block' as const, position: zero, rotation: zero,
        scale: { x: 1, y: 1, z: 1 }, color: '#ffffff' };
      runtime.sync([parent], new Map());
      await runtime.executeCode(`
        task.spawn(function() script.Parent:WaitForChild("never", 1) print("result:stale") end)
        print("result:" .. script.Parent:WaitForChild("b").Name)
      `, 'Host', 'a');
      expect(results()).toEqual([]);
      runtime.sync([parent, { ...parent, id: 'b', name: 'b', parentId: 'a' }], new Map());
      runtime.update(0.1);
      expect(results()).toEqual(['result:b']);
    } finally { runtime.dispose(); }
    runtime.update(2);
    expect(results()).toEqual(['result:b']);
  });
});
