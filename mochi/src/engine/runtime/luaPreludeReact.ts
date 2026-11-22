// The public React table, written in Lua.
//
// Keeping hook values in a Lua-side slot table (`__mochi_slots`) preserves exact
// Lua table/function identity across renders (for useRef, useMemo, useCallback, and
// table-valued useState) while JS owns slot allocation, keyed paths, and scheduling.

export const REACT_PRELUDE = `React = React or {}
React.Fragment = "__mochi_fragment__"

React.Event = setmetatable({}, {
  __index = function(_, key)
    return "__mochi_event:" .. tostring(key)
  end
})

React.Change = setmetatable({}, {
  __index = function(_, key)
    return "__mochi_change:" .. tostring(key)
  end
})

local __mochi_slots = {}

local function __mochi_same_deps(a, b)
  if a == nil or b == nil then return false end
  if #a ~= #b then return false end
  for i = 1, #a do
    if a[i] ~= b[i] then return false end
  end
  return true
end

function React.createElement(component, props, ...)
  local nextProps = props
  if type(props) == "table" and type(props.ref) == "table" then
    local refObj = props.ref
    local copy = {}
    for k, v in pairs(props) do copy[k] = v end
    copy.ref = refObj.__mochi_set or function(inst) refObj.current = inst end
    nextProps = copy
  end
  return __mochi_create(component, nextProps, { ... })
end

function React.useState(initial)
  local hook = __mochi_hook(nil)
  local slot = hook.slot
  if not hook.initialized then
    local initVal
    if type(initial) == "function" then initVal = initial() else initVal = initial end
    __mochi_slots[slot] = initVal
  end
  local function set(nextVal)
    local cur = __mochi_slots[slot]
    local resolved
    if type(nextVal) == "function" then resolved = nextVal(cur) else resolved = nextVal end
    if resolved ~= cur then
      __mochi_slots[slot] = resolved
      __mochi_hook_bump(slot)
    end
  end
  return __mochi_slots[slot], set
end

function React.useRef(initial)
  local hook = __mochi_hook(nil)
  local slot = hook.slot
  if not hook.initialized then
    local box = { current = initial }
    box.__mochi_set = function(inst) box.current = inst end
    __mochi_slots[slot] = box
  end
  return __mochi_slots[slot]
end

function React.useMemo(factory, deps)
  local hook = __mochi_hook(nil)
  local slot = hook.slot
  local prev = __mochi_slots[slot]
  if hook.initialized and type(prev) == "table" and __mochi_same_deps(prev.deps, deps) then
    return prev.value
  end
  local computed = factory()
  __mochi_slots[slot] = { value = computed, deps = deps }
  return computed
end

function React.useCallback(fn, deps)
  return React.useMemo(function() return fn end, deps)
end

function React.useEffect(effect, deps)
  __mochi_effect(effect, deps)
end

function React.mount(element, parent)
  return __mochi_mount(element, parent)
end

function React.createRoot(parent)
  return __mochi_create_root(parent)
end

-- Roact is the older name for the same table; scripts ported from either work.
Roact = React
`;
