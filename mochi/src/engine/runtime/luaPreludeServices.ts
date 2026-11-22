// The service layer of the script prelude.
//
// Split out of `luaPrelude.ts` when that file reached its line ceiling. It is a Lua
// string, not code. The tween half lives in `luaPreludeTween.ts`.

import { TWEEN_PRELUDE } from './luaPreludeTween';
import { EnvironmentState } from '../environment/environmentTypes';

export function getServicesPrelude(_state?: EnvironmentState): string {
  return `-- Services.
RunService = RunService or {}
RunService.IsClient = true
RunService.IsServer = false
RunService.IsStudio = false
if script ~= nil and script.onUpdate ~= nil then
  RunService.Heartbeat = script.onUpdate
  RunService.RenderStepped = script.onUpdate
end

Lighting = Lighting or {}

CollectionService = CollectionService or {}

${TWEEN_PRELUDE}
`;
}
