# Luau in Mochi 0.2.29

Studio, Playtest, published Player scripts and Cloud rooms use the Luau compiler
and VM from `@luau-rs/luau` 0.739.0 by default. Save and publish retain source.
The VM compiles that source directly, including type annotations, generics,
interpolation, generalized iteration, binary literals and compound assignments.

```lua
--!strict
local function bits<T>(value: T): T return value end
local data = buffer.create(4)
buffer.writeu32(data, 0, bits(0b1010))
print(`{_VERSION} {bit32.bor(buffer.readu32(data, 0), 1)}`)
```

This prints `Luau 11`. Type annotations do not enforce values at runtime.
Each client script gets its own sandbox and module cache. Client ModuleScripts
compile in the calling VM. A runtime error never retries code in another VM.

## Studio editor

Studio 0.2.30 highlights Luau types, numeric literals, and nested interpolation.
Hover over a symbol to see its inferred type. Use F8 and Shift-F8 to navigate
diagnostics. A literal mismatch can offer an explicit conversion to number or
boolean when the editor can determine a valid replacement. Review the change
in the editor before running or publishing.

The editor compiles without executing code. A worker runs the Luau analyzer in
nonstrict mode by default. Use `--!strict` for inferred argument and return type
checks, or `--!nocheck` to disable type warnings. Syntax checks remain active.
Completions combine inferred table members and standard library functions with
the existing Mochi catalog. Simple annotated mismatches keep localized hints.
Analyzer diagnostics are advisory. Analysis covers the active document only.
Dynamic engine types such as BasePart are declared as any.

## Host boundaries

Mochi provides game objects and services separately from the language. API
coverage varies by host. Player scripts have a 32 MiB VM allocation budget
and a 500 ms interrupt watchdog per synchronous entry. Room scripts run in a
16 MiB sandbox with the room's execution and call depth limits, remote event
allowlist, and simulation clock. Room code has no client scene, filesystem,
OS library or arbitrary module loading. Use task.delay, task.defer or
RunService.Heartbeat on the server. Room task.wait cannot suspend execution.

To keep a legacy script, put `--!lua54` on its first line. This selects the
Lua 5.4 compatibility path on the client and the previous restricted interpreter
for a server bundle. A room shares one VM across its enabled scripts. Avoid
mixing modes in a single room. Existing client scripts with goto and labels
also use the legacy path unless a Luau directive is present.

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

## Scheduler cost in 0.2.31

The client scheduler sends the next wake time to the host when its queue
changes. The frame loop leaves finished scripts and future timers alone.
Signal callbacks can enqueue new work, and asynchronous replies resume their
waiting threads directly. Waits still use simulation time.

Run `npm run benchmark:client -- --runtime` from the repository root. The
fixture samples 480 frames with 60 completed scripts and 60 sleeping scripts.
On this host in headless Chrome, `GameRuntime.update` P95 fell from 2.5 ms
to about 0.1 ms compared with 0.2.30. Physics and render submission P95
were about 0.2 ms in both runs. The clock has about 0.1 ms resolution on this
page. These measurements describe CPU work in this fixture and exclude GPU
time and Android frame pacing.
