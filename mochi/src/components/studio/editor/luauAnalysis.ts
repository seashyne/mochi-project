import { Analysis } from '@luau-rs/luau/analysis';

// Expose the injected names without claiming precise static types for dynamic
// scene children. Script-local functions and records still get full inference.
const globals = `game Workspace workspace world script players player ui asset agent network animation
  Instance Vector2 Vector3 Color3 UDim UDim2 CFrame Enum RaycastParams NumberSequence
  NumberSequenceKeypoint ColorSequence ColorSequenceKeypoint TweenInfo TweenService
  Lighting RunService Debris CollectionService UserInputService BillingService MarketplaceService
  DataStoreService MessagingService TeleportService task wait tick warn toVector React`;
const types = `Instance Model Folder Part BasePart Player Humanoid Script LocalScript ModuleScript
  Vector2 Vector3 Color3 UDim UDim2 CFrame RaycastParams RaycastResult NumberSequence
  NumberSequenceKeypoint ColorSequence ColorSequenceKeypoint TweenInfo Tween ScriptSignal
  ScriptConnection RemoteEvent RemoteFunction`;
const analysis = Analysis.create({
  mode: 'nonstrict', lint: false, globals: globals.split(/\s+/),
  definitions: [{
    name: 'Mochi',
    source: types.split(/\s+/).map(type => `export type ${type} = any`).join('\n')
  }]
});

export async function analyzeLuau(code: string) {
  const session = await analysis;
  session.setModule('Script', code, 'script');
  return session.check('Script').diagnostics;
}

export async function completeLuau(code: string, position: { line: number; column: number }) {
  const session = await analysis;
  session.setModule('Script', code, 'script');
  return session.autocomplete('Script', position).entries;
}
