//! Inverse affine mapping from destination voxel centres to source columns.
//! Output triplets are coverage, filled cells, and the topmost source index.
pub fn resample(
    columns: &[u32],
    width: usize,
    depth: usize,
    dest: usize,
    m: &[f64],
    out: &mut [u32],
) -> bool {
    if width == 0
        || depth == 0
        || width > 64
        || depth > 64
        || dest == 0
        || dest > 64
        || columns.len() != width * depth
        || m.len() != 14
        || out.len() > 12288
        || out.len() % (3 * dest) != 0
        || out.len() / (3 * dest) > 64
        || m.iter().any(|a| !a.is_finite() || a.abs() > 1e6)
    {
        return false;
    }
    let column = |(i, result): (usize, &mut [u32])| {
        let x = (i % dest) as f64 + 0.5;
        let z = (i / dest) as f64 + 0.5;
        result.fill(0);
        for y in 0..32 {
            let sample = |k| {
                let v: f64 = m[k] * x + m[k + 1] * (y as f64 + 0.5) + m[k + 2] * z + m[k + 3];
                (v + 1e-9).floor()
            };
            let (a, b, c) = (sample(0), sample(4), sample(8));
            if a < 0.
                || b < m[12]
                || b < 0.
                || c < 0.
                || a >= width as f64
                || b >= m[13]
                || b >= 32.
                || c >= depth as f64
            {
                continue;
            }
            let source = c as usize * width + a as usize;
            result[0] |= 1 << y;
            if columns[source] & (1 << b as u32) != 0 {
                result[1] |= 1 << y;
                result[2] = source as u32;
            }
        }
    };
    #[cfg(feature = "parallel")]
    if out.len() >= 1536 {
        use rayon::prelude::*;
        out.par_chunks_exact_mut(3).enumerate().for_each(column);
        return true;
    }
    out.chunks_exact_mut(3).enumerate().for_each(column);
    true
}

#[test]
fn rotates_stacked_voids() {
    let mut out = [0; 6];
    let m = [-1., 0., 0., 2., 0., 1., 0., 0., 0., 0., 1., 0., 0., 32.];
    assert!(resample(&[5, 9], 2, 1, 2, &m, &mut out));
    assert_eq!(out, [u32::MAX, 9, 1, u32::MAX, 5, 0]);
}
