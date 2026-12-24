// M21-M26 completion entries for Studio CodeMirror Lua/Luau IntelliSense:
// Services, Lighting, CollectionService, UserInputService, RaycastParams,
// CurrentCamera, React-Lua hooks, World UI, and Remotes.

import type { Completion } from '@codemirror/autocomplete';

export const M21_M26_GLOBALS: Completion[] = [
  { label: 'game', type: 'variable', detail: 'game:GetService(name)', info: 'Root service container for Workspace, ReplicatedStorage, Lighting, etc.', boost: 10 },
  { label: 'workspace', type: 'variable', detail: 'Workspace & CurrentCamera', info: '3D world container and active CurrentCamera proxy.', boost: 9 },
  { label: 'Lighting', type: 'class', detail: 'Lighting.Brightness | BloomIntensity', info: 'Environment lighting, atmosphere, selective bloom, and color grading.', boost: 8 },
  { label: 'CollectionService', type: 'class', detail: 'CollectionService:GetTagged(tag)', info: 'Tag indexing service for querying and observing tagged world instances.', boost: 8 },
  { label: 'UserInputService', type: 'class', detail: 'UserInputService.InputBegan', info: 'Keyboard, mouse, wheel, and touch input signals with gameProcessed gating.', boost: 8 },
  { label: 'RaycastParams', type: 'class', detail: 'RaycastParams.new()', info: 'Filter configuration for world:Raycast queries.', boost: 8 },
  { label: 'React', type: 'class', detail: 'React.createElement | useState | useEffect', info: 'Declarative 2D and 3D GUI library with hooks and reconciliation.', boost: 8 },
  { label: 'require', type: 'function', detail: 'require(moduleScript)', info: 'Loads and caches the return value of a ModuleScript.' },
  { label: 'typeof', type: 'function', detail: 'typeof(val) -> string', info: 'Luau type inspector returning Vector3, CFrame, Color3, Instance, etc.' }
];

const waitForChild: Completion = { label: 'WaitForChild', type: 'method', detail: '(name, [timeout]) -> Node?', info: 'Resolves child instance by name.' };

export const M21_M26_NODE_MEMBERS: Completion[] = [
  { label: 'Transparency', type: 'property', detail: 'number (0..1)', info: 'Surface opacity from 0 (opaque) to 1 (invisible).' },
  { label: 'CanCollide', type: 'property', detail: 'boolean', info: 'Whether physical collisions are enabled for this part.' },
  { label: 'CanQuery', type: 'property', detail: 'boolean', info: 'Whether raycasts and spatial queries can hit this part.' },
  { label: 'CastShadow', type: 'property', detail: 'boolean', info: 'Whether this part casts dynamic directional shadows.' },
  { label: 'GetAttribute', type: 'method', detail: '(name) -> value', info: 'Reads a custom attribute stored on this instance.' },
  { label: 'SetAttribute', type: 'method', detail: '(name, value)', info: 'Sets a custom string, number, or boolean attribute.' },
  { label: 'GetAttributes', type: 'method', detail: '() -> table', info: 'Returns a dictionary of all custom attributes.' },
  { label: 'GetAttributeChangedSignal', type: 'method', detail: '(name) -> Signal', info: 'Signal fired when the named attribute changes.' },
  { label: 'GetChildren', type: 'method', detail: '() -> {Node}', info: 'Returns array of direct child instances.' },
  { label: 'GetDescendants', type: 'method', detail: '() -> {Node}', info: 'Returns array of all descendant instances.' },
  { label: 'FindFirstChildOfClass', type: 'method', detail: '(className) -> Node', info: 'Finds first direct child matching class.' },
  waitForChild,
  { label: 'Triggered', type: 'property', detail: 'Signal(player)', info: 'ProximityPrompt signal fired when interaction completes.' },
  { label: 'FireServer', type: 'method', detail: '(...)', info: 'Sends payload from client to server on a RemoteEvent.' },
  { label: 'InvokeServer', type: 'method', detail: '(...) -> result', info: 'Yields coroutine and invokes server RemoteFunction.' },
  { label: 'OnClientEvent', type: 'property', detail: 'Signal(...)', info: 'Signal fired on client when server broadcasts to RemoteEvent.' },
  { label: 'Fire', type: 'method', detail: '(...)', info: 'Fires a BindableEvent across scripts.' },
  { label: 'Event', type: 'property', detail: 'Signal(...)', info: 'BindableEvent listener signal.' }
];

export const M21_M26_SERVICE_MEMBERS: Record<string, Completion[]> = {
  game: [
    { label: 'GetService', type: 'method', detail: '(serviceName) -> Service', info: 'Resolves Workspace, ReplicatedStorage, Lighting, CollectionService, UserInputService, etc.' }
  ],
  workspace: [
    waitForChild,
    { label: 'CurrentCamera', type: 'property', detail: 'CameraProxy', info: 'Active viewport camera with CameraType, CFrame, FieldOfView, and ray helpers.' },
    { label: 'Terrain', type: 'property', detail: 'TerrainProxy', info: 'Live voxel terrain service: FillBall, FillBlock, GenerateBiome, SetWaterLevel, GetMaterialAt.' },
    { label: 'Raycast', type: 'method', detail: '(origin, dir, [params]) -> RaycastResult', info: 'Casts a 3D physics ray with optional RaycastParams filtering.' }
  ],
  Terrain: [
    { label: 'FillBall', type: 'method', detail: '(center, radius, material)', info: 'Sculpts or carves a 3D sphere of Grass, Dirt, Rock, Sand, Water, Snow, Lava, or Air.' },
    { label: 'FillBlock', type: 'method', detail: '(cframeOrPos, size, material)', info: 'Fills a 3D box region with the chosen terrain material or Air.' },
    { label: 'GenerateBiome', type: 'method', detail: '(biome, [width, depth])', info: 'Generates hills, flat, island, river, lake, mountains, or dunes.' },
    { label: 'SetWaterLevel', type: 'method', detail: '(level)', info: 'Sets the translucent water surface level and floods lower terrain cells.' },
    { label: 'FillMaterial', type: 'method', detail: '(material, [height])', info: 'Fills the base terrain surface with a material.' },
    { label: 'Clear', type: 'method', detail: '()', info: 'Clears terrain height and water level.' },
    { label: 'GetHeightAt', type: 'method', detail: '(x, z) -> number', info: 'Returns world-space ground height at (x, z).' },
    { label: 'GetWaterHeightAt', type: 'method', detail: '(x, z) -> number', info: 'Returns world-space water surface height at (x, z), or 0.' },
    { label: 'GetMaterialAt', type: 'method', detail: '(x, z) -> string', info: 'Returns surface material name (grass, dirt, water, rock, sand, etc.) at (x, z).' },
    { label: 'CarveCave', type: 'method', detail: '(center, radius)', info: 'Carves a 3D walkthrough underground cave chamber leaving the mountain roof intact.' },
    { label: 'CarveTunnel', type: 'method', detail: '(startPos, endPos, radius)', info: 'Carves a 3D walkthrough tunnel between two 3D points through terrain.' }
  ],
  world: [
    waitForChild,
    { label: 'Raycast', type: 'method', detail: '(origin, dir, [params]) -> RaycastResult', info: 'Casts a 3D physics ray with optional RaycastParams filtering.' },
    { label: 'playSound', type: 'method', detail: '(soundId, [position])', info: 'Plays spatial or global sound effect.' },
    { label: 'createPart', type: 'method', detail: '(props) -> LiveNode', info: 'Spawns a runtime 3D part in the world.' }
  ],
  Lighting: [
    { label: 'ClockTime', type: 'property', detail: 'number (0..24)', info: 'Time of day in hours controlling sun elevation.' },
    { label: 'Brightness', type: 'property', detail: 'number', info: 'Directional sun light intensity multiplier.' },
    { label: 'Ambient', type: 'property', detail: 'Color3', info: 'Indoor ambient fill color.' },
    { label: 'OutdoorAmbient', type: 'property', detail: 'Color3', info: 'Outdoor sky hemisphere ambient color.' },
    { label: 'EnvironmentDiffuseScale', type: 'property', detail: 'number', info: 'PBR IBL diffuse irradiance scale.' },
    { label: 'EnvironmentSpecularScale', type: 'property', detail: 'number', info: 'PBR IBL specular reflection scale.' },
    { label: 'BloomEnabled', type: 'property', detail: 'boolean', info: 'Toggles selective UnrealBloom post-processing.' },
    { label: 'BloomIntensity', type: 'property', detail: 'number', info: 'Selective bloom glow strength.' },
    { label: 'BloomThreshold', type: 'property', detail: 'number', info: 'Luminance threshold where bloom begins.' },
    { label: 'Saturation', type: 'property', detail: 'number', info: 'Post-processing color grading saturation.' },
    { label: 'Contrast', type: 'property', detail: 'number', info: 'Post-processing color grading contrast.' },
    { label: 'TintColor', type: 'property', detail: 'Color3', info: 'Post-processing color grading tint.' }
  ],
  CollectionService: [
    { label: 'AddTag', type: 'method', detail: '(instance, tag)', info: 'Assigns a string tag to an instance.' },
    { label: 'RemoveTag', type: 'method', detail: '(instance, tag)', info: 'Removes a tag from an instance.' },
    { label: 'HasTag', type: 'method', detail: '(instance, tag) -> boolean', info: 'Checks whether an instance carries a tag.' },
    { label: 'GetTags', type: 'method', detail: '(instance) -> {string}', info: 'Lists all tags on an instance.' },
    { label: 'GetTagged', type: 'method', detail: '(tag) -> {Node}', info: 'Returns all live instances carrying the tag.' },
    { label: 'GetInstanceAddedSignal', type: 'method', detail: '(tag) -> Signal', info: 'Signal fired when an instance gains the tag.' },
    { label: 'GetInstanceRemovedSignal', type: 'method', detail: '(tag) -> Signal', info: 'Signal fired when an instance loses the tag.' }
  ],
  UserInputService: [
    { label: 'InputBegan', type: 'property', detail: 'Signal(input, gameProcessed)', info: 'Fired when a key, mouse button, or touch begins.' },
    { label: 'InputEnded', type: 'property', detail: 'Signal(input, gameProcessed)', info: 'Fired when a key, mouse button, or touch ends.' },
    { label: 'InputChanged', type: 'property', detail: 'Signal(input, gameProcessed)', info: 'Fired on mouse movement or mouse wheel scroll.' },
    { label: 'TouchPinch', type: 'property', detail: 'Signal(scale, velocity, state, gp)', info: 'Fired during two-finger pinch gestures.' },
    { label: 'IsKeyDown', type: 'method', detail: '(keyCode) -> boolean', info: 'Returns true while the specified KeyCode is held.' },
    { label: 'GetMouseLocation', type: 'method', detail: '() -> Vector2', info: 'Returns current pointer coordinates in viewport pixels.' }
  ],
  RaycastParams: [
    { label: 'new', type: 'method', detail: '() -> RaycastParams', info: 'Creates a raycast filter with FilterType and FilterDescendantsInstances.' }
  ],
  CurrentCamera: [
    { label: 'CameraType', type: 'property', detail: 'Enum.CameraType', info: 'Custom (FollowCamera) or Scriptable (Lua-controlled CFrame).' },
    { label: 'CFrame', type: 'property', detail: 'CFrame', info: 'Camera world position and orientation frame.' },
    { label: 'FieldOfView', type: 'property', detail: 'number', info: 'Vertical field of view in degrees.' },
    { label: 'ViewportSize', type: 'property', detail: 'Vector2', info: 'Viewport dimensions in pixels.' },
    { label: 'ScreenPointToRay', type: 'method', detail: '(x, y, [depth]) -> Ray', info: 'Projects a 2D pixel coordinate into a 3D world ray.' }
  ],
  React: [
    { label: 'createElement', type: 'method', detail: '(classOrFn, props, children)', info: 'Creates a React element node.' },
    { label: 'Fragment', type: 'constant', detail: 'React.Fragment', info: 'Groups child elements without adding an extra container.' },
    { label: 'createRoot', type: 'method', detail: '(containerGui) -> ReactRoot', info: 'Creates a React root mounted into a ScreenGui or BillboardGui.' },
    { label: 'useState', type: 'method', detail: '(initial) -> value, setValue', info: 'Stateful hook with functional updater support.' },
    { label: 'useEffect', type: 'method', detail: '(effectFn, deps)', info: 'Side-effect hook with optional cleanup return function.' },
    { label: 'useRef', type: 'method', detail: '(initial) -> { current }', info: 'Mutable ref object preserved across renders.' },
    { label: 'useMemo', type: 'method', detail: '(computeFn, deps) -> value', info: 'Memoizes an expensive computed value.' },
    { label: 'useCallback', type: 'method', detail: '(fn, deps) -> fn', info: 'Memoizes a callback function identity.' },
    { label: 'Event', type: 'property', detail: 'React.Event.Activated | InputBegan', info: 'Event binding key table for React GUI props.' },
    { label: 'Change', type: 'property', detail: 'React.Change.Text', info: 'Property change binding key table for TextBox/GUI props.' }
  ]
};
