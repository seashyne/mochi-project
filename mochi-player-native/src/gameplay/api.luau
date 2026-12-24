-- The native host owns all mutable scene and player state.
return function(host, parent, localPlayer)
    local function signal(kind, part)
        local function connect(first, second)
            return host.connect(kind, part, second or first)
        end
        return table.freeze({ Connect = connect, connect = connect })
    end

    local function vector(value)
        return { x = value.x, y = value.y, z = value.z }
    end
    local vectorMeta = {}
    local function vec(x, y, z)
        return setmetatable({ x = x or 0, y = y or 0, z = z or 0 }, vectorMeta)
    end
    vectorMeta.__index = function(v, key)
        if key == "X" or key == "Y" or key == "Z" then return v[string.lower(key)] end
        if key == "Magnitude" then return math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z) end
        if key == "Unit" then return if v.Magnitude == 0 then vec() else v / v.Magnitude end
    end
    vectorMeta.__add = function(a, b) return vec(a.x + b.x, a.y + b.y, a.z + b.z) end
    vectorMeta.__sub = function(a, b) return vec(a.x - b.x, a.y - b.y, a.z - b.z) end
    vectorMeta.__mul = function(a, b)
        if type(a) == "number" then a, b = b, a end
        if type(b) == "number" then return vec(a.x * b, a.y * b, a.z * b) end
        return vec(a.x * b.x, a.y * b.y, a.z * b.z)
    end
    vectorMeta.__div = function(a, b) return vec(a.x / b, a.y / b, a.z / b) end
    vectorMeta.__unm = function(a) return vec(-a.x, -a.y, -a.z) end

    local function node(index)
        if index == nil then return nil end
        local position = setmetatable({}, {
            __index = function(_, key)
                local p = host.position(index)
                return vec(p.x, p.y, p.z)[key]
            end,
            __add = vectorMeta.__add,
            __sub = vectorMeta.__sub,
            __mul = vectorMeta.__mul,
            __div = vectorMeta.__div,
            __unm = vectorMeta.__unm,
            __newindex = function(_, key, value)
                local nextPosition = host.position(index)
                if nextPosition[key] ~= nil then
                    nextPosition[key] = value
                    host.move(index, nextPosition)
                end
            end,
        })
        return setmetatable({
            id = host.id(index),
            name = host.name(index),
            getPosition = function() return host.position(index) end,
            setPosition = function(x, y, z)
                host.move(index, if type(x) == "table" then vector(x) else {x = x, y = y, z = z})
            end,
            setVisible = function(value) host.visible(index, value) end,
            onTouch = signal("touch", index).Connect,
            onTouchEnded = signal("leave", index).Connect,
            Touched = signal("touch", index),
            TouchEnded = signal("leave", index),
            Destroy = function() host.destroy(index) end,
            destroy = function() host.destroy(index) end,
        }, {
            __index = function(_, key)
                if key == "position" or key == "Position" then return position end
            end,
            __newindex = function(target, key, value)
                if key == "position" or key == "Position" then
                    host.move(index, vector(value))
                else
                    rawset(target, key, value)
                end
            end,
        })
    end

    local player = table.freeze({
        name = localPlayer,
        addScore = host.addScore,
        getScore = host.getScore,
        getPosition = host.playerPosition,
        getHealth = host.health,
        takeDamage = host.damage,
        respawn = host.respawn,
        setVelocity = host.velocity,
        applyImpulse = host.impulse,
    })
    local function findPart(first, second)
        return node(host.lookup(second or first))
    end
    local classes = {
        part = "block", block = "block", sphere = "sphere", ball = "sphere",
        cylinder = "cylinder", wedge = "ramp", ramp = "ramp", wedgepart = "ramp",
        cornerwedge = "corner_wedge", cornerwedgepart = "corner_wedge",
        platform = "platform", truss = "truss", trusspart = "truss",
        coin = "coin", hazard = "hazard", jumppad = "jump_pad",
        seat = "seat", vehicleseat = "vehicle_seat",
    }
    local function createPart(props, class)
        props = props or {}
        local kind = classes[string.gsub(string.lower(class or props.type or props.Type or "Part"), "[%s_-]", "")]
        if not kind then error("Unsupported runtime part class", 2) end
        local d = ({
            sphere={2,2,2,"#f472b6"}, cylinder={2,3,2,"#a78bfa"}, ramp={4,2,4,"#f97316"},
            corner_wedge={3,2,3,"#fb923c"}, truss={2,6,2,"#64748b"},
            platform={4,0.5,4,"#38bdf8"}, coin={1,0.2,1,"#fbbf24"}, hazard={4,0.4,4,"#ef4444"},
            jump_pad={3,0.3,3,"#10b981"}, seat={1.6,0.4,1.6,"#475569"}, vehicle_seat={1.8,0.5,2,"#0ea5e9"},
        })[kind] or {2,2,2,"#6366f1"}
        local size = props.Size or props.size or props.scale or vec(d[1], d[2], d[3])
        local position = props.Position or props.position or {x = 0, y = size.y * 0.5, z = 0}
        return node(host.create({
            type = kind, name = props.Name or props.name or class or kind,
            position = vector(position), scale = vector(size),
            rotation = vector(props.Rotation or props.rotation or {x = 0, y = 0, z = 0}),
            anchored = if props.Anchored ~= nil then props.Anchored else props.anchored,
            canCollide = if props.CanCollide ~= nil then props.CanCollide else props.canCollide,
            visible = if props.Visible ~= nil then props.Visible else props.visible,
            canTouch = if props.CanTouch ~= nil then props.CanTouch else props.canTouch,
            castShadow = if props.CastShadow ~= nil then props.CastShadow else props.castShadow,
            transparency = props.Transparency or props.transparency,
            color = props.Color or props.color or d[4], material = props.Material or props.material,
            friction = props.Friction or props.friction, elasticity = props.Elasticity or props.elasticity,
        }))
    end
    local world = table.freeze({
        findPart = findPart,
        FindFirstChild = findPart,
        findFirstChild = findPart,
        getLocalPlayer = function() return player end,
        getSpawnPoint = host.spawn,
        setSpawnPoint = function(first, second) host.setSpawn(vector(second or first)) end,
        getTime = host.clock,
        createPart = function(first, second) return createPart(second or first) end,
        playSound = function(first, second, third)
            local name, position = first, second
            if type(first) == "table" then name, position = second, third end
            host.playSound(name or "click", if position then vector(position) else nil)
        end,
    })
    local task = table.freeze({
        wait = function(seconds)
            return coroutine.yield(tonumber(seconds) or 0)
        end,
        spawn = function(callback, ...)
            return host.schedule(0, callback, ...)
        end,
        defer = function(callback, ...)
            return host.schedule(0, callback, ...)
        end,
        delay = function(seconds, callback, ...)
            return host.schedule(tonumber(seconds) or 0, callback, ...)
        end,
        cancel = coroutine.close,
    })
    local function invoke(event, payload)
        local id = host.invoke(event, payload)
        if not id then error("RemoteFunction request limit exceeded", 2) end
        local deadline = host.clock() + 10
        repeat
            local reply = host.invokeResult(id, false)
            if reply then
                if not reply.ok then error(reply.error or "RemoteFunction failed", 2) end
                return reply.value
            end
            task.wait()
        until host.clock() >= deadline
        host.invokeResult(id, true)
        error("RemoteFunction timed out", 2)
    end
    local update = signal("update", 0)
    local services = {
        Workspace = world,
        Players = table.freeze({LocalPlayer = player, GetPlayers = function() return {player} end, getLocalPlayer = function() return player end}),
        RunService = table.freeze({Heartbeat = update, RenderStepped = update, IsClient = true, IsServer = false, IsStudio = false}),
        Debris = table.freeze({ AddItem = function(_, item, seconds)
            if item then task.delay(tonumber(seconds) or 0, item.Destroy) end
        end }),
    }
    return {
        Vector3 = table.freeze({new = vec, zero = vec(), one = vec(1, 1, 1)}),
        game = setmetatable({GetService = function(_, name) return services[name] end}, {__index = services}),
        Workspace = world,
        Players = services.Players,
        RunService = services.RunService,
        Debris = services.Debris,
        input = table.freeze({ onKey = signal("input", 0).Connect }),
        Instance = table.freeze({ new = function(class, _, props) return createPart(props, class) end }),
        animation = table.freeze({
            setParameter = host.animationParameter,
            trigger = host.animationTrigger,
            getState = host.animationState,
        }),
        network = table.freeze({
            FireServer = host.fireServer,
            InvokeServer = invoke,
            OnClientEvent = host.listen,
            GetState = host.networkState,
            getState = host.networkState,
        }),
        task = task,
        wait = task.wait,
        script = { wait = task.wait, parent = node(parent), Parent = node(parent), onUpdate = update },
        player = player,
        world = world,
        workspace = world,
        ui = table.freeze({ showNotification = host.notify }),
        os = table.freeze({ clock = host.clock }),
        print = host.log,
        warn = host.log,
    }
end
