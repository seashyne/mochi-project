// M25 server Luau verification: backtick interpolation, if-expressions,
// compound assignments, continue, generalized iteration, and Luau stdlib in mochi-cloud.

import { describe, it, expect } from 'vitest';
import { createLuaSandbox } from '../src/services/lua/luaSandbox';

function makeSandbox() {
  const output: string[] = [];
  const state = new Map<string, unknown>();
  const sandbox = createLuaSandbox({
    print: (msg) => output.push(msg),
    fireClient: () => {},
    broadcast: () => {},
    setState: (k, v) => { state.set(k, v); },
    getState: (k) => state.get(k) ?? null,
    playerCount: () => 2
  });
  return { sandbox, output };
}

describe('M25 Server Luau (mochi-cloud)', () => {
  it('runs the same typed helpers as Studio and preserves parser diagnostics', () => {
    const { sandbox, output } = makeSandbox();
    const res = sandbox.run(`
      export type Box<T> = { value: T }
      local function add<T>(a: number, b: number): number return a + b end
      local box: Box<number> = { value = 100 }
      local health: number = box.value :: number
      health += add(1, 2)
      print(health)
    `);
    expect(res.ok, res.error).toBe(true);
    expect(output).toEqual(['103']);
    const bad = sandbox.run('type X = {\n n: number\n}\nlocal bad: number = )');
    expect(bad.error).toContain('line 4');
  });

  it('supports backtick interpolation, if-expressions, compound assignments, and continue', () => {
    const { sandbox, output } = makeSandbox();
    const res = sandbox.run(`
      local score = 10
      score += 5
      score *= 2
      local label = if score >= 30 then "win" else "lose"
      local oddSum = 0
      for i = 1, 5 do
        if i == 2 or i == 4 then continue end
        oddSum += i
      end
      local msg = "R:"
      msg ..= \`{label}-{score}-{oddSum}\`
      print(msg)
    `);
    expect(res.ok, res.error).toBe(true);
    expect(output).toEqual(['R:win-30-9']);
  });

  it('provides Luau stdlib: typeof, math.clamp/round/sign, string.split, table.find/clone/clear/freeze', () => {
    const { sandbox, output } = makeSandbox();
    const res = sandbox.run(`
      local arr = { "x", "y", "z" }
      local idx = table.find(arr, "y")
      local copy = table.clone(arr)
      table.clear(arr)
      local frozen = table.freeze({ a = 1 })
      local ok = pcall(function() frozen.a = 2 end)
      local parts = string.split("one.two.three", ".")
      print(typeof({ x = 1, y = 2, z = 3 }))
      print(tostring(idx) .. "," .. tostring(#arr) .. "," .. tostring(#copy) .. "," .. tostring(table.isfrozen(frozen)) .. "," .. tostring(ok))
      print(tostring(math.clamp(99, 0, 10)) .. "," .. tostring(math.round(2.5)) .. "," .. tostring(math.sign(-7)))
      print(table.concat(parts, "/"))
    `);
    expect(res.ok, res.error).toBe(true);
    expect(output).toEqual([
      'Vector3',
      '2,0,3,true,false',
      '10,3,-1',
      'one/two/three'
    ]);
  });
});
