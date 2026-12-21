# Luau compatibility in Mochi 0.2.26

Studio syntax checks, Script tab runs, Playtest, published Player scripts and
ModuleScripts share a Luau preprocessing step before Lua 5.4 compilation.
Room scripts use the same type erasure before the Cloud subset parser.

## Types

Common local, loop, parameter and return annotations, generic functions,
type aliases (including exported aliases), table types, optional types,
unions, intersections, callable types and casts are erased before execution.
This preserves source lines for diagnostics. It provides no static type checking.
Type functions and the full Luau grammar are outside this subset.

```lua
type Stats = { health: number }
local stats: Stats = { health = 100 }
local function damage(value: number): number
    stats.health -= value
    return stats.health
end
print(damage(15))
```

## Waiting for objects

In a running client script, use a colon call on a live node, Workspace,
a container service, script or GUI object. Existing children resolve immediately.
For missing children the scheduler checks again each simulation tick, allowing
other threads to continue. The timeout is in simulation seconds. An omitted
timeout can suspend the thread until the session ends.

```lua
local door: BasePart? = workspace:WaitForChild("Door", 2)
if door and door:IsA("BasePart") then
    door.Transparency = 0.5
end
```

The Script tab previews up to five seconds of scheduled work with a 100 ms
processing budget between frames. Use Playtest for longer or interactive waits.
A non-yieldable callback can only do an immediate lookup. Use task.spawn to
start a waiting thread from such callbacks. Player and Character use separate
lookup APIs. The Cloud room interpreter does not run the client scene scheduler.

Live nodes now report canonical ClassName values such as Part and Folder.
The type property still exposes the internal kind such as block or folder.
