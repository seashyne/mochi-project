use super::state::State;
use super::vm::StateRef;
use glam::Vec3;
use mlua::{Lua, LuaSerdeExt, Table, Value, Variadic};
use std::rc::Rc;

fn vector(lua: &Lua, v: Vec3) -> mlua::Result<Table> {
    lua.create_table_from([("x", v.x), ("y", v.y), ("z", v.z)])
}

fn valid_vector(x: f32, y: f32, z: f32) -> mlua::Result<Vec3> {
    let v = Vec3::new(x, y, z);
    if !v.is_finite() || v.abs().max_element() > 100_000. {
        return Err(mlua::Error::runtime("Invalid scene coordinates"));
    }
    Ok(v)
}

fn read(value: Table) -> mlua::Result<Vec3> {
    valid_vector(
        value.raw_get("x")?,
        value.raw_get("y")?,
        value.raw_get("z")?,
    )
}

fn part(s: &State, index: usize) -> mlua::Result<&super::state::Part> {
    s.parts
        .get(index)
        .filter(|p| !p.id.is_empty())
        .ok_or_else(|| mlua::Error::runtime("Part not found"))
}

pub(super) fn host_api(lua: &Lua, data: &StateRef) -> mlua::Result<Table> {
    let api = lua.create_table()?;
    macro_rules! add {
        ($name:literal, |$lua:tt, $s:ident, $value:tt $(: $ty:ty)?| $body:expr) => {{
            let state = Rc::clone(data);
            api.set($name, lua.create_function(move |$lua, $value $(: $ty)?| {
                let $s = &mut *state.borrow_mut();
                $body
            })?)?;
        }};
    }
    add!("lookup", |_, s, value: String| Ok(s.find(&value)));
    add!("create", |lua, s, definition: Table| {
        let definition = lua.from_value(Value::Table(definition))?;
        s.create(definition, true)
            .ok_or_else(|| mlua::Error::runtime("Invalid runtime part or part limit reached"))
    });
    add!("destroy", |_, s, i: usize| {
        s.destroy(i, true);
        Ok(())
    });
    add!("id", |_, s, i: usize| Ok(part(s, i)?.id.clone()));
    add!("name", |_, s, i: usize| Ok(part(s, i)?.name.clone()));
    add!("position", |lua, s, i: usize| vector(
        lua,
        part(s, i)?.position
    ));
    add!("move", |_, s, (i, value): (usize, Table)| {
        part(s, i)?;
        s.parts[i].position = read(value)?;
        s.dirty.push(i);
        Ok(())
    });
    add!("visible", |_, s, (i, value): (usize, bool)| {
        part(s, i)?;
        s.parts[i].visible = value;
        s.dirty.push(i);
        Ok(())
    });
    add!("spawn", |lua, s, (): ()| vector(lua, s.spawn));
    add!("setSpawn", |_, s, value: Table| {
        s.spawn = read(value)?;
        Ok(())
    });
    add!("playerPosition", |lua, s, (): ()| vector(lua, s.position));
    add!("health", |_, s, (): ()| Ok(s.health));
    add!("damage", |_, s, amount: f32| {
        if amount.is_finite() {
            s.health = (s.health - amount.max(0.)).max(0.);
            s.reset |= s.health == 0.;
        }
        Ok(())
    });
    add!("respawn", |_, s, (): ()| {
        s.reset = true;
        Ok(())
    });
    add!("velocity", |_, s, (x, y, z): (f32, f32, f32)| {
        s.velocity = Some(valid_vector(x, y, z)?.clamp_length_max(100.));
        Ok(())
    });
    add!("impulse", |_, s, (x, y, z): (f32, f32, f32)| {
        s.impulse = (s.impulse + valid_vector(x, y, z)?).clamp_length_max(100.);
        Ok(())
    });
    add!("addScore", |_, s, (key, amount): (String, f64)| Ok(
        s.score(key, amount)
    ));
    add!("getScore", |_, s, key: String| Ok(s
        .scores
        .get(&key)
        .copied()
        .unwrap_or(0.)));
    add!("notify", |_, s, (text, seconds): (String, Option<f64>)| {
        s.notify(text, seconds.unwrap_or(3.));
        Ok(())
    });
    add!("clock", |_, s, (): ()| Ok(s.now));
    add!("playSound", |_, s, (name, pos): (String, Option<Table>)| {
        if !name.is_empty() && name.len() <= 96 && s.sounds.len() < 32 {
            let position = pos.map(read).transpose()?;
            s.sounds.push(crate::audio::Request::effect(name, position));
        }
        Ok(())
    });
    add!("unavailable", |_, s, name: String| {
        s.issue(format!("Unsupported API: {name}"));
        Ok(false)
    });
    add!("invoke", |lua, s, (event, value): (String, Value)| {
        Ok(s.invoke(event, lua.from_value(value)?))
    });
    add!("invokeResult", |lua, s, (id, cancel): (String, bool)| {
        if cancel || s.invoking.get(&id).is_some_and(|entry| entry.is_some()) {
            return s
                .invoking
                .remove(&id)
                .flatten()
                .map_or(Ok(Value::Nil), |value| lua.to_value(&value));
        }
        Ok(Value::Nil)
    });
    add!("networkState", |lua, s, key: String| {
        let Some(value) = s.network_state.get(&key) else {
            return Ok(Value::Nil);
        };
        lua.to_value(value)
    });
    add!("fireServer", |lua, s, (event, value): (String, Value)| {
        if event.is_empty() || event.len() > 96 || s.outbox.len() >= 24 {
            return Ok(false);
        }
        let json: serde_json::Value = lua.from_value(value)?;
        if json.to_string().len() > 16 * 1024 {
            return Ok(false);
        }
        s.outbox.push((event, json));
        Ok(true)
    });
    add!(
        "animationParameter",
        |_, s, (name, value): (String, Value)| {
            if s.animation_parameters.len() < 32 && name.len() <= 96 {
                let value = match value {
                    Value::Boolean(value) => serde_json::Value::Bool(value),
                    Value::Integer(value) => serde_json::Value::from(value),
                    Value::Number(value) if value.is_finite() => serde_json::Value::from(value),
                    _ => return Ok(()),
                };
                s.animation_parameters.push((name, value, false));
            }
            Ok(())
        }
    );
    add!("animationTrigger", |_, s, name: String| {
        if s.animation_parameters.len() < 32 && name.len() <= 96 {
            s.animation_parameters
                .push((name, serde_json::Value::Bool(true), true));
        }
        Ok(())
    });
    add!("animationState", |_, s, (): ()| Ok(s
        .animation_state
        .clone()));
    api.set("log", lua.create_function(|_, _: Variadic<Value>| Ok(()))?)?;
    api.set_readonly(true);
    Ok(api)
}
