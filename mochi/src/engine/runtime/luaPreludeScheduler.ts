// Multi-coroutine scheduler for the Lua prelude.
// Supports yielding `task.wait`, `task.spawn`, `task.delay`, and async promise
// awaits (`RemoteFunction:InvokeServer`) across any number of concurrent coroutines.

export const SCHEDULER_PRELUDE = `-- Mochi multi-coroutine task scheduler.
local __mochi_tasks = {}
local __mochi_pending = {}

local function __mochi_now()
  if world ~= nil and type(world.getTime) == "function" then
    return tonumber(world.getTime()) or 0
  end
  return 0
end

local function __mochi_report_err(msg)
  if __mochi_on_task_error ~= nil then
    __mochi_on_task_error(tostring(msg))
  end
end

local function __mochi_resume_thread(thread, ...)
  local ok, yielded = coroutine.resume(thread, ...)
  if not ok then
    __mochi_report_err(yielded)
    return false, tostring(yielded)
  end
  local status = coroutine.status(thread)
  if status == "dead" then
    return true, nil
  end
  if type(yielded) == "table" and yielded.__mochi_await ~= nil then
    __mochi_pending[tostring(yielded.__mochi_await)] = thread
    return true, nil
  end
  local delay = tonumber(yielded) or 0
  if delay < 0 then delay = 0 end
  local now = __mochi_now()
  __mochi_tasks[#__mochi_tasks + 1] = {
    thread = thread,
    startedAt = now,
    wakeAt = now + delay
  }
  return true, nil
end

function __mochi_await(reqId)
  if not coroutine.isyieldable() then
    error("Cannot yield outside a coroutine", 2)
  end
  local ok, result = coroutine.yield({ __mochi_await = reqId })
  if not ok then
    error(tostring(result), 2)
  end
  return result
end

-- A host lookup never suspends across the JS bridge. Only the calling Lua
-- thread sleeps, on the same simulation clock as task.delay and task.wait.
function __mochi_wait_child(obj, ...)
  local raw = type(obj) == "table" and rawget(obj, "__mochi_raw") or obj
  if not raw.__mochi_waitable then
    return obj:WaitForChild(...)
  end
  local name, timeout = ...
  local deadline = timeout ~= nil and (__mochi_now() + math.max(0, timeout)) or nil
  while true do
    local find = raw.__mochi_find_direct or raw.WaitForChild
    local child = find(name)
    if child ~= nil then return __mochi_wrap_instance(child) end
    if deadline and __mochi_now() >= deadline then return nil end
    if not coroutine.isyieldable() then return nil end
    coroutine.yield(0)
  end
end

local __mochi_wrappers = setmetatable({}, { __mode = "kv" })
local function __mochi_wrap_cached(obj, fields, mt)
  local proxy = setmetatable(fields, mt)
  __mochi_wrappers[obj.id or obj] = proxy
  return proxy
end

function __mochi_wrap_instance(obj)
  if obj == nil then return nil end
  local t = type(obj)
  if t ~= "userdata" and t ~= "table" then return obj end
  if __mochi_wrappers[obj.id or obj] then return __mochi_wrappers[obj.id or obj] end
  local cls = obj.type or obj.ClassName
  if cls == "remote_function" then
    return __mochi_wrap_cached(obj, {
      __mochi_raw = obj,
      InvokeServer = function(_, ...)
        local count = select("#", ...)
        local payload = nil
        if count == 1 then
          payload = select(1, ...)
        elseif count > 1 then
          payload = { ... }
        end
        local reqId = __mochi_start_invoke(obj.Name, payload)
        return __mochi_await(reqId)
      end,
      IsA = function(_, c) return obj.IsA(c) end,
      Destroy = function() obj.Destroy() end
    }, {
      __index = obj,
      __newindex = function(_, k, v) obj[k] = v end
    })
  end
  if cls == "folder" or cls == "model" then
    return __mochi_wrap_cached(obj, {
      __mochi_raw = obj,
      FindFirstChild = function(_, name, rec) return __mochi_wrap_instance(obj.FindFirstChild(name, rec)) end,
      WaitForChild = function(_, ...) return __mochi_wait_child(obj, ...) end,
      IsA = function(_, c) return obj.IsA(c) end,
      Destroy = function() obj.Destroy() end
    }, {
      __index = obj,
      __newindex = function(_, k, v) obj[k] = v end
    })
  end
  return obj
end

function __mochi_wrap_service(svc)
  if svc == nil then return nil end
  if type(svc.FindFirstChild) ~= "function" then return svc end
  return setmetatable({
    __mochi_raw = svc,
    FindFirstChild = function(_, name, rec) return __mochi_wrap_instance(svc.FindFirstChild(name, rec)) end,
    WaitForChild = function(_, ...) return __mochi_wait_child(svc, ...) end,
    findFirstChild = function(_, name, rec) return __mochi_wrap_instance(svc.FindFirstChild(name, rec)) end,
    FindFirstChildOfClass = function(_, cls) return __mochi_wrap_instance(svc.FindFirstChildOfClass(cls)) end,
    GetChildren = function()
      local raw = svc.GetChildren()
      local out = {}
      if type(raw) == "table" then
        for i = 1, #raw do out[i] = __mochi_wrap_instance(raw[i]) end
      end
      return out
    end
  }, {
    __index = svc,
    __newindex = function(_, k, v) svc[k] = v end
  })
end

function __mochi_resolve_await(reqId, ok, value)
  local key = tostring(reqId)
  local thread = __mochi_pending[key]
  if thread == nil then return false end
  __mochi_pending[key] = nil
  __mochi_resume_thread(thread, ok, value)
  return true
end

function __mochi_tick(now)
  local current = tonumber(now) or __mochi_now()
  local ready = {}
  local remaining = {}
  for i = 1, #__mochi_tasks do
    local entry = __mochi_tasks[i]
    if entry.wakeAt <= current then
      ready[#ready + 1] = entry
    else
      remaining[#remaining + 1] = entry
    end
  end
  __mochi_tasks = remaining
  for i = 1, #ready do
    local entry = ready[i]
    if coroutine.status(entry.thread) == "dead" then
      -- Another ready task cancelled this thread.
    elseif entry.args ~= nil then
      __mochi_resume_thread(entry.thread, table.unpack(entry.args, 1, entry.args.n))
    else
      __mochi_resume_thread(entry.thread, current - entry.startedAt)
    end
  end
  return #__mochi_tasks > 0 or next(__mochi_pending) ~= nil
end

function __mochi_has_active()
  return #__mochi_tasks > 0 or next(__mochi_pending) ~= nil
end

task = task or {}
function task.wait(seconds, fn)
  local delay = tonumber(seconds) or 0
  if delay < 0 then delay = 0 end
  if type(fn) == "function" then
    if __taskSchedule then
      __taskSchedule(delay, function() task.spawn(fn) end)
    end
    return delay
  end
  if coroutine.isyieldable() then
    return coroutine.yield(delay)
  end
  return delay
end

function task.spawn(fn, ...)
  if type(fn) ~= "function" then return nil end
  local thread = coroutine.create(fn)
  __mochi_resume_thread(thread, ...)
  return thread
end

function task.delay(seconds, fn, ...)
  if type(fn) ~= "function" then return nil end
  local delay = tonumber(seconds) or 0
  if delay < 0 then delay = 0 end
  local thread = coroutine.create(fn)
  local now = __mochi_now()
  __mochi_tasks[#__mochi_tasks + 1] = {
    thread = thread,
    startedAt = now,
    wakeAt = now + delay,
    args = table.pack(...)
  }
  return thread
end

function task.defer(fn, ...)
  return task.delay(0, fn, ...)
end

function task.cancel(thread)
  if type(thread) ~= "thread" then error("task.cancel expects a thread", 2) end
  for i = #__mochi_tasks, 1, -1 do
    if __mochi_tasks[i].thread == thread then table.remove(__mochi_tasks, i) end
  end
  for id, pending in pairs(__mochi_pending) do
    if pending == thread then __mochi_pending[id] = nil end
  end
  coroutine.close(thread)
end

wait = task.wait
if script ~= nil then script.wait = task.wait end
`;

export const SCHEDULER_STEP = `
function __mochi_step(...)
  local ok, err = __mochi_resume_thread(__mochi_thread, ...)
  if not ok then
    return { ok = false, active = __mochi_has_active(), message = tostring(err) }
  end
  return { ok = true, active = __mochi_has_active(), message = "" }
end
`;
