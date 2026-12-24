// Luau standard library extensions, RaycastParams, generalized iteration helper,
// ModuleScript require() with per-VM cache, and game:GetService() registry.

export const STDLIB_PRELUDE = `-- Luau stdlib extensions.
local __mochi_frozen = setmetatable({}, { __mode = "k" })

local originalTypeof = typeof or type
function typeof(v)
  local t = originalTypeof(v)
  if t ~= "table" and t ~= "userdata" then return t end
  if v._isRaycastParams then return "RaycastParams" end
  if v.m00 ~= nil and v.m22 ~= nil and v.x ~= nil then return "CFrame" end
  if v.xScale ~= nil and v.yOffset ~= nil then return "UDim2" end
  if v.scale ~= nil and v.offset ~= nil then return "UDim" end
  if v.Keypoints ~= nil and type(v.Evaluate) == "function" then
    local first = v.Keypoints[1]
    if first ~= nil and type(first.Value) == "table" then return "ColorSequence" end
    return "NumberSequence"
  end
  if type(v.r) == "number" and type(v.g) == "number" and type(v.b) == "number" and v.x == nil then
    return "Color3"
  end
  if type(v.x) == "number" and type(v.y) == "number" and type(v.z) == "number" then
    return "Vector3"
  end
  if type(v.x) == "number" and type(v.y) == "number" and v.z == nil then
    return "Vector2"
  end
  if type(v.IsA) == "function" and v.ClassName ~= nil then return "Instance" end
  if type(v.Connect) == "function" then return "ScriptSignal" end
  return t
end

if _VERSION ~= "Luau" then
table = table or {}
function table.find(t, value, init)
  if type(t) ~= "table" then return nil end
  local start = tonumber(init) or 1
  if start < 1 then start = 1 end
  for i = start, #t do
    if t[i] == value then return i end
  end
  return nil
end

function table.clone(t)
  if type(t) ~= "table" then return t end
  local copy = {}
  for k, v in pairs(t) do copy[k] = v end
  local mt = getmetatable(t)
  if mt ~= nil and not __mochi_frozen[t] then setmetatable(copy, mt) end
  return copy
end

function table.clear(t)
  if __mochi_frozen[t] then error("attempt to modify a readonly table", 2) end
  for k in pairs(t) do t[k] = nil end
end

function table.create(count, value)
  local out = {}
  local n = math.max(0, math.floor(tonumber(count) or 0))
  if value ~= nil then
    for i = 1, n do out[i] = value end
  end
  return out
end

function table.freeze(t)
  if type(t) ~= "table" then error("table.freeze expects a table", 2) end
  if __mochi_frozen[t] then return t end
  local backing = {}
  for k, v in pairs(t) do
    backing[k] = v
    t[k] = nil
  end
  local oldMt = getmetatable(t)
  local frozenMt = {
    __index = function(_, k)
      local v = backing[k]
      if v ~= nil then return v end
      if oldMt ~= nil and oldMt.__index ~= nil then
        if type(oldMt.__index) == "function" then return oldMt.__index(t, k) end
        return oldMt.__index[k]
      end
      return nil
    end,
    __newindex = function()
      error("attempt to modify a readonly table", 2)
    end,
    __len = function() return #backing end,
    __pairs = function() return pairs(backing) end,
    __ipairs = function() return ipairs(backing) end,
    __metatable = "locked"
  }
  setmetatable(t, frozenMt)
  __mochi_frozen[t] = true
  return t
end

function table.isfrozen(t)
  return __mochi_frozen[t] == true
end

math = math or {}
function math.clamp(x, lo, hi)
  if x < lo then return lo end
  if x > hi then return hi end
  return x
end

function math.round(x)
  if x >= 0 then return math.floor(x + 0.5) end
  return math.ceil(x - 0.5)
end

function math.sign(x)
  if x > 0 then return 1 end
  if x < 0 then return -1 end
  return 0
end

string = string or {}
function string.split(str, sep)
  local s = tostring(str or "")
  local delimiter = sep == nil and "," or tostring(sep)
  local out = {}
  if delimiter == "" then
    for i = 1, #s do out[i] = string.sub(s, i, i) end
    return out
  end
  local start = 1
  while true do
    local a, b = string.find(s, delimiter, start, true)
    if a == nil then
      out[#out + 1] = string.sub(s, start)
      break
    end
    out[#out + 1] = string.sub(s, start, a - 1)
    start = b + 1
  end
  return out
end

function __mochi_iter(t, s, v)
  if type(t) == "function" then return t, s, v end
  if type(t) == "table" then
    local mt = getmetatable(t)
    if mt ~= nil and type(mt.__iter) == "function" then return mt.__iter(t) end
    return pairs(t)
  end
  return function() return nil end
end

end

RaycastParams = {}
function RaycastParams.new()
  return {
    _isRaycastParams = true,
    FilterType = Enum.RaycastFilterType.Exclude,
    FilterDescendantsInstances = {},
    IgnoreWater = false,
    RespectCanCollide = false,
    CollisionGroup = "Default"
  }
end

local __mochi_module_cache = {}
local __mochi_module_loading = {}

function require(target)
  if __mochi_resolve_module == nil then
    error("require is unavailable in this environment", 2)
  end
  local info = __mochi_resolve_module(target)
  if info == nil then
    error("ModuleScript not found: " .. tostring(target), 2)
  end
  local id = info.id
  if __mochi_module_cache[id] ~= nil then
    return __mochi_module_cache[id].value
  end
  if __mochi_module_loading[id] then
    error("Circular require detected: " .. tostring(info.name), 2)
  end
  __mochi_module_loading[id] = true
  local fn, compileErr
  if _VERSION == "Luau" then
    fn, compileErr = info.factory, info.compileError
  else
    fn, compileErr = load(info.code or "", "@" .. tostring(info.name), "t")
  end
  if fn == nil then
    __mochi_module_loading[id] = nil
    error("Failed to compile module " .. tostring(info.name) .. ": " .. tostring(compileErr), 2)
  end
  local ok, result = pcall(fn)
  __mochi_module_loading[id] = nil
  if not ok then
    error(result, 2)
  end
  __mochi_module_cache[id] = { value = result }
  return result
end

if Instance ~= nil and type(Instance.new) == "function" then
  local __orig_instance_new = Instance.new
  Instance = {
    new = function(...)
      local rawArgs = { ... }
      local count = select("#", ...)
      for i = 1, count do
        local a = rawArgs[i]
        if type(a) == "table" and a.__mochi_raw ~= nil then rawArgs[i] = a.__mochi_raw end
      end
      return __mochi_wrap_instance(__orig_instance_new(table.unpack(rawArgs, 1, count)))
    end
  }
end

local __mochi_lua_services = {
  RunService = RunService,
  TweenService = TweenService,
  Lighting = Lighting,
  CollectionService = CollectionService,
  UserInputService = UserInputService,
  Debris = Debris
}

local __mochi_wrapped_services = {}

local function __mochi_get_wrapped_service(key)
  if __mochi_wrapped_services[key] ~= nil then return __mochi_wrapped_services[key] end
  if __mochi_get_service ~= nil then
    local raw = __mochi_get_service(key)
    if raw ~= nil then
      local wrapped = __mochi_wrap_service(raw)
      __mochi_wrapped_services[key] = wrapped
      return wrapped
    end
  end
  return nil
end

game = setmetatable({
  Name = "DataModel",
  ClassName = "DataModel",
  Workspace = world,
  Players = players,
  Lighting = Lighting,
  RunService = RunService,
  TweenService = TweenService,
  CollectionService = CollectionService,
  UserInputService = UserInputService,
  Debris = Debris,
  GetService = function(_, name)
    local key = tostring(name or "")
    if key == "Workspace" then return world end
    if key == "Players" then return players end
    if __mochi_lua_services[key] ~= nil then return __mochi_lua_services[key] end
    local svc = __mochi_get_wrapped_service(key)
    if svc ~= nil then return svc end
    error("Unknown service: " .. key, 2)
  end,
  FindService = function(self, name)
    local ok, svc = pcall(self.GetService, self, name)
    return ok and svc or nil
  end
}, {
  __index = function(_, key)
    return __mochi_get_wrapped_service(tostring(key))
  end
})
workspace = world
Workspace = world
`;
