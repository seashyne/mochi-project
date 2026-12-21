import { describe, it, expect } from 'vitest';
import { EditorState } from '@codemirror/state';
import { CompletionContext } from '@codemirror/autocomplete';
import { StudioScriptRunner } from '../src/engine/runtime/studioScriptRunner';
import { luauCompletionSource, luauDiagnostics } from '../src/components/studio/editor/luauDiagnostics';
import { checkLuaSyntax } from '../src/components/studio/editor/luaSyntaxChecker';

async function preview(source: string) {
  const runner = new StudioScriptRunner();
  try {
    const result = await runner.run(source, []);
    const entries = runner.consoleSession.getSnapshot().entries;
    return { result, entries, messages: entries.map(entry => entry.message) };
  } finally { runner.dispose(); }
}

describe('Luau compiler, VM and editor', () => {
  it('executes native code in the script and its cached ModuleScript', async () => {
    const code = `--!strict
local mod = Instance.new("ModuleScript", game:GetService("ReplicatedStorage"))
mod.Name = "Flags"
mod.Source = [=[
export type Box<T> = { value: T }
local bufferValue = buffer.create(4)
buffer.writeu32(bufferValue, 0, 0b1010_1100)
local flags: Box<number> = { value = bit32.extract(buffer.readu32(bufferValue, 0), 2, 3) }
return table.freeze(flags)
]=]
local flags = require(mod)
assert(flags == require("Flags") and table.isfrozen(flags))
local function sum(...: number): number
  local total = 0
  for _, v in {...} do
    if v < 0 then continue end
    total += v
  end
  return total
end
print(\`{_VERSION} {sum(flags.value, -1, 1_000)}\`)`;
    expect(await checkLuaSyntax(code)).toBeNull();
    const { result, messages } = await preview(code);
    expect(result.errorMessage).toBeNull();
    expect(messages).toContain('Luau 1003');
  });

  it('resumes deferred callbacks with trailing nils and cancels queued work', async () => {
    const { result, messages } = await preview(`
      local cancelled = task.delay(0, function() error("cancelled") end)
      task.cancel(cancelled)
      task.defer(function(...) print(select("#", ...)) end, 1, nil, nil)
      print("now")
    `);
    expect(result.errorMessage).toBeNull();
    expect(messages).toEqual(['now', '3']);
  });

  it('retains source lines, isolates environments and never retries a failed script', async () => {
    const { entries, messages } = await preview('shared = 10\nprint("once")\nerror("failure")');
    expect(messages.filter(m => m === 'once')).toHaveLength(1);
    expect(entries.find(entry => entry.level === 'error')?.line).toBe(3);
    expect((await preview('assert(shared == nil) print(_VERSION)')).messages).toEqual(['Luau']);
    expect((await preview('--!lua54\nprint(_VERSION)')).messages).toEqual(['Lua 5.4']);
  });

  it('checks strict function arguments, syntax and inferred table members', async () => {
    const code = '--!strict\nlocal function fn(n: number) return n end\nlocal s = "ทดสอบ" fn(false)';
    const warnings = await luauDiagnostics(code, '{expected} != {actual}');
    expect(warnings.map(w => w.message)).toContain('number != boolean');
    expect(warnings.some(w => code.slice(w.from, w.to) === 'false')).toBe(true);
    expect(await luauDiagnostics(code.replace('strict', 'nocheck'), '')).toEqual([]);
    expect((await checkLuaSyntax('--!nocheck\nlocal n: number = )'))?.line).toBe(2);
    const doc = 'local stats = {speed = 5}\nstats.';
    const result = await luauCompletionSource(new CompletionContext(EditorState.create({ doc }), doc.length, true));
    expect(result?.options).toContainEqual(expect.objectContaining({ label: 'speed', detail: 'number' }));
  });
});
