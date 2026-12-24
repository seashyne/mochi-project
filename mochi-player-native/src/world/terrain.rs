// Studio's compact TerrainData format. Decode once on the scene worker.
// Bounds are checked before expanding any creator-provided run lengths.
use super::{color, Block, Mat4, Shape, Surface, Vec3};
use serde::Deserialize;

const PALETTE: [&str; 11] = [
    "#4f9a4a", "#7b7f88", "#d9bd7a", "#e8f1f7", "#6b5137", "#e2542a", "#2f7fc1", "#8b5a2b",
    "#3b3f46", "#99d9ea", "#2b2d34",
];

#[derive(Default, Deserialize)]
#[serde(default)]
struct Streaming {
    enabled: bool,
}

#[derive(Default, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Data {
    width: usize,
    depth: usize,
    cell_size: f32,
    voxel_height: f32,
    heights: String,
    materials: String,
    smooth: bool,
    cuts: Option<String>,
    tides: Option<String>,
    cave_floors: Option<String>,
    cave_ceilings: Option<String>,
    palette: Option<Vec<String>>,
    textures: Option<Vec<String>>,
    water_level: f32,
    water_tint: Option<String>,
    water_opacity: Option<f32>,
    water_gloss: Option<f32>,
    water_wave_height: Option<f32>,
    water_wave_speed: Option<f32>,
    streaming: Option<Streaming>,
}

pub struct Grid {
    pub width: usize,
    pub depth: usize,
    pub cell: f32,
    pub rise: f32,
    pub columns: Vec<u32>,
    pub materials: Vec<u8>,
    pub palette: [[f32; 3]; 11],
    pub smooth: bool,
    pub classic: bool,
    pub water: Vec<Option<(f32, f32)>>,
    pub tint: [f32; 3],
    pub opacity: f32,
    pub roughness: f32,
    pub waves: [f32; 2],
}

fn channel(raw: Option<&str>, len: usize, max: u32) -> Option<Vec<u32>> {
    let Some(text) = raw else {
        return Some(vec![0; len]);
    };
    if text.len() > len * 16 {
        return None;
    }
    let mut values = Vec::with_capacity(len);
    for token in text.split(',') {
        let (value, count) = token.split_once('*')?;
        let (value, count) = (value.parse::<u32>().ok()?, count.parse::<usize>().ok()?);
        if value > max || count == 0 || count > len - values.len() {
            return None;
        }
        values.resize(values.len() + count, value);
    }
    (values.len() == len).then_some(values)
}

fn below(h: u32) -> u32 {
    1u32.checked_shl(h).unwrap_or(0).wrapping_sub(1)
}

fn linear(v: f32) -> f32 {
    if v <= 0.04045 {
        v / 12.92
    } else {
        ((v + 0.055) / 1.055).powf(2.4)
    }
}

impl Data {
    pub(super) fn decode(self, cells: &mut usize) -> Option<Box<Grid>> {
        if self.streaming.is_some_and(|s| s.enabled)
            || !(1..=64).contains(&self.width)
            || !(1..=64).contains(&self.depth)
            || !(0.25..=16.).contains(&self.cell_size)
            || !(0.25..=16.).contains(&self.voxel_height)
        {
            return None;
        }
        let len = self.width * self.depth;
        if *cells + len > 65_536 {
            return None;
        }
        let heights = channel(Some(&self.heights), len, 32)?;
        let mats = channel(Some(&self.materials), len, 10)?;
        let floors = channel(self.cave_floors.as_deref(), len, 32)?;
        let ceilings = channel(self.cave_ceilings.as_deref(), len, 32)?;
        let cuts = channel(self.cuts.as_deref(), len, u32::MAX)?;
        let tides = channel(self.tides.as_deref(), len, 321)?;
        let mut columns = Vec::with_capacity(len);
        let mut water = Vec::with_capacity(len);
        for i in 0..len {
            let wet = mats[i] == 6 && heights[i] > 0;
            let h = heights[i] - u32::from(wet);
            let cave = if ceilings[i] < h {
                below(ceilings[i]) & !below(floors[i])
            } else {
                0
            };
            columns.push(below(h) & !cave & !cuts[i]);
            let sea = if tides[i] == 0 {
                self.water_level.clamp(0., 32.)
            } else {
                (tides[i] - 1) as f32 / 10.
            };
            let floor = h as f32;
            let flooded = sea > 0. && (floor < sea || (self.smooth && floor <= sea + 1.));
            water.push((wet || flooded).then(|| {
                let y = sea * self.voxel_height - 0.08;
                let top = if wet {
                    y.max(heights[i] as f32 * self.voxel_height + 0.06)
                } else {
                    y
                };
                (floor * self.voxel_height, top)
            }));
        }
        let palette = std::array::from_fn(|i| {
            let custom = self
                .palette
                .as_ref()
                .and_then(|p| p.get(i))
                .map(String::as_str);
            color(custom, color(Some(PALETTE[i]), [1.; 3])).map(linear)
        });
        *cells += len;
        Some(Box::new(Grid {
            width: self.width,
            depth: self.depth,
            cell: self.cell_size,
            rise: self.voxel_height,
            materials: mats.into_iter().map(|n| n as u8).collect(),
            columns,
            palette,
            smooth: self.smooth,
            classic: !self.smooth
                && self.cuts.is_none()
                && self.palette.is_none()
                && self.textures.is_none(),
            water,
            tint: color(self.water_tint.as_deref(), [1.; 3]).map(linear),
            opacity: self.water_opacity.unwrap_or(0.68).clamp(0., 1.),
            roughness: 1. - self.water_gloss.unwrap_or(0.88).clamp(0., 1.),
            waves: [
                self.water_wave_height.unwrap_or(0.12).clamp(0., 1.),
                self.water_wave_speed.unwrap_or(2.2).clamp(0., 8.),
            ],
        }))
    }
}

impl Grid {
    // Combine equal neighboring columns into solid runs. Keep vertical holes
    // and water open for the same controller and camera queries as other parts.
    pub(super) fn colliders(&self, transform: Mat4, blocks: &mut Vec<Block>) -> Result<(), String> {
        let mut i = 0;
        while i < self.columns.len() {
            let x = i % self.width;
            let z = i / self.width;
            let mut bits = self.columns[i];
            let mut run = 1;
            while x + run < self.width && self.columns[i + run] == bits {
                run += 1;
            }
            i += run;
            while bits != 0 {
                if blocks.len() >= 40_000 {
                    return Err("Too many terrain collision surfaces.".into());
                }
                let end = 32 - bits.leading_zeros();
                let start = end - (bits << (32 - end)).leading_ones();
                bits &= below(start);
                let center = Vec3::new(
                    (x as f32 + (run as f32 - self.width as f32) * 0.5) * self.cell,
                    (start + end) as f32 * 0.5 * self.rise,
                    (z as f32 + (1. - self.depth as f32) * 0.5) * self.cell,
                );
                let extent = Vec3::new(
                    run as f32 * self.cell,
                    (end - start) as f32 * self.rise,
                    self.cell,
                );
                let matrix = transform * Mat4::from_translation(center) * Mat4::from_scale(extent);
                let half = (matrix.x_axis.abs() + matrix.y_axis.abs() + matrix.z_axis.abs())
                    .truncate()
                    * 0.5;
                let pos = matrix.w_axis.truncate();
                if !(pos.abs() + half).is_finite() {
                    return Err("Invalid terrain bounds.".into());
                }
                blocks.push(Block {
                    id: String::new(),
                    name: String::new(),
                    visible: false,
                    can_touch: false,
                    trigger: None,
                    dynamic: false,
                    remote_body: false,
                    offset: Vec3::ZERO,
                    animated: matrix,
                    bones: Default::default(),
                    model_animation: None,
                    shape: Shape::Box,
                    opacity: 0.,
                    cast_shadow: false,
                    surface: Surface::new("concrete", 0., false),
                    transform: matrix,
                    color: [0.; 3],
                    bounds_origin: (pos - half, pos + half),
                    min: pos - half,
                    max: pos + half,
                    solid: true,
                    hazard: false,
                    friction: 0.72,
                    restitution: 0.1,
                });
            }
        }
        Ok(())
    }
}
