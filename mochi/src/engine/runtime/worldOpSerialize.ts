// Peers only need the transform and identity of a runtime-spawned node, never its
// script: re-sending the body would make every client re-run it.

import type { StudioObject } from '../studio/types';

export function serializeNode(def: StudioObject): StudioObject {
  // Peers only need the transform and identity of a runtime-spawned node, never its
  // script: re-sending the body would make every client re-run it. Everything else
  // still has to travel — visibility, surface and query/collision flags included —
  // otherwise the spawned node looks and behaves differently on a peer than on the
  // host that created it.
  const { luaScript: _luaScript, ...rest } = def;
  return {
    ...rest,
    position: { ...def.position },
    rotation: { ...def.rotation },
    scale: { ...def.scale }
  };
}
