// M25 verification: line-preserving Luau preprocessor (backticks, if-expr,
// compound assigns, generalized iteration, continue), Studio syntax checker,
// onNodeError lineOffset mapping, Luau stdlib, RaycastParams + FilterType,
// ModuleScript + require() per-VM cache + circular guard, and game:GetService.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as THREE from 'three';
import { checkLuaSyntax } from '../src/components/studio/editor/luaSyntaxChecker';
import { PhysicsWorld } from '../src/engine/physics';
import { AudioBus } from '../src/engine/runtime/audioBus';
import { mapNodeErrorLine } from '../src/engine/runtime/gameRuntimeHelpers';
import { GameState } from '../src/engine/runtime/gameState';
import { createPlayerApi, type RuntimeApiDeps } from '../src/engine/runtime/luaNodeApi';
import { preprocessLuau } from '../src/engine/runtime/luauPreprocessor';
import { RuntimeWorld } from '../src/engine/runtime/objectRegistry';
import { ScriptContext } from '../src/engine/runtime/scriptContext';
import type { RuntimePlayerHandle, RuntimeVec3 } from '../src/engine/runtime/types';
import { OBJECT_TYPE_DEFAULTS, type StudioObject } from '../src/engine/studio/types';

class StubPlayer implements RuntimePlayerHandle {
  readonly id = 'p1';
  readonly name = 'Tester';
  position: RuntimeVec3 = { x: 0, y: 1, z: 0 };
  getPosition(): RuntimeVec3 { return this.position; }
  setPosition(x: number, y: number, z: number): void { this.position = { x, y, z }; }
  setVelocity(): void {}
  applyImpulse(): void {}
  respawn(): void {}
  damage(): void {}
  heal(): void {}
  getHealth(): number { return 100; }
  setHealth(): void {}
  getMaxHealth(): number { return 100; }
}

function makeObj(id: string, type: StudioObject['type'], extra: Partial<StudioObject> = {}): StudioObject {
  const d = OBJECT_TYPE_DEFAULTS[type];
  return {
    id, name: id, type,
    position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 },
    scale: { ...d.defaultScale }, color: d.defaultColor, anchored: true, canCollide: true,
    ...extra
  };
}

describe('M25: Luau Syntax, Stdlib, Raycast & Modules', () => {
  let world: RuntimeWorld;
  let state: GameState;
  let audio: AudioBus;
  let deps: RuntimeApiDeps;
  let logs: Array<{ level: string; message: string; line?: number }>;
  let contexts: ScriptContext[];

  async function runLua(code: string) {
    const node = world.spawn(makeObj(`host_${contexts.length}`, 'block', { position: { x: 0, y: 20, z: 0 } }));
    const ctx = new ScriptContext({ node, code, deps });
    contexts.push(ctx);
    await ctx.start();
    return { node, errors: logs.filter((e) => e.level === 'error') };
  }

  beforeEach(() => {
    world = new RuntimeWorld(new THREE.Scene(), new PhysicsWorld());
    state = new GameState();
    audio = new AudioBus();
    logs = [];
    contexts = [];
    deps = {
      world, player: new StubPlayer(), audio, state,
      log: (level, message, _source, meta) => logs.push({ level, message, line: meta?.line }),
      setSpawnPoint: () => {},
      getSpawnPoint: () => ({ x: 0, y: 1, z: 0 }),
      getTime: () => 0
    };
    deps.playerApi = createPlayerApi(deps);
  });

  afterEach(() => {
    for (const ctx of contexts) ctx.dispose();
    world.clear();
    audio.dispose();
    state.dispose();
  });

  it('executes backticks, if-expressions, compound assignments, generalized iteration, and continue with 1:1 line mapping', async () => {
    const code = [
      'local score = 10',
      'score += 5',
      'score *= 2',
      'local bag = { hp = 100 }',
      'bag.hp -= 25',
      'local msg = "Hi"',
      'msg ..= ` {score}/{bag.hp}`',
      'local flag = if score == 30 then false else true',
      'local tier = if score > 50 then "S" elseif score >= 30 then "A" else "B"',
      'local sum = 0',
      'for i = 1, 6 do',
      '  if i % 2 == 0 then continue end',
      '  local step = i * 10',
      '  sum += step',
      'end',
      'local total = 0',
      'local nums = { 3, 4, 5 }',
      'for _, v in nums do',
      '  if v == 4 then continue end',
      '  total += v',
      'end',
      'print(`{msg}|{tostring(flag)}|{tier}|{sum}|{total}`)'
    ].join('\n');

    expect(preprocessLuau(code).split('\n').length).toBe(code.split('\n').length);
    expect(await checkLuaSyntax(code)).toBeNull();

    const { errors } = await runLua(code);
    expect(errors).toEqual([]);
    expect(logs.some((e) => e.message === 'Hi 30/75|false|A|90|8')).toBe(true);
  });

  it('reports exact 1:1 source line numbers in syntax checker and onNodeError callbacks', async () => {
    const broken = 'local x = 1\nx += 2\nlocal y = (`ok`)\nlocal bad = = 4\n';
    const syntaxErr = await checkLuaSyntax(broken);
    expect(syntaxErr).not.toBeNull();
    expect(syntaxErr!.line).toBe(4);

    let mappedLine: number | undefined;
    const errWorld = new RuntimeWorld(new THREE.Scene(), new PhysicsWorld(), (node, err) => {
      mappedLine = mapNodeErrorLine(node, err instanceof Error ? err.message : String(err));
    });
    const host = errWorld.spawn(makeObj('err_host', 'block'));
    const errDeps = { ...deps, world: errWorld };
    const ctx = new ScriptContext({
      node: host,
      deps: errDeps,
      code: [
        'local a = 1',
        'script.onUpdate:Connect(function()',
        '  local x = nil',
        '  return x.missing()',
        'end)'
      ].join('\n')
    });
    await ctx.start();
    host.dispatchUpdate(0.016);
    expect(mappedLine).toBe(4);
    ctx.dispose();
    errWorld.clear();
  });

  it('provides Luau stdlib: typeof, table.find/clone/clear/freeze, math.clamp/round/sign, string.split', async () => {
    const { errors } = await runLua(`
      local v3 = Vector3.new(1, 2, 3)
      local cf = CFrame.new(1, 2, 3)
      local rp = RaycastParams.new()
      local c3 = Color3.fromRGB(10, 20, 30)
      print("T:" .. typeof(v3) .. "," .. typeof(cf) .. "," .. typeof(rp) .. "," .. typeof(c3) .. "," .. typeof(script.Parent))

      local arr = { "a", "b", "c" }
      local idx = table.find(arr, "b")
      local copy = table.clone(arr)
      table.clear(arr)
      local frozen = table.freeze({ k = 7 })
      local ok = pcall(function() frozen.k = 9 end)
      print("TBL:" .. tostring(idx) .. "," .. tostring(#arr) .. "," .. tostring(#copy) .. "," .. tostring(table.isfrozen(frozen)) .. "," .. tostring(ok) .. "," .. tostring(frozen.k))

      print("MATH:" .. math.clamp(15, 0, 10) .. "," .. math.round(2.5) .. "," .. math.round(-2.5) .. "," .. math.sign(-4) .. "," .. math.sign(0) .. "," .. math.sign(9))
      local parts = string.split("a.b.c", ".")
      print("STR:" .. #parts .. ":" .. table.concat(parts, "-"))
    `);
    expect(errors).toEqual([]);
    const msgs = logs.map((l) => l.message);
    expect(msgs).toContain('T:Vector3,CFrame,RaycastParams,Color3,Instance');
    expect(msgs).toContain('TBL:2,0,3,true,false,7');
    expect(msgs).toContain('MATH:10,3,-3,-1,0,1');
    expect(msgs).toContain('STR:3:a-b-c');
  });

  it('supports RaycastParams Exclude/Include with Model descendants and respects CanQuery', async () => {
    const shieldModel = world.spawn(makeObj('ShieldModel', 'model'));
    world.spawn(makeObj('ShieldPanel', 'block', { parentId: shieldModel.id, position: { x: 0, y: 4, z: 0 }, scale: { x: 4, y: 1, z: 4 } }));
    world.spawn(makeObj('GhostWall', 'block', { position: { x: 0, y: 2, z: 0 }, scale: { x: 4, y: 1, z: 4 }, canQuery: false }));
    world.spawn(makeObj('TargetFloor', 'block', { position: { x: 0, y: 0, z: 0 }, scale: { x: 6, y: 1, z: 6 } }));
    world.relinkParents();

    const { errors } = await runLua(`
      local shield = world.findPart("ShieldModel")
      local floor = world.findPart("TargetFloor")

      local ex = RaycastParams.new()
      ex.FilterType = Enum.RaycastFilterType.Exclude
      ex.FilterDescendantsInstances = { shield }
      local hitEx = world:Raycast(Vector3.new(0, 8, 0), Vector3.new(0, -12, 0), ex)

      local inc = RaycastParams.new()
      inc.FilterType = Enum.RaycastFilterType.Include
      inc.FilterDescendantsInstances = { floor }
      local hitInc = world:Raycast(Vector3.new(0, 8, 0), Vector3.new(0, -12, 0), inc)

      print("EX:" .. (hitEx and hitEx.Instance.Name or "nil"))
      print("INC:" .. (hitInc and hitInc.Instance.Name or "nil"))
    `);
    expect(errors).toEqual([]);
    const msgs = logs.map((l) => l.message);
    expect(msgs).toContain('EX:TargetFloor');
    expect(msgs).toContain('INC:TargetFloor');
  });

  it('resolves game:GetService, ModuleScript require() per-VM cache, and circular require guard', async () => {
    world.spawn(makeObj('mod_math', 'module_script', {
      name: 'MathUtils',
      serviceId: 'replicatedstorage',
      luaScript: `
        local loads = 0
        loads += 1
        return {
          loads = loads,
          label = function(n) return \`val={if n > 0 then n * 2 else 0}\` end
        }
      `
    }));
    world.spawn(makeObj('mod_a', 'module_script', {
      name: 'CycleA',
      serviceId: 'replicatedstorage',
      luaScript: 'local RS = game:GetService("ReplicatedStorage"); return require(RS:WaitForChild("CycleB"))'
    }));
    world.spawn(makeObj('mod_b', 'module_script', {
      name: 'CycleB',
      serviceId: 'replicatedstorage',
      luaScript: 'local RS = game:GetService("ReplicatedStorage"); return require(RS:WaitForChild("CycleA"))'
    }));

    const { errors } = await runLua(`
      local RS = game:GetService("ReplicatedStorage")
      local m1 = require(RS:WaitForChild("MathUtils"))
      local m2 = require(RS:FindFirstChild("MathUtils"))
      print("SAME:" .. tostring(m1 == m2) .. ":" .. m1.label(7) .. ":" .. m1.label(-2))
      print("SVCS:" .. tostring(game:GetService("Workspace") == world) .. "," .. tostring(game:GetService("Lighting") == Lighting) .. "," .. tostring(game:GetService("RunService") == RunService))
      local ok, err = pcall(function() return require(RS:WaitForChild("CycleA")) end)
      print("CYCLE:" .. tostring(ok) .. ":" .. (string.find(tostring(err), "Circular", 1, true) and "YES" or "NO"))
    `);
    expect(errors).toEqual([]);
    const msgs = logs.map((l) => l.message);
    expect(msgs).toContain('SAME:true:val=14:val=0');
    expect(msgs).toContain('SVCS:true,true,true');
    expect(msgs).toContain('CYCLE:false:YES');
  });
});
