use super::state::State;
use super::{bindings::host_api, tasks::Tasks};
use crate::world::{Module, Script};
mod modules;
use mlua::{Function, Lua, LuaOptions, LuaSerdeExt, StdLib, Table, Value, Variadic, VmState};
use std::{
    cell::{Cell, RefCell},
    collections::HashMap,
    rc::Rc,
    time::{Duration, Instant},
};

pub(super) type StateRef = Rc<RefCell<State>>;
type Handler = (String, Function);

#[derive(Default)]
struct Hooks {
    updates: Vec<Handler>,
    keys: Vec<Handler>,
    enters: HashMap<usize, Vec<Handler>>,
    leaves: HashMap<usize, Vec<Handler>>,
    messages: HashMap<String, Vec<Handler>>,
    count: usize,
}
pub(super) struct Vm {
    lua: Lua,
    hooks: Rc<RefCell<Hooks>>,
    deadline: Rc<Cell<Instant>>,
    player: Table,
    tasks: Rc<Tasks>,
    _modules: Rc<modules::Cache>,
}

impl Vm {
    pub fn start(
        scripts: &[Script],
        definitions: &[Module],
        data: &StateRef,
        username: &str,
    ) -> mlua::Result<Self> {
        let lua = Lua::new_with(
            StdLib::TABLE | StdLib::STRING | StdLib::MATH | StdLib::UTF8 | StdLib::COROUTINE,
            LuaOptions::default(),
        )?;
        lua.set_memory_limit(12 * 1024 * 1024)?;
        lua.sandbox(true)?;
        let deadline = Rc::new(Cell::new(Instant::now() + Duration::from_millis(100)));
        let limit = Rc::clone(&deadline);
        lua.set_interrupt(move |_| {
            if Instant::now() >= limit.get() {
                return Err(mlua::Error::runtime("Script execution time limit exceeded"));
            }
            Ok(VmState::Continue)
        });
        let hooks = Rc::new(RefCell::new(Hooks::default()));
        let host = host_api(&lua, data)?;
        let tasks = Rc::new(Tasks::default());
        let factory: Function = lua.load(include_str!("api.luau")).eval()?;
        let base = lua.create_table()?;
        let globals = lua.globals();
        for name in [
            "assert",
            "error",
            "getmetatable",
            "setmetatable",
            "ipairs",
            "pairs",
            "next",
            "pcall",
            "xpcall",
            "rawget",
            "rawset",
            "rawequal",
            "select",
            "tonumber",
            "tostring",
            "type",
            "typeof",
            "unpack",
            "table",
            "string",
            "math",
            "utf8",
            "coroutine",
        ] {
            base.set(name, globals.get::<Value>(name)?)?;
        }
        base.set_readonly(true);
        let module_cache = Rc::new(modules::Cache::new(definitions));
        let mut player = lua.create_table()?;
        for script in scripts.iter().take(256) {
            if script.source.len() > 128 * 1024 || Instant::now() >= deadline.get() {
                data.borrow_mut()
                    .issue(format!("{}: script startup limit exceeded", script.name));
                break;
            }
            let handle = Rc::downgrade(&hooks);
            let name = script.name.clone();
            let glue = lua.create_table()?;
            let meta = lua.create_table()?;
            meta.set("__index", host.clone())?;
            glue.set_metatable(Some(meta));
            glue.set(
                "connect",
                lua.create_function(
                    move |lua, (event, part, function): (String, usize, Function)| {
                        let Some(handle) = handle.upgrade() else {
                            return Err(mlua::Error::runtime("Scene closed"));
                        };
                        let mut hooks = handle.borrow_mut();
                        if hooks.count >= 512 {
                            return Err(mlua::Error::runtime("Too many script callbacks"));
                        }
                        let callbacks = match event.as_str() {
                            "touch" => hooks.enters.entry(part).or_default(),
                            "leave" => hooks.leaves.entry(part).or_default(),
                            "update" => &mut hooks.updates,
                            "input" => &mut hooks.keys,
                            _ => return Err(mlua::Error::runtime("Unknown event")),
                        };
                        callbacks.push((name.clone(), function.clone()));
                        hooks.count += 1;
                        let remove = Rc::downgrade(&handle);
                        let connection = lua.create_table()?;
                        connection.set(
                            "Disconnect",
                            lua.create_function(move |_, _: Variadic<Value>| {
                                if let Some(handle) = remove.upgrade() {
                                    let mut hooks = handle.borrow_mut();
                                    let callbacks = match event.as_str() {
                                        "touch" => hooks.enters.get_mut(&part),
                                        "leave" => hooks.leaves.get_mut(&part),
                                        "input" => Some(&mut hooks.keys),
                                        _ => Some(&mut hooks.updates),
                                    };
                                    if let Some(callbacks) = callbacks {
                                        let before = callbacks.len();
                                        callbacks.retain(|(_, other)| other != &function);
                                        hooks.count -= before - callbacks.len();
                                    }
                                }
                                Ok(())
                            })?,
                        )?;
                        Ok(connection)
                    },
                )?,
            )?;
            let task_queue = Rc::downgrade(&tasks);
            let name = script.name.clone();
            let sim = Rc::clone(data);
            glue.set(
                "schedule",
                lua.create_function(
                    move |lua, (delay, function, args): (f64, Function, Variadic<Value>)| {
                        let tasks = task_queue
                            .upgrade()
                            .ok_or_else(|| mlua::Error::runtime("Scene closed"))?;
                        let now = sim.borrow().now;
                        tasks.schedule(lua, &name, now, delay, function, args)
                    },
                )?,
            )?;
            let remote_hooks = Rc::downgrade(&hooks);
            let source = script.name.clone();
            glue.set(
                "listen",
                lua.create_function(move |_, (event, callback): (String, Function)| {
                    let Some(hooks) = remote_hooks.upgrade() else {
                        return Ok(());
                    };
                    let mut hooks = hooks.borrow_mut();
                    if event.len() <= 96 && hooks.count < 512 {
                        hooks
                            .messages
                            .entry(event)
                            .or_default()
                            .push((source.clone(), callback));
                        hooks.count += 1;
                    }
                    Ok(())
                })?,
            )?;
            let env: Table = factory.call((glue, script.part, username))?;
            let meta = lua.create_table()?;
            meta.set("__index", base.clone())?;
            meta.set("__metatable", false)?;
            env.set_metatable(Some(meta));
            module_cache.install(&lua, &env)?;
            player = env.get("player")?;
            let function = lua
                .load(&script.source)
                .set_name(&script.name)
                .set_environment(env)
                .into_function();
            match function {
                Ok(function) => tasks.start(&lua, data, &script.name, function, ()),
                Err(error) => data.borrow_mut().issue(format!("{}: {error}", script.name)),
            }
        }
        if scripts.len() > 256 {
            data.borrow_mut()
                .issue("Scene script count exceeds 256".into());
        }
        Ok(Self {
            lua,
            hooks,
            deadline,
            player,
            tasks,
            _modules: module_cache,
        })
    }

    pub fn begin_tick(&self) {
        self.deadline.set(Instant::now() + Duration::from_millis(3));
    }

    pub fn update(&self, data: &StateRef, dt: f32) {
        self.tasks.resume_ready(data, self.deadline.get());
        let callbacks = self.hooks.borrow().updates.clone();
        self.run(data, callbacks, dt);
    }

    pub fn key(&self, data: &StateRef, key: &str, pressed: bool) {
        let callbacks = self.hooks.borrow().keys.clone();
        if !callbacks.is_empty() {
            self.run(data, callbacks, (key, pressed));
        }
    }

    pub fn receive(&self, data: &StateRef, name: &str, value: &serde_json::Value) {
        let callbacks = self
            .hooks
            .borrow()
            .messages
            .get(name)
            .cloned()
            .unwrap_or_default();
        if !callbacks.is_empty() {
            if let Ok(value) = self.lua.to_value(value) {
                self.run(data, callbacks, value);
            }
        }
    }

    pub fn touches(&self, part: usize) -> bool {
        let hooks = self.hooks.borrow();
        hooks.enters.get(&part).is_some_and(|h| !h.is_empty())
            || hooks.leaves.get(&part).is_some_and(|h| !h.is_empty())
    }

    pub fn touch(&self, data: &StateRef, index: usize, entering: bool) -> bool {
        let hooks = self.hooks.borrow();
        let group = if entering {
            &hooks.enters
        } else {
            &hooks.leaves
        };
        let callbacks = group.get(&index).cloned().unwrap_or_default();
        drop(hooks);
        let handled = !callbacks.is_empty();
        self.run(data, callbacks, self.player.clone());
        handled
    }

    fn run(&self, data: &StateRef, callbacks: Vec<Handler>, arg: impl mlua::IntoLuaMulti + Clone) {
        for (name, callback) in callbacks {
            if Instant::now() >= self.deadline.get() {
                data.borrow_mut()
                    .issue(format!("{name}: script tick time limit exceeded"));
                return;
            }
            self.tasks
                .start(&self.lua, data, &name, callback, arg.clone());
        }
        // Collect closures disconnected by scripts in bounded increments.
        let _ = self.lua.gc_step_kbytes(1);
    }
}
