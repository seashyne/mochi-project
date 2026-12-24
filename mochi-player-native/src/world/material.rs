pub struct Surface {
    pub pbr: [f32; 3],
    pub emission: f32,
    pub(super) opacity: f32,
}

impl Surface {
    // studio/proceduralMaterials.ts, in roughness, metalness, opacity order.
    pub(super) fn new(name: &str, reflectance: f32, hazard: bool) -> Self {
        let (roughness, metal, opacity): (f32, f32, f32) = match name {
            "smooth_plastic" => (0.22, 0.05, 1.),
            "wood" => (0.85, 0., 1.),
            "wood_planks" => (0.78, 0.04, 1.),
            "brick" => (0.88, 0.02, 1.),
            "concrete" => (0.92, 0.02, 1.),
            "cobblestone" => (0.9, 0.04, 1.),
            "slate" => (0.84, 0.06, 1.),
            "marble" => (0.28, 0.08, 1.),
            "metal" => (0.24, 0.92, 1.),
            "diamond_plate" => (0.34, 0.88, 1.),
            "ice" => (0.12, 0.1, 0.82),
            "glass" => (0.08, 0.12, 0.5),
            "neon" => (0.18, 0.08, 1.),
            "force_field" => (0.15, 0.2, 0.55),
            _ => (0.45, 0.08, 1.),
        };
        let emission = match name {
            "neon" => 0.58,
            "force_field" => 0.75,
            "plastic" if hazard => 0.5,
            _ => 0.,
        };
        let metal = metal.max(reflectance * 0.9);
        // WebGLRenderer uses scene.environmentIntensity when material.envMap is null.
        Self {
            pbr: [(roughness * (1. - 0.85 * reflectance)).max(0.04), metal, 1.],
            emission,
            opacity,
        }
    }
}

// Keep defaults in sync with sceneBodies.ts when Studio adds a material.
pub(super) fn friction(name: &str) -> f32 {
    match name {
        "ice" => 0.04,
        "force_field" => 0.15,
        "glass" => 0.18,
        "marble" => 0.25,
        "smooth_plastic" => 0.35,
        "metal" | "diamond_plate" => 0.38,
        "wood" | "wood_planks" => 0.58,
        "concrete" | "brick" | "cobblestone" | "slate" => 0.72,
        _ => 0.5,
    }
}

pub fn color(hex: Option<&str>, fallback: [f32; 3]) -> [f32; 3] {
    hex.and_then(|s| s.strip_prefix('#'))
        .filter(|s| s.len() == 6)
        .and_then(|s| u32::from_str_radix(s, 16).ok())
        .map(|value| [16, 8, 0].map(|shift| ((value >> shift) & 255) as f32 / 255.0))
        .unwrap_or(fallback)
}
