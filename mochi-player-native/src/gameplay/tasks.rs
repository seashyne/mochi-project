use super::vm::StateRef;
use mlua::{Function, IntoLuaMulti, Lua, Thread, ThreadStatus, Value, Variadic};
use std::{cell::RefCell, time::Instant};

const MAX_TASKS: usize = 256;

#[derive(Default)]
pub(super) struct Tasks(RefCell<Vec<Task>>);

struct Task {
    name: String,
    thread: Thread,
    started: f64,
    ready: f64,
    args: Option<Variadic<Value>>,
}

fn wake_at(now: f64, delay: f64) -> f64 {
    let dt = if delay.is_finite() {
        delay.clamp(0., 3600.)
    } else {
        0.
    };
    now + dt.max(crate::play::STEP as f64)
}

impl Tasks {
    fn enqueue(&self, task: Task) -> mlua::Result<()> {
        let mut queue = self.0.borrow_mut();
        if queue.len() == MAX_TASKS {
            return Err(mlua::Error::runtime("Too many pending script tasks"));
        }
        queue.push(task);
        Ok(())
    }

    pub fn schedule(
        &self,
        lua: &Lua,
        name: &str,
        now: f64,
        delay: f64,
        f: Function,
        args: Variadic<Value>,
    ) -> mlua::Result<Thread> {
        let thread = lua.create_thread(f)?;
        self.enqueue(Task {
            name: name.into(),
            thread: thread.clone(),
            started: now,
            ready: wake_at(now, delay),
            args: Some(args),
        })?;
        Ok(thread)
    }

    pub fn start(
        &self,
        lua: &Lua,
        data: &StateRef,
        name: &str,
        function: Function,
        args: impl IntoLuaMulti,
    ) {
        match lua.create_thread(function) {
            Ok(thread) => self.resume(data, name, thread, args),
            Err(error) => data.borrow_mut().issue(format!("{name}: {error}")),
        }
    }

    pub fn resume_ready(&self, data: &StateRef, deadline: Instant) {
        let now = data.borrow().now;
        // Release the queue borrow so a resumed task can schedule other tasks.
        let scheduled = std::mem::take(&mut *self.0.borrow_mut());
        let mut pending = Vec::new();
        for task in scheduled {
            if task.thread.status() != ThreadStatus::Resumable {
                continue;
            }
            if task.ready > now + 1e-8 || Instant::now() >= deadline {
                pending.push(task);
            } else if let Some(args) = task.args {
                self.resume(data, &task.name, task.thread, args);
            } else {
                self.resume(data, &task.name, task.thread, now - task.started);
            }
        }
        let mut queue = self.0.borrow_mut();
        pending.append(&mut queue);
        if pending.len() > MAX_TASKS {
            pending.truncate(MAX_TASKS);
            data.borrow_mut()
                .issue("Too many pending script tasks".into());
        }
        *queue = pending;
    }

    fn resume(&self, data: &StateRef, name: &str, thread: Thread, args: impl IntoLuaMulti) {
        let result = thread.resume::<Value>(args).and_then(|value| {
            if thread.status() == ThreadStatus::Resumable {
                let delay = match value {
                    Value::Number(delay) => delay,
                    Value::Integer(delay) => delay as f64,
                    _ => 0.,
                };
                let now = data.borrow().now;
                self.enqueue(Task {
                    name: name.into(),
                    thread,
                    started: now,
                    ready: wake_at(now, delay),
                    args: None,
                })?;
            }
            Ok(())
        });
        if let Err(error) = result {
            data.borrow_mut().issue(format!("{name}: {error}"));
        }
    }
}
