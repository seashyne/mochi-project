// Studio Debris service: the generated Lua prelude must be valid and the
// service must be reachable through the standard game:GetService lookup.

import { describe, expect, it } from 'vitest';
import { composeScript } from '../src/engine/runtime/luaPrelude';
import { getServicesPrelude } from '../src/engine/runtime/luaPreludeServices';
import { STDLIB_PRELUDE } from '../src/engine/runtime/luaStdlibPrelude';
import { checkLuaSyntax } from '../src/components/studio/editor/luaSyntaxChecker';

describe('Studio Debris service', () => {
  it('ships a Debris prelude whose generated Lua compiles', async () => {
    const prelude = getServicesPrelude();
    expect(prelude).toContain('Debris = Debris or {}');
    expect(prelude).toContain('function Debris:AddItem(item, lifetime)');
    expect(prelude).toContain('task.delay(delay');
    expect(STDLIB_PRELUDE).toContain('Debris = Debris');
    const { chunk } = composeScript('game:GetService("Debris"):AddItem(nil, 1)');
    expect(chunk).toContain('function Debris:AddItem(item, lifetime)');
    expect(await checkLuaSyntax(chunk)).toBeNull();
  });
});
