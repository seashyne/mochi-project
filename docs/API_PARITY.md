# Scripting API Parity

For a creator arriving from another block-world Lua runtime: what works here,
what works with a different shape, and what does not exist. The point of this
document is to make the runtime contract finite and verifiable instead of
something a creator discovers one script at a time.

Everything below was verified against the live runtime (M21-M43 complete):

- `mochi/src/engine/runtime/luaGlobals.ts` - globals (`world`, `game`, `ui`, `Instance`, `Lighting`, `CollectionService`, `UserInputService`, `BillingService`/`MarketplaceService`, `DataStoreService`, `MessagingService`, `TeleportService`, `network`, `animation`, `agent`, `player`, `players`, `script`)
- `mochi/src/engine/runtime/luaNodeApi.ts`, `luaGameplayNodeApi.ts`, `luaBackpackApi.ts` & `luaWorldApi.ts` - node, Tool/Seat/Backpack, camera, and world proxies
- `mochi/src/engine/runtime/luaPrelude.ts`, `luaPreludeScheduler.ts`, `luaStdlibPrelude.ts`, `luauPreprocessor.ts` - multi-coroutine scheduler, Luau syntax preprocessor, Luau stdlib, `require()`, `game:GetService()`
- `mochi/src/engine/runtime/luaWorldUiApi.ts`, `luaRemoteApi.ts` & `luaPlatformApi.ts` - 3D World UI/VFX, remotes, and M30 platform service bridges
- `mochi-cloud/src/services/lua/` (`luaPlatformServices.ts`, `luaDataStoreService.ts`, `luaOrderedDataStore.ts`, `luaRuntimeServices.ts`, `luaTween.ts`, `luaRuntimeClock.ts`, `luaPlayersService.ts`, `luaSignal.ts`) & `serverLua.ts` - authoritative server Luau sandbox (`OnServerEvent`, `OnServerInvoke`, `game:GetService`, billing/stores/messaging/teleport, Tween, RunService, task, Players, HttpService)

Legend: **Yes** same idea, **Shape** same idea with a minor call-shape note, **No** absent, **Mochi** platform-specific addition.

## Instances, hierarchy and services

| Common call | Here | Notes |
| --- | --- | --- |
| `Instance.new("Part", parent, props)` | Yes | Accepts `Part`/`Block`, `Sphere`, `Cylinder`, `Wedge`/`Ramp`, `Folder`, `Model`, `SpawnLocation`, `Tool`, `Seat`, `VehicleSeat`, `Constraint`, `ParticleEmitter`, `ProximityPrompt`, `BillboardGui`, `SurfaceGui`, `Highlight`, `ModuleScript`, `RemoteEvent`, `RemoteFunction`, `BindableEvent`, and all 2D GUI classes |
| `world.createPart({...})` | Mochi | Same result, property names in lower or Pascal case |
| `part.Parent = x` | Yes | Reparents to a node or service container (`ReplicatedStorage`, `Workspace`, etc.) |
| `part:Destroy()` / `part.destroy()` | Yes | Removes node, children, colliders, and controllers |
| `:GetChildren()`, `:GetDescendants()`, `:FindFirstChild(name, recursive)`, `:FindFirstChildOfClass(cls)`, `:WaitForChild(name)` | Yes | Works on nodes, `Workspace`, and service containers; `WaitForChild` is a non-blocking lookup |
| `:IsA("BasePart")` / `:IsA("Model")` / `:IsA("Folder")` | Yes | Class hierarchy aware (`Part`, `BasePart`, `PVInstance`, `SpawnLocation`, `Model`, `Folder`, `ModuleScript`, `ProximityPrompt`, `Highlight`, `RemoteEvent`, `RemoteFunction`, `BindableEvent`, `Instance`) |
| `game:GetService(...)` / `game.<Service>` | Yes | `Workspace`, `Players`, `Lighting`, `RunService`, `TweenService`, `CollectionService`, `UserInputService`, `Debris`, `HttpService`, `DataStoreService`, `MessagingService`, `TeleportService`, `ReplicatedStorage`, `ServerStorage`, `ServerScriptService`, `StarterGui`, `StarterPack`, `StarterPlayer`, `SoundService`, `MaterialService` |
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
| `workspace.Terrain` | Yes | Live 11-material voxel terrain (`Grass`, `Dirt`, `Mud`, `Sand`, `Rock`, `Snow`, `Water`, `Lava`, `Asphalt`, `Ice`, `Basalt`, `Air`): `:FillBall`, `:FillBlock`, `:FillRegion`, `:CarveCave`, `:CarveTunnel`, `:GenerateBiome`, `:SetWaterLevel` / `.WaterLevel`, `:FillMaterial`, `:Clear`, `:GetHeightAt`, `:GetWaterHeightAt`, `:GetMaterialAt` |
| `UserInputService` | Yes | `InputBegan`, `InputChanged` (`MouseMovement`, `MouseWheel`), `InputEnded`, `TouchPinch`, `IsKeyDown`, `GetMouseLocation`, and `gameProcessed` gated by `TextBox`/DOM focus |
| `RemoteEvent`, `RemoteFunction`, `BindableEvent` | Yes | `FireServer`/`OnClientEvent`, yielding `InvokeServer` <-> server `network.OnServerInvoke`, and cross-VM `BindableEvent:Fire`/`.Event` |
| `player.Character` & `Humanoid` | Yes | `Character.HumanoidRootPart` (`Position`, `CFrame`, `Velocity`, `:GetPivot()`, `:PivotTo()`), `Character.PrimaryPart`, `Character:GetPivot()`/`:PivotTo()`/`:MoveTo()`, `Humanoid.WalkSpeed`, `JumpPower`, `JumpHeight`, `UseJumpPower`, `Health`, `MaxHealth`, `Sit`, `:EquipTool()`, `:UnequipTools()`, `:MoveTo()`, `:TakeDamage()`, `:Heal()`, `:GetState()`/`:ChangeState()`, `Died`, `HealthChanged`, `MoveToFinished` |
| `Tool`, `Backpack`, `leaderstats` | Yes | `Tool` (`.Activated`, `.Deactivated`, `.Equipped`, `.Unequipped`, `Enabled`, `ToolTip`, `GripPos`, `Parent = player.Backpack` / `Character`), `player.Backpack` (hotbar 1-9), `player.leaderstats` synced live to Tab leaderboard |
| `Seat` & `VehicleSeat` | Yes | `Occupant`, `Disabled`, `:Sit()`, `:GetPropertyChangedSignal()`, `ThrottleFloat`/`Throttle`, `SteerFloat`/`Steer`, `MaxSpeed`, `Torque`, `TurnSpeed` |
| `BillingService` / `MarketplaceService` | Yes | Mochi Coins GamePasses & Developer Products (`UserOwnsGamePassAsync`, `PromptGamePassPurchase`, `PromptProductPurchase`, server `GetOwnedGamePasses`, `OnProductPurchased`) |
| `DataStoreService:GetDataStore(name, scope?)` | Yes | Named KV stores (`GetGlobalDataStore()` aliases `global`): `GetAsync`, `SetAsync`, `UpdateAsync` (atomic in-room transform, nil aborts), `IncrementAsync`, `RemoveAsync`, `ListKeysAsync`, `GetVersionAsync`, `ListVersionsAsync`. Automatic 8-version history, 256 KB value cap, keys/scopes `[A-Za-z0-9_.:-]{1,64}`. Server rooms preload the game snapshot before scripts run, so every shard reads the same data; Studio playtest uses a localStorage-backed local emulation per game |
| `DataStoreService:GetOrderedDataStore(name)` | Yes | Cross-shard sorted leaderboards (`SetAsync`, `IncrementAsync`, `GetAsync`, `RemoveAsync`, `GetSortedAsync` with `asc`, `pageSize`, `min`, `max` and Roblox-style page tables: `GetCurrentPage`, `IsFinished`, `AdvanceToNextPageAsync`); per-player KV data uses `player.data.{get,set,increment}` |
| `MessagingService` & `TeleportService` | Yes | `MessagingService` (`SubscribeAsync`, `PublishAsync`), `TeleportService` (`Teleport`, `TeleportAsync`, `TeleportToPrivateServer`, `GetLocalPlayerTeleportData`) |

## Runtime services (client and authoritative server)

| Common call | Here | Notes |
| --- | --- | --- |
| `TweenService:Create(instance, info, goal)` | Yes | Client Lua prelude and server sandbox share the same 9 easing styles (`Linear`, `Sine`, `Quad`, `Cubic`, `Quart`, `Quint`, `Bounce`, `Elastic`, `Back`) x 3 directions, `TweenInfo.new(time, style, direction, repeatCount, reverses, delayTime)`, negative RepeatCount for looping, `Reverses`, `DelayTime`, `Play`/`Pause`/`Resume`/`Cancel`/`Destroy`, `PlaybackState`, `Completed:Connect` (disconnectable), `GetValue`, `SmoothDamp`. Numbers, booleans, strings and nested `{x,y,z}`/array tables interpolate; starting values are cloned; a newer tween on the same property cancels the older one instead of fighting it |
| `RunService.Heartbeat` / `task.*` | Yes | Client: multi-coroutine scheduler (`task.wait` yields, `task.spawn`, `task.delay`, `task.defer`-style scheduling, `script.onUpdate`). Server: one `LuaRuntimeClock` advanced by a 50 ms Durable Object heartbeat (dt clamped to 0.25 s) drives `RunService.Heartbeat`/`Stepped`, `task.spawn`/`task.delay`/`task.defer` and every tween, so no per-tween timers exist. `task.wait` on the server raises a clear error pointing at `task.delay` instead of silently not yielding |
| `Players` (server) | Yes | `GetPlayers`, `GetPlayerByUserId`, `GetPlayerByName`, `PlayerAdded`/`PlayerRemoving` signals; each returned table has `player.data` bound to that player. Works alongside `room.onPlayerAdded`/`onPlayerRemoving` and `game:GetService("Players")` |
| `HttpService` (server) | Yes | `JSONEncode`, `JSONDecode`, `GenerateGUID`; no outbound HTTP (server scripts stay sandboxed) |
| `Debris:AddItem(item, lifetime)` | Yes | Client: `task.delay` destroys the node after the lifetime, guarded by `pcall`; reachable via `game:GetService("Debris")` |

## Remaining intentional boundaries

1. **Asset-pipeline features**: Keyframe animation tracks remain complemented by Mochi's procedural avatar + animation state machine (`animation.setParameter` / `animation.trigger`) and M31 emote slots (`emote`).
2. **Cross-shard write serialization**: `UpdateAsync` is atomic within one room; two rooms writing the same key concurrently resolve last-write-wins in D1 with both writes kept in the version history. `MemoryStore` (SortedMap/Queue/HashMap) and `DataStoreOptions` metadata are not implemented yet.
3. **Server interpreter coroutines**: the authoritative Lua VM is a synchronous tree-walking interpreter, so yielding `task.wait` does not exist there and raises an explicit error; `HttpService` covers JSON/GUID only, with no outbound network. Use `task.delay`, `RunService.Heartbeat`, and the remote event bridge instead.
4. **Standalone dynamic script execution**: `Instance.new("Script")` is not supported; use `ModuleScript` + `require()` for reusable dynamic code.
