use crate::world::Module;
use mlua::{Lua, Table, Value};
use std::{cell::RefCell, collections::HashMap, rc::Rc};

enum Entry {
    Loading,
    Ready(Value),
}

pub(super) struct Cache {
    sources: Vec<(String, String, String)>,
    entries: RefCell<HashMap<usize, Entry>>,
}

impl Cache {
    pub fn new(sources: &[Module]) -> Self {
        Self {
            sources: sources
                .iter()
                .filter(|m| m.source.len() <= 128 * 1024)
                .map(|m| (m.id.clone(), m.name.clone(), m.source.clone()))
                .collect(),
            entries: Default::default(),
        }
    }

    pub fn install(self: &Rc<Self>, lua: &Lua, env: &Table) -> mlua::Result<()> {
        let cache = Rc::downgrade(self);
        let environments = lua.create_table()?;
        // A weak reference lets the environment and its require closure collect
        // together when this scene's script no longer needs them.
        let meta = lua.create_table_from([("__mode", "v")])?;
        environments.set_metatable(Some(meta));
        environments.raw_set(1, env.clone())?;
        env.raw_set(
            "require",
            lua.create_function(move |lua, value: Value| {
                let key: String = match value {
                    Value::String(key) => key.to_str()?.to_owned(),
                    Value::Table(module) => module.raw_get("id")?,
                    _ => return Err(mlua::Error::runtime("require expects a ModuleScript")),
                };
                let cache = cache
                    .upgrade()
                    .ok_or_else(|| mlua::Error::runtime("Scene closed"))?;
                let caller: Table = environments.raw_get(1)?;
                cache.load(lua, &caller, &key)
            })?,
        )
    }

    fn load(self: &Rc<Self>, lua: &Lua, caller: &Table, key: &str) -> mlua::Result<Value> {
        let index = self
            .sources
            .iter()
            .position(|(id, name, _)| id == key || name == key)
            .ok_or_else(|| mlua::Error::runtime("ModuleScript not found"))?;
        match self.entries.borrow().get(&index) {
            Some(Entry::Loading) => {
                return Err(mlua::Error::runtime("Circular ModuleScript require"))
            }
            Some(Entry::Ready(value)) => return Ok(value.clone()),
            None => {}
        }
        let env = lua.create_table()?;
        env.set_metatable(Some(lua.create_table_from([("__index", caller.clone())])?));
        self.install(lua, &env)?;
        let (id, name, source) = &self.sources[index];
        let script = lua.create_table_from([("Name", name.as_str()), ("id", id.as_str())])?;
        env.raw_set("script", script)?;
        self.entries.borrow_mut().insert(index, Entry::Loading);
        let result = lua
            .load(source)
            .set_name(name)
            .set_environment(env)
            .eval::<Value>()
            .and_then(|value| {
                if value.is_nil() {
                    Err(mlua::Error::runtime("ModuleScript must return a value"))
                } else {
                    Ok(value)
                }
            });
        let mut entries = self.entries.borrow_mut();
        if let Ok(value) = &result {
            entries.insert(index, Entry::Ready(value.clone()));
        } else {
            entries.remove(&index);
        }
        result
    }
}
