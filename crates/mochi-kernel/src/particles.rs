// Zero-copy Structure-of-Arrays (SoA) particle emitter simulation.
// Uses the exact same LCG PRNG as the TypeScript reference so client replays
// and parity tests match bit-for-bit.

const HIDDEN_Y: f32 = -100_000.0;

#[inline]
fn next_rand(seed: &mut u32) -> f32 {
    *seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
    (*seed as f64 / 4_294_967_296.0) as f32
}

/// Spawns `spawn_count` new particles and integrates all `capacity` slots in place.
/// Writes `[cursor_out, seed_out]` into `out_state[0..2]` and returns alive count.
pub fn step_particles(
    positions: *mut f32,
    colors: *mut f32,
    velocities: *mut f32,
    life: *mut f32,
    max_life: *mut f32,
    capacity: usize,
    origin_x: f32,
    origin_y: f32,
    origin_z: f32,
    base_r: f32,
    base_g: f32,
    base_b: f32,
    spread: f32,
    speed: f32,
    gravity: f32,
    lifetime: f32,
    spawn_count: u32,
    cursor_in: u32,
    seed_in: u32,
    dt: f32,
    out_state: *mut u32,
) -> u32 {
    if positions.is_null()
        || colors.is_null()
        || velocities.is_null()
        || life.is_null()
        || max_life.is_null()
        || capacity == 0
    {
        return 0;
    }

    let pos = unsafe { std::slice::from_raw_parts_mut(positions, capacity * 3) };
    let col = unsafe { std::slice::from_raw_parts_mut(colors, capacity * 3) };
    let vel = unsafe { std::slice::from_raw_parts_mut(velocities, capacity * 3) };
    let lf = unsafe { std::slice::from_raw_parts_mut(life, capacity) };
    let mlf = unsafe { std::slice::from_raw_parts_mut(max_life, capacity) };

    let mut cursor = (cursor_in as usize) % capacity;
    let mut seed = seed_in;

    for _ in 0..spawn_count {
        let i = cursor;
        cursor = (cursor + 1) % capacity;
        let p = i * 3;
        pos[p] = origin_x + (next_rand(&mut seed) - 0.5) * 0.3;
        pos[p + 1] = origin_y;
        pos[p + 2] = origin_z + (next_rand(&mut seed) - 0.5) * 0.3;
        vel[p] = (next_rand(&mut seed) - 0.5) * spread * speed;
        vel[p + 1] = speed * (0.6 + next_rand(&mut seed) * 0.6);
        vel[p + 2] = (next_rand(&mut seed) - 0.5) * spread * speed;
        lf[i] = lifetime;
        mlf[i] = lifetime;
    }

    let mut alive = 0u32;
    let g_step = gravity * dt;

    for i in 0..capacity {
        let cur_life = lf[i];
        if cur_life <= 0.0 {
            continue;
        }
        let next_life = cur_life - dt;
        lf[i] = next_life;
        let p = i * 3;
        if next_life <= 0.0 {
            pos[p + 1] = HIDDEN_Y;
            col[p] = 0.0;
            col[p + 1] = 0.0;
            col[p + 2] = 0.0;
            continue;
        }
        vel[p + 1] += g_step;
        pos[p] += vel[p] * dt;
        pos[p + 1] += vel[p + 1] * dt;
        pos[p + 2] += vel[p + 2] * dt;
        let fade = next_life / mlf[i];
        col[p] = base_r * fade;
        col[p + 1] = base_g * fade;
        col[p + 2] = base_b * fade;
        alive += 1;
    }

    if !out_state.is_null() {
        unsafe {
            *out_state = cursor as u32;
            *out_state.add(1) = seed;
        }
    }
    alive
}
