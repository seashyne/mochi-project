// Lua node sub-APIs for M28 Tool, Seat, and VehicleSeat instances.

import type { LiveNode } from './liveNode';
import type { RuntimeApiDeps } from './luaNodeApi';
import { defineAlias, lastFunction } from './luaProxyUtils';
import { setToolWorldHidden } from './backpackRuntime';
import { toVec3 } from './types';

function makeSignal<T extends unknown[]>(set: Set<(...args: T) => void>): Record<string, unknown> {
  const connect = (...args: unknown[]) => {
    const fn = lastFunction(args) as ((...a: T) => void) | undefined;
    if (!fn) return { Disconnect: () => undefined };
    set.add(fn);
    return { Disconnect: () => { set.delete(fn); } };
  };
  return { Connect: connect, connect };
}

export function attachGameplayNodeApi(
  proxy: Record<string, unknown>,
  node: LiveNode,
  deps: RuntimeApiDeps,
  wrapNode: (n: LiveNode) => Record<string, unknown>
): void {
  if (node.type === 'tool') attachToolApi(proxy, node, deps);
  if (node.type === 'seat' || node.type === 'vehicle_seat') attachSeatApi(proxy, node, deps, wrapNode);
}

function attachToolApi(
  proxy: Record<string, unknown>,
  node: LiveNode,
  deps: RuntimeApiDeps
): void {
  const backpack = deps.backpack;
  if (backpack) {
    const signals = backpack.getSignals(node.id);
    proxy.Activated = makeSignal(signals.activated);
    proxy.Deactivated = makeSignal(signals.deactivated);
    proxy.Equipped = makeSignal(signals.equipped);
    proxy.Unequipped = makeSignal(signals.unequipped);
  }

  proxy.Activate = () => {
    if (backpack?.getEquippedTool()?.id === node.id) return backpack.activateEquipped();
    if (!backpack?.isToolEnabled(node.id)) return false;
    backpack?.getSignals(node.id).activated.forEach((cb) => cb());
    return true;
  };
  proxy.Deactivate = () => {
    if (backpack?.getEquippedTool()?.id === node.id) backpack.deactivateEquipped();
    else backpack?.getSignals(node.id).deactivated.forEach((cb) => cb());
  };

  defineAlias(
    proxy,
    ['Enabled'],
    () => (backpack ? backpack.isToolEnabled(node.id) : true),
    (val) => backpack?.setToolEnabled(node.id, Boolean(val))
  );
  defineAlias(
    proxy,
    ['ToolTip'],
    () => node.def.toolTip ?? '',
    (val) => { node.def.toolTip = String(val ?? ''); }
  );
  defineAlias(
    proxy,
    ['CanBeDropped'],
    () => node.def.canBeDropped !== false,
    (val) => { node.def.canBeDropped = Boolean(val); }
  );
  defineAlias(
    proxy,
    ['RequiresHandle'],
    () => node.def.requiresHandle !== false,
    (val) => { node.def.requiresHandle = Boolean(val); }
  );
  defineAlias(
    proxy,
    ['GripPos'],
    () => {
      const g = node.def.gripOffset ?? { x: 0, y: -0.75, z: 0.35 };
      return { x: g.x, y: g.y, z: g.z };
    },
    (val) => {
      const v = toVec3(val);
      node.def.gripOffset = { x: v.x, y: v.y, z: v.z };
      if (backpack?.getEquippedTool()?.id === node.id) backpack.equipTool(node.id);
    }
  );

  // Override Parent assignment so `tool.Parent = player.Backpack` or `player.Character` works in Lua.
  const baseDesc = Object.getOwnPropertyDescriptor(proxy, 'Parent');
  defineAlias(
    proxy,
    ['Parent', 'parent'],
    () => (baseDesc?.get ? baseDesc.get() : undefined),
    (target) => {
      const rec = target as { __mochiContainer?: string } | null | undefined;
      if (rec?.__mochiContainer === 'Backpack') {
        backpack?.moveToBackpack(node);
        return;
      }
      if (rec?.__mochiContainer === 'Character') {
        backpack?.equipTool(node.id);
        return;
      }
      if (rec?.__mochiContainer === 'Workspace') {
        if (backpack?.getEquippedTool()?.id === node.id) backpack.unequipAll();
        node.def.serviceId = 'workspace';
        setToolWorldHidden(node, false);
        backpack?.syncFromWorld();
        return;
      }
      baseDesc?.set?.(target);
    }
  );
}

function attachSeatApi(
  proxy: Record<string, unknown>,
  node: LiveNode,
  deps: RuntimeApiDeps,
  _wrapNode: (n: LiveNode) => Record<string, unknown>
): void {
  const seatRuntime = deps.seats;
  defineAlias(
    proxy,
    ['Disabled'],
    () => node.def.seatDisabled === true,
    (val) => {
      node.def.seatDisabled = Boolean(val);
      if (node.def.seatDisabled && seatRuntime?.getOccupiedSeat()?.id === node.id && deps.controller) {
        seatRuntime.unsit(deps.controller, false);
      }
    }
  );
  defineAlias(
    proxy,
    ['Occupant'],
    () => {
      if (seatRuntime?.getOccupiedSeat()?.id !== node.id) return undefined;
      return (deps.playerApi as { Character?: { Humanoid?: unknown } } | undefined)?.Character?.Humanoid;
    },
    () => undefined
  );
  proxy.Sit = () => {
    if (seatRuntime && deps.controller) return seatRuntime.sit(node, deps.controller);
    return false;
  };
  proxy.GetPropertyChangedSignal = (prop: unknown) => {
    const targetProp = String(prop ?? '');
    const set = new Set<() => void>();
    const signal = makeSignal(set);
    seatRuntime?.onSeatChanged(node.id, (changedProp) => {
      if (!targetProp || changedProp === targetProp) set.forEach((cb) => cb());
    });
    return signal;
  };

  if (node.type === 'vehicle_seat') {
    defineAlias(proxy, ['ThrottleFloat', 'Throttle'], () => seatRuntime?.getThrottleFloat(node.id) ?? 0, () => undefined);
    defineAlias(proxy, ['SteerFloat', 'Steer'], () => seatRuntime?.getSteerFloat(node.id) ?? 0, () => undefined);
    defineAlias(proxy, ['MaxSpeed'], () => node.def.maxSpeed ?? 28, (v) => { node.def.maxSpeed = Math.max(0, Number(v) || 28); });
    defineAlias(proxy, ['Torque'], () => node.def.torque ?? 18, (v) => { node.def.torque = Math.max(0, Number(v) || 18); });
    defineAlias(proxy, ['TurnSpeed'], () => node.def.turnSpeed ?? 2.4, (v) => { node.def.turnSpeed = Math.max(0.1, Number(v) || 2.4); });
  }
}
