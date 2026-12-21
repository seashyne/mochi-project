// Lua Backpack, Character tool equip, and Humanoid.Sit bindings extracted
// from luaPlayerApi so player bindings stay compact.

import type { LiveNode } from './liveNode';
import { createLuaNode, nodeFromLuaValue, type RuntimeApiDeps } from './luaNodeApi';
import { defineAlias, dynamicLuaFields } from './luaProxyUtils';

export function attachPlayerBackpackAndSeatApi(params: {
  api: Record<string, unknown>;
  character: Record<string, unknown>;
  humanoid: Record<string, unknown>;
  deps: RuntimeApiDeps;
}): void {
  const { api, character, humanoid, deps } = params;
  const wrapNode = (node: LiveNode) => createLuaNode(node, deps);
  const unwrapNode = nodeFromLuaValue;

  const listUnequipped = (): LiveNode[] => {
    const bp = deps.backpack;
    if (!bp) return [];
    const equippedId = bp.getEquippedTool()?.id;
    return bp.getOwnedTools().filter((t) => t.id !== equippedId);
  };

  const findInBackpack = (rawName: unknown): Record<string, unknown> | undefined => {
    const target = String(rawName ?? '').toLowerCase();
    const match = listUnequipped().find((n) => n.name.toLowerCase() === target);
    return match ? wrapNode(match) : undefined;
  };

  const backpackProxy: Record<string, unknown> = {
    __mochiContainer: 'Backpack',
    Name: 'Backpack',
    ClassName: 'Backpack',
    GetChildren: () => listUnequipped().map((t) => wrapNode(t)),
    FindFirstChild: (...args: unknown[]) => {
      const clean = args[0] === backpackProxy ? args.slice(1) : args;
      return findInBackpack(clean[0]);
    },
    WaitForChild: (...args: unknown[]) => {
      const clean = args[0] === backpackProxy ? args.slice(1) : args;
      return findInBackpack(clean[0]);
    }
  };
  backpackProxy.findFirstChild = backpackProxy.FindFirstChild;
  backpackProxy.getChildren = backpackProxy.GetChildren;

  defineAlias(api, ['Backpack', 'backpack'], () => backpackProxy, () => undefined);
  character.__mochiContainer = 'Character';

  character.FindFirstChildOfClass = (...args: unknown[]) => {
    const clean = args[0] === character ? args.slice(1) : args;
    const className = String(clean[0] ?? '');
    if (className === 'Humanoid') return humanoid;
    if (className === 'Tool') {
      const equipped = deps.backpack?.getEquippedTool();
      return equipped ? wrapNode(equipped) : undefined;
    }
    return undefined;
  };

  const origCharFind = character.FindFirstChild as ((...args: unknown[]) => unknown) | undefined;
  character.FindFirstChild = (...args: unknown[]) => {
    const baseMatch = origCharFind?.(...args);
    if (baseMatch !== undefined) return baseMatch;
    const clean = args[0] === character ? args.slice(1) : args;
    const name = String(clean[0] ?? '');
    const equipped = deps.backpack?.getEquippedTool();
    if (equipped && equipped.name.toLowerCase() === name.toLowerCase()) return wrapNode(equipped);
    return undefined;
  };

  const equipToolFn = (...args: unknown[]) => {
    const target = args.find((arg) => arg !== humanoid && arg !== api && arg !== undefined);
    const node = unwrapNode(target);
    if (node) return deps.backpack?.equipTool(node.id) ?? false;
    return false;
  };
  humanoid.EquipTool = equipToolFn;
  api.EquipTool = equipToolFn;

  humanoid.UnequipTools = () => {
    deps.backpack?.unequipAll();
  };

  defineAlias(
    humanoid,
    ['Sit', 'sit'],
    () => Boolean(deps.seats?.getOccupiedSeatId()),
    (value) => {
      if (!value && deps.controller) deps.seats?.unsit(deps.controller, false);
    }
  );

  const origWaitForChild = api.WaitForChild as ((...args: unknown[]) => unknown) | undefined;
  const leaderstatsProxy = new Proxy<Record<string, unknown>>(
    { Name: 'leaderstats', ClassName: 'Folder' },
    {
      get(target, prop) {
        if (typeof prop !== 'string') return target[prop as unknown as string];
        if (prop in target) return target[prop];
        if (prop === 'FindFirstChild' || prop === 'WaitForChild') {
          return (key: unknown) => {
            const statName = String(key ?? '');
            return {
              Name: statName,
              ClassName: 'IntValue',
              get Value() { return deps.state.getScore(statName); },
              set Value(v: number) { deps.state.setScore(statName, Number(v) || 0); }
            };
          };
        }
        return {
          Name: prop,
          ClassName: 'IntValue',
          get Value() { return deps.state.getScore(prop); },
          set Value(v: number) { deps.state.setScore(prop, Number(v) || 0); }
        };
      },
      set(_target, prop, value) {
        if (typeof prop === 'string' && prop !== 'Name' && prop !== 'Parent') {
          const numeric = typeof value === 'object' && value !== null && 'Value' in value
            ? Number((value as { Value: unknown }).Value)
            : Number(value);
          if (Number.isFinite(numeric)) deps.state.setScore(prop, numeric);
        }
        return true;
      }
    }
  );
  dynamicLuaFields.add(leaderstatsProxy);
  defineAlias(api, ['leaderstats', 'Leaderstats'], () => leaderstatsProxy, () => undefined);

  api.WaitForChild = (...args: unknown[]) => {
    const name = String([...args].reverse().find((value) => typeof value === 'string') ?? '');
    if (name === 'Backpack') return backpackProxy;
    if (name === 'leaderstats') return leaderstatsProxy;
    return origWaitForChild?.(...args);
  };
  api.FindFirstChild = api.WaitForChild;
}
