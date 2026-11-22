# Scripting API Parity

For a creator arriving from another block-world Lua runtime: what works here,
what works with a different shape, and what does not exist. The point of this
document is to make the runtime contract finite and verifiable instead of
something a creator discovers one script at a time.

Everything below was verified against the live runtime (M21-M27 complete):

- `mochi/src/engine/runtime/luaGlobals.ts` - globals (`world`, `game`, `ui`, `Instance`, `Lighting`, `CollectionService`, `UserInputService`, `network`, `animation`, `agent`, `player`, `players`, `script`)
- `mochi/src/engine/runtime/luaNodeApi.ts` & `luaWorldApi.ts` - node, camera, and world proxies
- `mochi/src/engine/runtime/luaPrelude.ts`, `luaPreludeScheduler.ts`, `luaStdlibPrelude.ts`, `luauPreprocessor.ts` - multi-coroutine scheduler, Luau syntax preprocessor, Luau stdlib, `require()`, `game:GetService()`
- `mochi/src/engine/runtime/luaWorldUiApi.ts` & `luaRemoteApi.ts` - 3D World UI/VFX & remotes
- `mochi-cloud/src/services/lua/` & `serverLua.ts` - authoritative server Luau sandbox (`OnServerEvent`, `OnServerInvoke`)

Legend: **Yes** same idea, **Shape** same idea with a minor call-shape note, **No** absent, **Mochi** platform-specific addition.

## Instances, hierarchy and services

| Common call | Here | Notes |
| --- | --- | --- |
| `Instance.new("Part", parent, props)` | Yes | Accepts `Part`/`Block`, `Sphere`, `Cylinder`, `Wedge`/`Ramp`, `Folder`, `Model`, `SpawnLocation`, `Constraint`, `ParticleEmitter`, `ProximityPrompt`, `BillboardGui`, `SurfaceGui`, `Highlight`, `ModuleScript`, `RemoteEvent`, `RemoteFunction`, `BindableEvent`, and all 2D GUI classes |
| `world.createPart({...})` | Mochi | Same result, property names in lower or Pascal case |
| `part.Parent = x` | Yes | Reparents to a node or service container (`ReplicatedStorage`, `Workspace`, etc.) |
| `part:Destroy()` / `part.destroy()` | Yes | Removes node, children, colliders, and controllers |
| `:GetChildren()`, `:GetDescendants()`, `:FindFirstChild(name, recursive)`, `:FindFirstChildOfClass(cls)`, `:WaitForChild(name)` | Yes | Works on nodes, `Workspace`, and service containers; `WaitForChild` is a non-blocking lookup |
| `:IsA("BasePart")` / `:IsA("Model")` / `:IsA("Folder")` | Yes | Class hierarchy aware (`Part`, `BasePart`, `PVInstance`, `SpawnLocation`, `Model`, `Folder`, `ModuleScript`, `ProximityPrompt`, `Highlight`, `RemoteEvent`, `RemoteFunction`, `BindableEvent`, `Instance`) |
| `game:GetService(...)` / `game.<Service>` | Yes | `Workspace`, `Players`, `Lighting`, `RunService`, `TweenService`, `CollectionService`, `UserInputService`, `ReplicatedStorage`, `ServerStorage`, `ServerScriptService`, `StarterGui`, `StarterPack`, `StarterPlayer`, `SoundService`, `MaterialService` |
| `ModuleScript` & `require(mod)` | Yes | Per-VM module cache, Luau preprocessing inside modules, circular-require detection |
| `Instance.new("Script")` | No | Standalone scripts are authored in the editor, not executed dynamically via `Instance.new` |

## Object properties, attributes and tags

| Property / Method | Here | Notes |
| --- | --- | --- |
| `Position`, `Size`, `Color`, `Anchored`, `Visible`, `Name`, `ClassName` | Yes | Lower-case aliases also work |
| `Transparency`, `CanCollide`, `CanQuery`, `CastShadow` | Yes | Real opaque vs transparent instanced batching, raycast query filtering, and shadow toggle |
| `Rotation` | Shape | Radians in `{x, y, z}`; `rotateY(degrees)` is the degree helper |
| `CFrame` | Yes | `CFrame.new`, `CFrame.Angles`, `CFrame.lookAt`, `CFrame.fromMatrix`, `*`, `+`, `-`, `Position`, `LookVector`, `RightVector`, `UpVector`, `:Inverse()`, `:Lerp()`, `:ToEulerAnglesXYZ()` |
| `:GetPivot()`, `:PivotTo(cf)`, `PivotOffset`, `WorldPivot`, `PrimaryPart` | Yes | Rigidly transforms parts and multi-part models |
| `Material` / `Enum.Material.*` | Yes | Full material enum mapped onto bundled PBR presets and shaders |
| `:GetAttribute(k)`, `:SetAttribute(k, v)`, `:GetAttributes()`, `:GetAttributeChangedSignal(k)` | Yes | String, number, and boolean attributes synced on live nodes |
| `CollectionService` (`AddTag`, `RemoveTag`, `HasTag`, `GetTags`, `GetTagged`, `GetInstanceAddedSignal`, `GetInstanceRemovedSignal`) | Yes | Available via global `CollectionService` and `game:GetService("CollectionService")` |

## Lighting, environment and post-processing

| Common call | Here | Notes |
| --- | --- | --- |
| `Lighting.ClockTime`, `Brightness`, `ExposureCompensation` | Yes | Live sun azimuth/elevation and renderer tone-mapping exposure |
| `Lighting.Ambient`, `OutdoorAmbient`, `EnvironmentDiffuseScale`, `EnvironmentSpecularScale` | Yes | Drives hemisphere/ambient lighting and PBR IBL intensity |
| `Lighting.FogColor`, `FogEnd` / `FogDensity`, `FogEnabled` | Yes | Live scene fog updates |
| `Lighting.BloomEnabled`, `BloomIntensity`, `BloomThreshold`, `BloomRadius` | Yes | Half-resolution selective `UnrealBloomPass` with WebGL2 frame-budget throttling |
| `Lighting.Saturation`, `Contrast`, `TintColor` | Yes | Live color grading shader pass |

## 3D World UI and visual effects

| Common call | Here | Notes |
| --- | --- | --- |
| `ProximityPrompt` | Yes | `Enabled`, `ActionText`, `ObjectText`, `MaxActivationDistance`, `HoldDuration`, `KeyboardKeyCode`, `RequiresLineOfSight`, `Triggered`, `PromptShown`, `PromptHidden`, `:InputHoldBegin()`, `:InputHoldEnd()`, `:Trigger()` |
| `BillboardGui` | Yes | 3D-to-2D viewport projection, `Size`, `StudsOffset`, `MaxDistance`, `AlwaysOnTop`, `Adornee`; hosts real Lua & React GUI children without leaking into 2D `ScreenGui` roots |
| `SurfaceGui` | Yes | Mounts `CanvasTexture` plane on all 6 `Enum.NormalId` faces (`Front`/`Back`/`Left`/`Right`/`Top`/`Bottom`), `CanvasSize`, `PixelsPerStud`, `Adornee`, and child GUI subtrees |
| `Highlight` | Yes | Translucent fill + inverted-hull outline across single `Part` or multi-part `Model`, `FillColor`, `OutlineColor`, `FillTransparency`, `OutlineTransparency`, `Enum.HighlightDepthMode` (`AlwaysOnTop`/`Occluded`), `Adornee` |

## 2D GUI and React-Lua

| Common call | Here | Notes |
| --- | --- | --- |
| `ScreenGui`, `Frame`, `TextLabel`, `TextButton`, `ImageLabel`, `ImageButton`, `ScrollingFrame`, `TextBox`, `CanvasGroup` | Yes | Real DOM tree under `player.PlayerGui` with `UDim2`, `AnchorPoint`, `RichText`, `TextScaled`, `<input>` editing (`PlaceholderText`, `ClearTextOnFocus`, `TextEditable`, `CaptureFocus`/`ReleaseFocus`), and uniform `GroupTransparency` |
| `UICorner`, `UIPadding`, `UIScale`, `UIStroke`, `UIGradient`, `UIListLayout`, `UIGridLayout`, `UIAspectRatioConstraint`, `UITextSizeConstraint` | Yes | Child decorations and layouts; `UIGradient` accepts `ColorSequence`/`NumberSequence` and `Rotation`; `UIStroke` renders outline with `Color`/`Thickness`/`Transparency` |
| GUI Events | Yes | `MouseButton1Click`/`Activated`, `MouseButton1Down`/`Up`, `InputBegan`, `InputChanged`, `InputEnded`, `MouseEnter`, `MouseLeave`, `Focused`, `FocusLost`, `Changed`, `GetPropertyChangedSignal` |
| `React` / `Roact` | Yes | `createElement`, `Fragment`, `mount`, `createRoot`, `useState` (lazy init + functional updater), `useEffect` (with unmount cleanup), `useRef` (with host `ref`), `useMemo`, `useCallback`, `[React.Event.*]`, `[React.Change.*]`, keyed hook paths, and child reordering |

## Luau syntax, stdlib, raycast, camera, input and remotes

| Common call | Here | Notes |
| --- | --- | --- |
| Luau syntax (Client & Server) | Yes | Line-preserving 1:1 preprocessor: backtick interpolation `` `Hi {x}` ``, `if..then..elseif..else` expressions, compound assignments (`+=`, `-=`, `*=`, `/=`, `%=`, `^=`, `..=`), generalized iteration (`for k, v in tbl do`), `continue` |
| Luau stdlib (Client & Server) | Yes | `typeof`, `table.find`/`clone`/`clear`/`create`/`freeze`/`isfrozen`, `math.clamp`/`round`/`sign`, `string.split`, `NumberSequence`, `ColorSequence` |
| `task.wait`, `task.spawn`, `task.delay` | Yes | Multi-coroutine scheduler; spawned and delayed threads can suspend and resume concurrently |
| `world:Raycast(origin, dir, params)` | Yes | `RaycastParams.new()` with `Enum.RaycastFilterType.Exclude`/`Include`, instance arrays + descendants, and `CanQuery` filtering |
| `workspace.CurrentCamera` | Yes | `CameraType` (`Enum.CameraType.Custom`/`Scriptable`/`Fixed`, gating `FollowCamera`), `CFrame`, `FieldOfView`, `ViewportSize`, `ScreenPointToRay`/`ViewportPointToRay` |
| `UserInputService` | Yes | `InputBegan`, `InputChanged` (`MouseMovement`, `MouseWheel`), `InputEnded`, `TouchPinch`, `IsKeyDown`, `GetMouseLocation`, and `gameProcessed` gated by `TextBox`/DOM focus |
| `RemoteEvent`, `RemoteFunction`, `BindableEvent` | Yes | `FireServer`/`OnClientEvent`, yielding `InvokeServer` <-> server `network.OnServerInvoke`, and cross-VM `BindableEvent:Fire`/`.Event` |
| `player.Character` & `Humanoid` | Yes | `Character.HumanoidRootPart` (`Position`, `CFrame`, `Velocity`, `:GetPivot()`, `:PivotTo()`), `Character.PrimaryPart`, `Character:GetPivot()`/`:PivotTo()`/`:MoveTo()`, `Humanoid.WalkSpeed`, `JumpPower`, `JumpHeight`, `UseJumpPower`, `Health`, `MaxHealth`, `:MoveTo()`, `:TakeDamage()`, `:Heal()`, `:GetState()`/`:ChangeState()`, `Died`, `HealthChanged`, `MoveToFinished` |
| `DataStoreService`, `MarketplaceService`, `TeleportService` | No | Server scripts use persistent per-player `player.data` instead of `DataStoreService` |

## Remaining intentional boundaries

1. **Asset-pipeline features**: `HumanoidDescription` and keyframe animation tracks (`Humanoid:LoadAnimation`) are replaced by Mochi's procedural avatar + animation state machine (`animation.setParameter` / `animation.trigger`).
2. **Physics & networking authority**: `DataStoreService`, `MarketplaceService`, and `TeleportService` are out of scope; server scripts run inside `mochi-cloud` with per-player `player.data`, allowlisted remote events/invokers, and replicated room state.
3. **Standalone dynamic script execution**: `Instance.new("Script")` is not supported; use `ModuleScript` + `require()` for reusable dynamic code.
