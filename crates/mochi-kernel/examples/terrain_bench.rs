//! cargo run --release -p mochi-kernel --example terrain_bench --features parallel
use mochi_kernel::terrain::{resample, Volume};
use std::{hint::black_box, time::Instant};

fn time(mut apply: impl FnMut()) -> f64 {
    for _ in 0..5 {
        apply();
    }
    let start = Instant::now();
    for _ in 0..100 {
        apply();
    }
    start.elapsed().as_secs_f64() * 10.
}

fn main() {
    let columns: Vec<u32> = (0..4096)
        .map(|i| (1u32 << (4 + (i % 64 / 4 + i / 64 / 4) % 16)) - 1)
        .collect();
    let volume = Volume {
        columns: &columns,
        materials: &[0; 4096],
        colors: &[1.; 33],
        width: 64,
        depth: 64,
        cell: 2.,
        rise: 2.,
        mode: 1,
    };
    let mut buffer = vec![0.; 4097];
    let length = volume.emit(&mut buffer);
    buffer.resize(length, 0.);
    let mut mapped = vec![0; 3 * 4096];
    let (s, c) = 33f64.to_radians().sin_cos();
    let m = [
        c,
        0.,
        -s,
        32. * (1. - c + s),
        0.,
        1.,
        0.,
        0.,
        s,
        0.,
        c,
        32. * (1. - s - c),
        0.,
        32.,
    ];
    let mesh = time(|| assert_eq!(volume.emit(black_box(&mut buffer)), length));
    let rotate = time(|| assert!(resample(&columns, 64, 64, 64, &m, black_box(&mut mapped))));
    println!(
        "Native {} quads, mesh {:.4} ms, resample {:.4} ms",
        (length - 4097) / 54,
        mesh,
        rotate
    );
}
