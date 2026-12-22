//! Mix two authored heightfields in fixed point, preserving the dominant material and tunnel.
//! Channel order per grid is height, material, cave floor, cave ceiling (one plane each).
pub fn mix_biomes(a: &[u8], b: &[u8], width: usize, band: u32, seed: u32, out: &mut [u8]) {
    let n = a.len() / 4;
    if width == 0
        || width > 64
        || n == 0
        || n > width * 64
        || n % width != 0
        || n * 4 != a.len()
        || b.len() != a.len()
        || out.len() != a.len()
    {
        return;
    }
    let span = band.clamp(1, 64) as i32 * 32;
    let (height, rest) = out.split_at_mut(n);
    let (material, rest) = rest.split_at_mut(n);
    let (floor, ceiling) = rest.split_at_mut(n);
    #[cfg(feature = "parallel")]
    use rayon::prelude::*;
    #[cfg(feature = "parallel")]
    let rows = height
        .par_chunks_mut(width)
        .zip(material.par_chunks_mut(width))
        .zip(floor.par_chunks_mut(width))
        .zip(ceiling.par_chunks_mut(width))
        .with_min_len(8);
    #[cfg(not(feature = "parallel"))]
    let rows = height
        .chunks_mut(width)
        .zip(material.chunks_mut(width))
        .zip(floor.chunks_mut(width))
        .zip(ceiling.chunks_mut(width));

    rows.enumerate().for_each(|(z, (((hs, ms), fs), cs))| {
        let wave = ((z as i32 * 32 / width as i32 + (seed & 31) as i32) % 32 - 16).abs() - 8;
        for x in 0..width {
            let i = z * width + x;
            let delta = (2 * x as i32 + 1 - width as i32) * 16 + wave * width as i32 / 2;
            let w = (delta + span / 2).clamp(0, span);
            let h = ((a[i] as i32 * (span - w) + b[i] as i32 * w + span / 2) / span) as u8;
            let source = if delta < 0 { a } else { b };
            hs[x] = h;
            ms[x] = source[i + n];
            let valid = source[i + 2 * n] < source[i + 3 * n] && source[i + 3 * n] < h;
            fs[x] = if valid { source[i + 2 * n] } else { 0 };
            cs[x] = if valid { source[i + 3 * n] } else { 0 };
        }
    });
}

#[cfg(test)]
mod tests {
    #[test]
    fn keeps_extremes_and_discards_exposed_tunnel() {
        let a = [10, 10, 10, 1, 1, 1, 1, 1, 1, 8, 8, 8];
        let b = [2, 2, 2, 3, 3, 3, 0, 0, 0, 0, 0, 0];
        let mut out = [0; 12];
        super::mix_biomes(&a, &b, 3, 2, 8, &mut out);
        assert_eq!(out, [10, 6, 2, 1, 3, 3, 1, 0, 0, 8, 0, 0]);
    }
}
