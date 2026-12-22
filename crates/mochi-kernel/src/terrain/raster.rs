//! Quantize a local heightmap and optional color map to the Studio material palette.

pub fn rasterize(pixels: &[u8], colors: &[u8], palette: &[u8], peak: u8, base: u8, out: &mut [u8]) {
    let count = pixels.len() / 4;
    if pixels.len() != count * 4
        || (!colors.is_empty() && colors.len() != pixels.len())
        || palette.len() != 33
        || out.len() != count * 2
    {
        return;
    }
    let (heights, materials) = out.split_at_mut(count);
    #[cfg(feature = "parallel")]
    use rayon::prelude::*;
    #[cfg(feature = "parallel")]
    let cells = heights
        .par_iter_mut()
        .zip(materials.par_iter_mut())
        .with_min_len(512);
    #[cfg(not(feature = "parallel"))]
    let cells = heights.iter_mut().zip(materials.iter_mut());

    cells.enumerate().for_each(|(i, (height, material))| {
        let k = 4 * i;
        let gray = 54 * pixels[k] as u32 + 183 * pixels[k + 1] as u32 + 19 * pixels[k + 2] as u32;
        const DEN: u32 = 256 * 255 * 255;
        *height = ((gray * pixels[k + 3] as u32 * peak.min(32) as u32 + DEN / 2) / DEN) as u8;
        *material = base.min(10);
        if !colors.is_empty() && colors[k + 3] > 0 {
            let mut best = i32::MAX;
            for (index, rgb) in palette.chunks_exact(3).enumerate() {
                let r = colors[k] as i32 - rgb[0] as i32;
                let g = colors[k + 1] as i32 - rgb[1] as i32;
                let b = colors[k + 2] as i32 - rgb[2] as i32;
                let distance = r * r + g * g + b * b;
                if distance < best {
                    best = distance;
                    *material = index as u8;
                }
            }
        }
    });
}

#[cfg(test)]
mod tests {
    #[test]
    fn local_raster() {
        let mut palette = [0; 33];
        palette[4] = 255;
        let mut out = [0; 4];
        super::rasterize(
            &[255, 255, 255, 255, 0, 0, 0, 255],
            &[0, 255, 0, 255, 0, 0, 0, 0],
            &palette,
            15,
            3,
            &mut out,
        );
        assert_eq!(out, [15, 0, 1, 3]);
    }
}
