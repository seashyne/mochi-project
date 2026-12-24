mod chunks;
mod object;
use object::{Coordinates, Object};
mod settings;
use super::*;
use settings::Settings;
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Manifest {
    objects: Option<Vec<Object>>,
    scenes: Option<std::collections::BTreeMap<String, SceneFile>>,
    environment: Option<Environment>,
    spawn: Option<Coordinates>,
    #[serde(default)]
    experience_settings: Settings,
    #[serde(default)]
    script_code: String,
    #[serde(default)]
    animations: Vec<serde_json::Value>,
    animation_state_machine: Option<serde_json::Value>,
}

#[derive(Deserialize)]
struct SceneFile {
    #[serde(default)]
    objects: Vec<Object>,
}

impl World {
    pub fn runtime_block(value: serde_json::Value) -> Option<Block> {
        let object: Object = serde_json::from_value(value).ok()?;
        let id = object.id.as_deref()?;
        if id.is_empty()
            || id.len() > 64
            || !matches!(
                object.kind.as_str(),
                "block"
                    | "platform"
                    | "sphere"
                    | "cylinder"
                    | "ramp"
                    | "corner_wedge"
                    | "truss"
                    | "coin"
                    | "hazard"
                    | "jump_pad"
                    | "seat"
                    | "vehicle_seat"
            )
            || object.position.vector().abs().max_element() > 10_000.
            || object.scale.as_ref().is_some_and(|size| {
                size.vector().cmple(Vec3::ZERO).any() || size.vector().max_element() > 1024.
            })
        {
            return None;
        }
        object.into_block(&mut 0, 0)
    }

    pub fn from_manifest(title: String, json: &str) -> Result<Self, String> {
        let source: serde_json::Map<String, serde_json::Value> = serde_json::from_str(json)
            .map_err(|_| "This preview requires a published Studio scene manifest.".to_string())?;
        let source = chunks::hydrate(source)?;
        let mut manifest: Manifest = serde_json::from_value(serde_json::Value::Object(source))
            .map_err(|_| "This preview requires a published Studio scene manifest.".to_string())?;
        let settings = manifest.experience_settings;
        let allowed = if cfg!(target_os = "android") {
            settings.playable_devices.mobile
        } else {
            settings.playable_devices.desktop
        };
        if settings.paid_access_enabled
            || allowed == Some(false)
            || settings
                .playability
                .as_deref()
                .is_some_and(|mode| mode != "public")
        {
            return Err(
                "This preview can open only free public worlds available on this device.".into(),
            );
        }
        let first_person = settings.camera_mode.as_deref() == Some("lock_first_person");
        let objects = manifest
            .objects
            .take()
            .or_else(|| {
                let mut scenes = manifest.scenes?;
                scenes
                    .remove("scenes/main.json")
                    .or_else(|| scenes.into_values().next())
                    .map(|scene| scene.objects)
            })
            .ok_or("Missing published scene objects.")?;
        if objects.len() > 20_000 {
            return Err("This scene exceeds the native preview's 20,000 object limit.".into());
        }
        let mut blocks = Vec::new();
        let mut lights = Vec::new();
        let mut sounds = Vec::new();
        let mut joints = Vec::new();
        let mut cells = 0;
        let mut spawn = None;
        let mut skipped = 0;
        let mut scripts = Vec::new();
        let mut pending = Vec::new();
        let mut modules = Vec::new();
        if !manifest.script_code.trim().is_empty() {
            scripts.push(Script {
                part: None,
                name: "World".into(),
                source: manifest.script_code,
            });
        }
        for mut object in objects {
            let source = object
                .lua_script
                .take()
                .filter(|code| !code.trim().is_empty() && object.disabled != Some(true));
            if object.kind == "module_script"
                && modules.len() < 128
                && !object.service_id.as_deref().is_some_and(|service| {
                    matches!(
                        service,
                        "serverstorage"
                            | "server_storage"
                            | "serverscriptservice"
                            | "server_script_service"
                    )
                })
            {
                if let (Some(id), Some(source)) = (object.id, source) {
                    modules.push(super::Module {
                        name: object.name.unwrap_or_else(|| id.clone()),
                        id,
                        source,
                    });
                }
                continue;
            }
            if object.service_id.as_deref().is_some_and(|service| {
                matches!(
                    service,
                    "serverstorage" | "server_storage" | "replicatedstorage" | "replicated_storage"
                )
            }) {
                continue;
            }
            if matches!(object.kind.as_str(), "script" | "local_script") {
                if let Some(source) = source.filter(|_| object.visible != Some(false)) {
                    pending.push((
                        object.parent_id,
                        Script {
                            part: None,
                            name: object.name.unwrap_or(object.kind),
                            source,
                        },
                    ));
                }
                continue;
            }
            if object
                .service_id
                .as_deref()
                .is_some_and(|s| s != "workspace")
                || matches!(object.kind.as_str(), "folder" | "module_script")
            {
                continue;
            }
            if object.kind == "sound" {
                if sounds.len() < 128 {
                    sounds.push(crate::audio::Emitter::new(
                        object.sound.unwrap_or_default(),
                        object.position.vector(),
                    ));
                } else {
                    skipped += 1;
                }
                continue;
            }
            if object.kind == "constraint" {
                if let Some(definition) = object.constraint {
                    joints.push(definition);
                }
                continue;
            }
            // Published model groups have children stored with world-space
            // transforms. A group without an imported asset adds no geometry.
            if object.kind == "model"
                && object.asset_url.as_deref().is_none_or(str::is_empty)
                && object.asset_access_id.as_deref().is_none_or(str::is_empty)
            {
                continue;
            }
            if object.kind == "light" {
                if lights.len() < crate::render::lights::MAX_LIGHTS {
                    let angle = object
                        .rotation
                        .as_ref()
                        .map(Coordinates::vector)
                        .unwrap_or_default();
                    let rotation = Quat::from_euler(EulerRot::XYZ, angle.x, angle.y, angle.z);
                    lights.push(crate::render::lights::Light::new(
                        object.light.unwrap_or_default(),
                        object.position.vector(),
                        rotation,
                    ));
                } else {
                    skipped += 1;
                }
                continue;
            }
            let Some(mut block) = object.into_block(&mut cells, blocks.len()) else {
                skipped += 1;
                continue;
            };
            if matches!(block.shape, Shape::Spawn) && spawn.is_none() {
                spawn = Some(Vec3::new(
                    block.position().x,
                    block.max.y + 0.08,
                    block.position().z,
                ));
            }
            if let Shape::Terrain(grid) = &block.shape {
                if block.solid {
                    grid.colliders(block.transform, &mut blocks)?;
                }
                block.solid = false;
            }
            if let Some(source) = source {
                scripts.push(Script {
                    part: Some(blocks.len()),
                    name: block.name.clone(),
                    source,
                });
            }
            blocks.push(block);
        }
        if blocks.is_empty() {
            return Err("The published scene has no supported objects.".into());
        }
        let by_id: std::collections::HashMap<_, _> = blocks
            .iter()
            .enumerate()
            .filter(|(_, block)| !block.id.is_empty())
            .map(|(index, block)| (block.id.as_str(), index))
            .collect();
        for (parent, mut script) in pending {
            script.part = parent.as_deref().and_then(|id| by_id.get(id).copied());
            scripts.push(script);
        }
        if scripts
            .first()
            .is_some_and(|s| s.name == "World" && s.part.is_none())
            && scripts[1..]
                .iter()
                .any(|s| s.source.trim() == scripts[0].source.trim())
        {
            scripts.remove(0);
        }
        let spawn_found = spawn.is_some();
        let spawn = spawn
            .or_else(|| {
                manifest
                    .spawn
                    .as_ref()
                    .map(Coordinates::vector)
                    .filter(|v| v.is_finite())
            })
            .or_else(|| {
                blocks.iter().find(|b| b.solid && !b.dynamic).map(|b| {
                    let middle = (b.min + b.max) * 0.5;
                    Vec3::new(middle.x, b.max.y + 0.08, middle.z)
                })
            })
            .unwrap_or(Vec3::Y * 2.);
        let has_spawn = spawn_found || manifest.spawn.is_some();
        let min_zoom = settings.camera_min_zoom.unwrap_or(2.0).clamp(1.0, 40.0);
        Ok(Self {
            title,
            has_spawn,
            runtime_from: blocks.len(),
            runtime_revision: 0,
            animation_time: 0.,
            blocks,
            skipped,
            spawn,
            scripts,
            modules,
            sounds,
            lights,
            joints,
            clips: manifest
                .animations
                .into_iter()
                .take(128)
                .filter_map(crate::animation::Clip::parse)
                .collect(),
            model_nodes: Default::default(),
            animation_graph: manifest
                .animation_state_machine
                .and_then(|value| serde_json::from_value(value).ok()),
            environment: manifest.environment.unwrap_or_default(),
            sky_unavailable: false,
            avatar_scale: settings.avatar_scale.unwrap_or(1.).clamp(0.5, 2.),
            gravity: settings.gravity.unwrap_or(18.0).clamp(1.0, 100.0),
            walk: settings.walk_speed.unwrap_or(7.5).clamp(1.0, 60.0),
            sprint: settings.sprint_multiplier.unwrap_or(1.55).clamp(1.0, 3.0),
            jump: settings.jump_power.unwrap_or(10.5).clamp(1.0, 50.0),
            fall: settings.fall_respawn_y.unwrap_or(spawn.y - 70.0),
            min_zoom: if first_person { 0.5 } else { min_zoom },
            max_zoom: if first_person {
                0.8
            } else {
                settings
                    .camera_max_zoom
                    .unwrap_or(22.0)
                    .clamp(min_zoom, 60.0)
            },
            first_person,
            can_shift_lock: !first_person && settings.allow_shift_lock.unwrap_or(true),
        })
    }
}
