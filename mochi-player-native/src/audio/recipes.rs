// Frequencies and envelopes match the effects in engine/runtime/audioRecipes.ts.
const RATE: usize = 48_000;

#[derive(Clone, Copy)]
enum Wave {
    Sine,
    Square,
    Saw,
    Triangle,
    Noise(f32),
}
use Wave::*;

struct Voice(f32, f32, f32, Wave, f32, f32);

pub(super) fn samples(name: &str, gain: f32) -> Vec<f32> {
    let name = name.to_ascii_lowercase().replace([' ', '-'], "_");
    let voices = match name.as_str() {
        "coin_pickup" => vec![
            Voice(880., 1320., 0.1, Square, 0.5, 0.),
            Voice(1320., 1760., 0.12, Square, 0.36, 0.06),
        ],
        "jump_boost" => vec![Voice(220., 880., 0.24, Saw, 0.32, 0.)],
        "hazard" | "hazard_hit" => vec![
            Voice(0., 0., 0.32, Noise(900.), 0.5, 0.),
            Voice(180., 60., 0.3, Saw, 0.34, 0.),
        ],
        "checkpoint" => vec![
            Voice(660., 990., 0.16, Triangle, 0.4, 0.),
            Voice(990., 1320., 0.18, Triangle, 0.32, 0.09),
        ],
        "victory" => [523.25, 659.25, 783.99, 1046.5]
            .iter()
            .enumerate()
            .map(|(i, &f)| Voice(f, f * 1.01, 0.18, Triangle, 0.36, i as f32 * 0.1))
            .collect(),
        "click" => vec![Voice(520., 760., 0.05, Sine, 0.3, 0.)],
        "ui_pop" => vec![Voice(640., 900., 0.06, Sine, 0.28, 0.)],
        "hit" => vec![Voice(0., 0., 0.12, Noise(1800.), 0.45, 0.)],
        "swoosh" => vec![Voice(300., 120., 0.18, Sine, 0.26, 0.)],
        _ => vec![Voice(440., 660., 0.1, Sine, 0.3, 0.)],
    };
    let mut out = vec![0.; 24_000];
    let mut length = 0;
    for Voice(from, to, duration, wave, volume, delay) in voices {
        let start = (delay * RATE as f32) as usize;
        let count = (duration * RATE as f32) as usize;
        let mut phase = 0f32;
        let mut random = 0x15d6e9f1u32;
        let mut filter = 0.;
        let peak = (volume * gain).max(0.0002);
        for i in 0..count {
            let seconds = i as f32 / RATE as f32;
            let ratio = seconds / duration;
            let sample = match wave {
                Noise(cutoff) => {
                    random ^= random << 13;
                    random ^= random >> 17;
                    random ^= random << 5;
                    let value = random as f32 / u32::MAX as f32 * 2. - 1.;
                    filter += (value - filter)
                        * (1. - (-std::f32::consts::TAU * cutoff / RATE as f32).exp());
                    filter
                }
                shape => {
                    phase = (phase + from * (to / from).powf(ratio) / RATE as f32).fract();
                    match shape {
                        Sine => (phase * std::f32::consts::TAU).sin(),
                        Square => {
                            if phase < 0.5 {
                                1.
                            } else {
                                -1.
                            }
                        }
                        Saw => phase * 2. - 1.,
                        Triangle => 1. - 4. * (phase - 0.5).abs(),
                        Noise(_) => unreachable!(),
                    }
                }
            };
            let envelope = if seconds < 0.012 {
                0.0001 * (peak / 0.0001).powf(seconds / 0.012)
            } else {
                peak * (0.0001 / peak).powf((seconds - 0.012) / (duration - 0.012))
            };
            out[start + i] += sample * envelope;
        }
        length = length.max(start + count);
    }
    out.truncate(length);
    out
}
