mod recipes;

use glam::Vec3;
use rodio::{buffer::SamplesBuffer, Decoder, OutputStreamBuilder, Sink, Source};
use serde::Deserialize;
use std::{
    io::Cursor,
    sync::{
        mpsc::{self, SyncSender},
        Arc,
    },
    thread,
};

#[derive(Clone)]
pub struct Request {
    pub name: String,
    pub position: Option<Vec3>,
    pub gain: f32,
    pub max_distance: f32,
    sample: Option<Arc<[u8]>>,
    sample_required: bool,
}

impl Request {
    pub fn effect(name: impl Into<String>, position: Option<Vec3>) -> Self {
        Self {
            name: name.into(),
            position,
            gain: 1.,
            max_distance: 80.,
            sample: None,
            sample_required: false,
        }
    }
}

#[derive(Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Definition {
    sound_id: String,
    pub audio_url: Option<String>,
    volume: f32,
    looped: bool,
    loop_interval_sec: f32,
    play_on_start: bool,
    spatial: bool,
    max_distance: f32,
}

impl Default for Definition {
    fn default() -> Self {
        Self {
            sound_id: "coin_pickup".into(),
            audio_url: None,
            volume: 0.75,
            looped: false,
            loop_interval_sec: 3.,
            play_on_start: true,
            spatial: true,
            max_distance: 36.,
        }
    }
}

pub struct Emitter {
    def: Definition,
    position: Vec3,
    bytes: Option<Arc<[u8]>>,
    next: Option<f64>,
}

impl Emitter {
    pub fn new(def: Definition, position: Vec3) -> Self {
        let next = def.play_on_start.then_some(0.).or_else(|| {
            def.looped
                .then_some(def.loop_interval_sec.clamp(0.25, 60.) as f64)
        });
        Self {
            def,
            position,
            bytes: None,
            next,
        }
    }

    pub fn source(&self) -> Option<&str> {
        self.def
            .audio_url
            .as_deref()
            .filter(|s| !s.trim().is_empty())
    }

    pub fn load(&mut self, bytes: Option<Arc<[u8]>>) {
        self.bytes = bytes;
    }

    pub fn tick(&mut self, time: f64) -> Option<Request> {
        if time < self.next? {
            return None;
        }
        self.next = self
            .def
            .looped
            .then(|| time + self.def.loop_interval_sec.clamp(0.25, 60.) as f64);
        Some(Request {
            name: self.def.sound_id.clone(),
            position: self.def.spatial.then_some(self.position),
            gain: self.def.volume.clamp(0., 1.),
            max_distance: self.def.max_distance.clamp(2., 200.),
            sample: self.bytes.clone(),
            sample_required: self.source().is_some(),
        })
    }
}

struct Playback {
    request: Request,
    gain: f32,
    pan: f32,
}

pub struct Audio {
    output: SyncSender<Playback>,
    pub volume: f32,
}

impl Audio {
    pub fn new() -> Self {
        let (output, receiver) = mpsc::sync_channel::<Playback>(32);
        thread::spawn(move || {
            let mut stream = None;
            let mut voices = Vec::<Sink>::new();
            while let Ok(Playback { request, gain, pan }) = receiver.recv() {
                if stream.is_none() {
                    let Ok(mut output) = OutputStreamBuilder::open_default_stream() else {
                        return;
                    };
                    output.log_on_drop(false);
                    stream = Some(output);
                }
                voices.retain(|s| !s.empty());
                if voices.len() >= 24 {
                    continue;
                }
                let sink = Sink::connect_new(stream.as_ref().unwrap().mixer());
                if let Some(data) = request.sample {
                    let Ok(decoded) = Decoder::try_from(Cursor::new(data)) else {
                        continue;
                    };
                    let mono = rodio::source::UniformSourceIterator::new(decoded, 1, 48_000);
                    sink.append(panned(mono, gain, pan));
                } else if !request.sample_required {
                    let mono = SamplesBuffer::new(1, 48_000, recipes::samples(&request.name, 1.));
                    sink.append(panned(mono, gain, pan));
                }
                voices.push(sink);
            }
        });
        Self { output, volume: 1. }
    }

    pub fn play(&self, request: Request, listener: Vec3, right: Vec3) {
        let delta = request.position.map_or(Vec3::ZERO, |p| p - listener);
        let distance = delta.length();
        if distance >= request.max_distance {
            return;
        }
        let gain =
            self.volume * request.gain / (1. + 0.12 * distance + 0.006 * distance * distance);
        if gain <= 0. {
            return;
        }
        let pan = delta.normalize_or_zero().dot(right).clamp(-1., 1.);
        let _ = self.output.try_send(Playback { request, gain, pan });
    }
}

fn panned(
    source: impl Source<Item = f32> + Send + 'static,
    gain: f32,
    pan: f32,
) -> impl Source<Item = f32> + Send {
    let left = (0.5 * (1. - pan)).sqrt() * gain;
    let right = (0.5 * (1. + pan)).sqrt() * gain;
    rodio::source::ChannelVolume::new(source, vec![left, right])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn authored_loop_uses_simulation_time_and_position() {
        let def: Definition = serde_json::from_str(
            r#"{"soundId":"checkpoint","looped":true,
            "loopIntervalSec":1.5,"playOnStart":false,"maxDistance":18}"#,
        )
        .unwrap();
        let mut emitter = Emitter::new(def, Vec3::X);
        assert!(emitter.tick(1.).is_none());
        let event = emitter.tick(1.5).unwrap();
        assert_eq!(event.name, "checkpoint");
        assert_eq!(event.position, Some(Vec3::X));
        assert_eq!(event.max_distance, 18.);
        assert!(emitter.tick(1.5).is_none());
        assert!(emitter.tick(3.).is_some());
    }

    #[test]
    #[ignore = "plays the built-in Studio coin effect through the selected native device"]
    fn play_studio_coin_via_device() {
        let audio = Audio::new();
        audio.play(Request::effect("coin_pickup", None), Vec3::ZERO, Vec3::X);
        std::thread::sleep(std::time::Duration::from_millis(500));
    }
}
