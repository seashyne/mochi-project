import { describe, expect, it } from 'vitest';
import { luauTypeWarnings } from '../src/components/studio/editor/luauTypeWarnings';
import { checkLuaSyntax } from '../src/components/studio/editor/luaSyntaxChecker';
import { bundledCatalog, LANGUAGE_CODES } from '../src/i18n/registry';
import { StudioScriptRunner } from '../src/engine/runtime/studioScriptRunner';

const warnings = (code: string) => luauTypeWarnings(code, '{expected} != {actual}');
const marked = (code: string) => warnings(code).map(d => [code.slice(d.from, d.to), d.message]);

describe('Studio Luau type warnings', () => {
  it('highlights original values across typed locals, aliases, multiple bindings and assignments', () => {
    const code = `--!strict
      type Health = number
      local hp: Health, label: string = "เต็ม", false
      local position: Vector3 = CFrame.new(0, 0, 0)
      hp = true
      label = -12
      local flag: boolean = {}
    `;
    expect(marked(code)).toEqual([
      ['"เต็ม"', 'Health != string'], ['false', 'string != boolean'],
      ['CFrame.new(0, 0, 0)', 'Vector3 != CFrame'], ['true', 'Health != boolean'],
      ['-12', 'string != number'], ['{}', 'boolean != table']
    ]);
  });

  it('checks annotated returns and parameters in their own scope', () => {
    expect(marked(`
      local n: string = "initial"
      local function inc(n: number): number
        n = false
        local inner = function(): boolean return "no" end
        return "bad"
      end
      n = "outer"
      do local n = 1 n = false end
      n = 5
    `)).toEqual([['false', 'number != boolean'], ['"no"', 'boolean != string'],
      ['"bad"', 'number != string'], ['5', 'string != number']]);
  });

  it('leaves dynamic expressions, shadowing, comments and valid unions alone', () => {
    const code = `-- local x: number = "text"
      local ok: number? = nil
      local name: string | boolean = false
      local pos: Vector3 = Vector3.new(1,2,3)
      local x: number = getValue()
      local t = { x = "field" }
      t.x = true
      local s: string = "local y: number = false"
      local text: string = \`local y: number = false {x}\`
      for x = 1, 5 do x = true end
      do local Vector3 = factory local f: number = Vector3.new() end
      local y: number = if flag then 1 else 2
      local z: any = false
      local function id<T>(v: T): T return v end
    `;
    expect(warnings(code)).toEqual([]);
    expect(warnings('--!nocheck\nlocal x: number = false')).toEqual([]);
  });

  it('localizes warning text without changing compilation or execution', async () => {
    const code = 'local hp: number = "full"\nassert(hp == "full")';
    expect(await checkLuaSyntax(code)).toBeNull();
    const messages = LANGUAGE_CODES.map(lang => {
      const [d] = luauTypeWarnings(code, bundledCatalog(lang).studio.typeMismatch);
      expect(d.severity).toBe('warning');
      expect(d.message).toContain('number');
      expect(d.message).toContain('string');
      return d.message;
    });
    expect(new Set(messages).size).toBe(5);
    const runner = new StudioScriptRunner();
    try { expect((await runner.run(code, [])).hasError).toBe(false); }
    finally { runner.dispose(); }
  });
});
