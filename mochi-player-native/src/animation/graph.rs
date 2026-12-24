use super::BoundClip;
use serde::Deserialize;
use serde_json::Value;
use std::collections::BTreeMap;

#[derive(Deserialize)]
pub struct Graph {
    states: Vec<State>,
    transitions: Vec<Transition>,
    #[serde(default)]
    parameters: Vec<Parameter>,
    initial: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct State {
    id: String,
    clip_id: String,
    speed: Option<f32>,
    #[serde(rename = "loop")]
    repeat: Option<bool>,
}

#[derive(Deserialize)]
struct Parameter {
    name: String,
    #[serde(rename = "type")]
    kind: String,
    default: Option<Value>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Transition {
    from: String,
    to: String,
    priority: Option<i32>,
    duration: Option<f32>,
    exit_time: Option<f32>,
    transition_offset: Option<f32>,
    #[serde(default)]
    conditions: Vec<Condition>,
}

#[derive(Deserialize)]
struct Condition {
    parameter: String,
    op: Option<String>,
    value: Option<Value>,
}

#[derive(Clone, Copy)]
struct Playback {
    state: usize,
    time: f32,
}

pub(super) struct Machine {
    graph: Graph,
    clips: Vec<usize>,
    current: Playback,
    previous: Option<(Playback, f32, f32)>,
    values: BTreeMap<String, Value>,
}

impl Machine {
    pub fn new(mut graph: Graph, clips: &[BoundClip]) -> Option<Self> {
        if graph.states.is_empty()
            || graph.states.len() > 128
            || graph.transitions.len() > 512
            || graph.parameters.len() > 128
        {
            return None;
        }
        let bound = graph
            .states
            .iter()
            .map(|s| clips.iter().position(|c| c.clip.id == s.clip_id))
            .collect::<Option<Vec<_>>>()?;
        let index = graph
            .initial
            .as_ref()
            .and_then(|s| graph.states.iter().position(|q| q.id == *s))
            .unwrap_or(0);
        graph
            .transitions
            .sort_by_key(|t| t.priority.unwrap_or_default());
        let values = graph
            .parameters
            .iter()
            .map(|p| {
                let value = if p.kind == "trigger" {
                    Value::Bool(false)
                } else {
                    p.default.clone().unwrap_or_else(|| {
                        if p.kind == "bool" {
                            Value::Bool(false)
                        } else {
                            Value::from(0)
                        }
                    })
                };
                (p.name.clone(), value)
            })
            .collect();
        Some(Self {
            graph,
            clips: bound,
            current: Playback {
                state: index,
                time: 0.,
            },
            previous: None,
            values,
        })
    }

    pub fn name(&self) -> &str {
        &self.graph.states[self.current.state].id
    }

    pub fn set(&mut self, name: &str, value: Value, trigger: bool) {
        if let Some(p) = self.graph.parameters.iter().find(|p| p.name == name) {
            match p.kind.as_str() {
                "trigger" if trigger => {
                    self.values.insert(name.into(), Value::Bool(true));
                }
                "bool" if !trigger && value.is_boolean() => {
                    self.values.insert(name.into(), value);
                }
                "number" if !trigger && value.is_number() => {
                    self.values.insert(name.into(), value);
                }
                _ => {}
            }
        }
    }

    fn sampled(&self, playback: Playback, clips: &[BoundClip]) -> (usize, f32) {
        let index = self.clips[playback.state];
        let clip = &clips[index].clip;
        (
            index,
            clip.time(
                playback.time,
                self.graph.states[playback.state]
                    .repeat
                    .unwrap_or(clip.repeating),
            ),
        )
    }

    pub fn step(&mut self, dt: f32, clips: &[BoundClip]) -> Vec<(usize, f32, f32)> {
        let (clip, before) = self.sampled(self.current, clips);
        self.current.time += dt
            * self.graph.states[self.current.state]
                .speed
                .unwrap_or(1.)
                .clamp(0.01, 100.);
        let (_, after) = self.sampled(self.current, clips);
        let duration = clips[clip].clip.duration;
        if let Some((playback, elapsed, fade)) = &mut self.previous {
            *elapsed += dt;
            playback.time += dt
                * self.graph.states[playback.state]
                    .speed
                    .unwrap_or(1.)
                    .clamp(0.01, 100.);
            if *elapsed >= *fade {
                self.previous = None;
            }
        }
        if self.previous.is_none() {
            let next = self.graph.transitions.iter().find_map(|t| {
                if (t.from != "*" && t.from != self.name())
                    || t.to == self.name()
                    || t.conditions.len() > 64
                {
                    return None;
                }
                let exit = t.exit_time.unwrap_or(0.) * duration;
                let passed = exit <= 0.
                    || if after < before {
                        exit >= before || exit <= after
                    } else {
                        before < exit && exit <= after
                    };
                if !passed || !t.conditions.iter().all(|c| self.matches(c)) {
                    return None;
                }
                self.graph
                    .states
                    .iter()
                    .position(|s| s.id == t.to)
                    .map(|state| (t, state))
            });
            if let Some((t, state)) = next {
                for c in &t.conditions {
                    if self
                        .graph
                        .parameters
                        .iter()
                        .any(|p| p.name == c.parameter && p.kind == "trigger")
                    {
                        self.values.insert(c.parameter.clone(), Value::Bool(false));
                    }
                }
                let fade = t.duration.unwrap_or(0.).clamp(0., 60.);
                self.previous = (fade > 0.).then_some((self.current, 0., fade));
                self.current = Playback {
                    state,
                    time: clips[self.clips[state]].clip.duration
                        * t.transition_offset.unwrap_or(0.).clamp(0., 1.),
                };
            }
        }
        let (clip, time) = self.sampled(self.current, clips);
        if let Some((p, elapsed, fade)) = self.previous {
            let (old, time_old) = self.sampled(p, clips);
            vec![(old, time_old, 1.), (clip, time, elapsed / fade)]
        } else {
            vec![(clip, time, 1.)]
        }
    }

    fn matches(&self, c: &Condition) -> bool {
        let Some(actual) = self.values.get(&c.parameter) else {
            return false;
        };
        let expect = c.value.as_ref().unwrap_or(&Value::Bool(true));
        let numbers = actual.as_f64().zip(expect.as_f64());
        match c.op.as_deref().unwrap_or("eq") {
            "eq" => numbers.map_or(actual == expect, |(a, b)| a == b),
            "neq" => numbers.map_or(actual != expect, |(a, b)| a != b),
            "gt" => numbers.is_some_and(|(a, b)| a > b),
            "gte" => numbers.is_some_and(|(a, b)| a >= b),
            "lt" => numbers.is_some_and(|(a, b)| a < b),
            "lte" => numbers.is_some_and(|(a, b)| a <= b),
            _ => false,
        }
    }
}
