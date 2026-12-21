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

let activeSource: string | undefined;

async function withSource<T>(code: string, run: (session: Analysis) => T) {
  const session = await analysis;
  if (activeSource !== code) {
    session.setModule('Script', code, 'script');
    activeSource = code;
  }
  return run(session);
}

export async function analyzeLuau(code: string) {
  return withSource(code, session => session.check('Script').diagnostics);
}

export async function completeLuau(code: string, position: { line: number; column: number }) {
  return withSource(code, session => session.autocomplete('Script', position).entries);
}

export async function inspectLuau(code: string, position: { line: number; column: number }) {
  return withSource(code, session => session.inspectAt('Script', position));
}
