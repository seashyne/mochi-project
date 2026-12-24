use super::*;

#[derive(Default, Deserialize)]
#[serde(default)]
pub(super) struct Coordinates {
    pub(super) x: f32,
    pub(super) y: f32,
    pub(super) z: f32,
}

impl Coordinates {
    pub(super) fn vector(&self) -> Vec3 {
        Vec3::new(self.x, self.y, self.z)
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Object {
    #[serde(rename = "type")]
    pub(super) kind: String,
    pub(super) id: Option<String>,
    pub(super) name: Option<String>,
    pub(super) can_touch: Option<bool>,
    pub(super) disabled: Option<bool>,
    pub(super) parent_id: Option<String>,
    #[serde(default)]
    pub(super) position: Coordinates,
    pub(super) rotation: Option<Coordinates>,
    pub(super) scale: Option<Coordinates>,
    pub(super) color: Option<String>,
    pub(super) can_collide: Option<bool>,
    pub(super) friction: Option<f32>,
    pub(super) elasticity: Option<f32>,
    pub(super) anchored: Option<bool>,
    pub(super) material: Option<String>,
    pub(super) service_id: Option<String>,
    pub(super) cast_shadow: Option<bool>,
    pub(super) reflectance: Option<f32>,
    pub(super) visible: Option<bool>,
    pub(super) transparency: Option<f32>,
    pub(super) csg_mesh: Option<CsgMesh>,
    pub(super) terrain: Option<Box<terrain::Data>>,
    pub(super) asset_url: Option<String>,
    pub(super) asset_access_id: Option<String>,
    pub(super) model_animation: Option<usize>,
    pub(super) lua_script: Option<String>,
    pub(super) light: Option<crate::render::lights::Definition>,
    pub(super) sound: Option<crate::audio::Definition>,
    pub(super) constraint: Option<crate::gameplay::dynamics::Definition>,
}

impl Object {
    pub(super) fn into_block(mut self, cells: &mut usize, index: usize) -> Option<Block> {
        let shape = self.shape(cells)?;
        let position = self.position.vector();
        let size = self.scale.as_ref().map_or(Vec3::ONE, Coordinates::vector);
        let angle = self
            .rotation
            .as_ref()
            .map_or(Vec3::ZERO, Coordinates::vector);
        if !position.is_finite()
            || !size.is_finite()
            || !angle.is_finite()
            || size.abs().min_element() < 0.001
        {
            return None;
        }
        let rotation = Quat::from_euler(EulerRot::XYZ, angle.x, angle.y, angle.z);
        let transform = Mat4::from_scale_rotation_translation(size, rotation, position);
        let bounds = if matches!(shape, Shape::JumpPad) {
            transform * Mat4::from_scale(Vec3::new(1.4, 0.2, 1.4))
        } else {
            transform
        };
        let half = (bounds.x_axis.truncate().abs()
            + bounds.y_axis.truncate().abs()
            + bounds.z_axis.truncate().abs())
            / 2.;
        if !(position.abs() + half).is_finite() {
            return None;
        }
        let trigger = match self.kind.as_str() {
            "hazard" => Some(Trigger::Hazard),
            "coin" => Some(Trigger::Coin),
            "jump_pad" => Some(Trigger::JumpPad),
            _ => None,
        };
        let hazard = trigger == Some(Trigger::Hazard);
        let material = self.material.as_deref().unwrap_or("plastic");
        let surface = Surface::new(
            material,
            self.reflectance.unwrap_or(0.).clamp(0., 1.),
            hazard,
        );
        Some(Block {
            id: self.id.unwrap_or_else(|| format!("part_{index}")),
            name: self.name.unwrap_or(self.kind),
            visible: self.visible != Some(false),
            can_touch: self.can_touch != Some(false),
            trigger,
            dynamic: self.anchored == Some(false)
                && !matches!(shape, Shape::Terrain(_) | Shape::Spawn | Shape::Ramp)
                && trigger.is_none(),
            remote_body: false,
            offset: Vec3::ZERO,
            animated: transform,
            bones: Default::default(),
            model_animation: self.model_animation.filter(|&i| i < 128),
            transform,
            shape,
            opacity: surface.opacity * (1. - self.transparency.unwrap_or(0.).clamp(0., 1.)),
            surface,
            cast_shadow: self.cast_shadow.unwrap_or(true),
            color: color(
                self.color.as_deref(),
                [99. / 255., 102. / 255., 241. / 255.],
            ),
            bounds_origin: (position - half, position + half),
            min: position - half,
            max: position + half,
            solid: self.can_collide.unwrap_or(true) && trigger.is_none(),
            hazard,
            friction: self
                .friction
                .unwrap_or_else(|| material::friction(material))
                .clamp(0., 2.),
            restitution: self.elasticity.unwrap_or(0.1).clamp(0., 1.),
        })
    }

    pub(super) fn shape(&mut self, cells: &mut usize) -> Option<Shape> {
        if let Some(mesh) = self.csg_mesh.take() {
            return (mesh.positions.len() >= 9
                && mesh.positions.len().is_multiple_of(9)
                && mesh.positions.iter().all(|v| v.is_finite())
                && mesh.normals.iter().all(|v| v.is_finite()))
            .then_some(Shape::Csg(mesh));
        }
        Some(match self.kind.as_str() {
            "block" | "platform" | "hazard" => Shape::Box,
            "spawn" => Shape::Spawn,
            "coin" => Shape::Coin,
            "sphere" => Shape::Sphere,
            "cylinder" => Shape::Cylinder,
            "ramp" => Shape::Ramp,
            "corner_wedge" => Shape::CornerWedge,
            "truss" => Shape::Truss,
            "jump_pad" => Shape::JumpPad,
            "seat" | "vehicle_seat" => Shape::Seat {
                vehicle: self.kind == "vehicle_seat",
            },
            "terrain" => Shape::Terrain(self.terrain.take()?.decode(cells)?),
            "model" => Shape::Model(
                self.asset_url
                    .take()
                    .filter(|u| !u.is_empty())
                    .or_else(|| self.asset_access_id.take())?,
            ),
            _ => return None,
        })
    }
}
