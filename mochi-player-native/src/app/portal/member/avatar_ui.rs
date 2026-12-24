use super::{controls, label, App, Effect, Resource};
use crate::api::{avatar, commerce};
use eframe::egui::{self, Ui};
use serde_json::Value;

#[derive(Default)]
pub(super) struct State {
    pub(super) saved: Resource<avatar::Fields>,
    pub(super) angle: f32,
    pub(super) assets: Resource<Vec<avatar::Asset>>,
    pub(super) edits: avatar::Fields,
}

fn rgb(value: &Value) -> Option<[u8; 3]> {
    avatar::rgb(value.as_str()?)
}

pub(super) fn preview(
    ui: &mut Ui,
    saved: &avatar::Fields,
    edits: Option<&avatar::Fields>,
    assets: &[avatar::Asset],
    angle: &mut f32,
) {
    let l = crate::app::language::lang(ui);
    let (rect, response) =
        ui.allocate_exact_size(egui::vec2(ui.available_width(), 215.), egui::Sense::drag());
    if response.dragged() {
        *angle += response.drag_delta().x * 0.017;
    }
    ui.painter()
        .rect_filled(rect, 15., ui.visuals().extreme_bg_color);
    crate::render::preview(
        ui,
        rect,
        *angle,
        &crate::render::Look::new(Some(saved), edits, assets),
    );
    ui.small(l.rotate());
}
impl App {
    pub(super) fn avatar_ui(&mut self, ui: &mut Ui) {
        let l = crate::app::language::lang(ui);
        let member = &mut self.portal.member;
        let Some(auth) = member.token() else { return };
        let busy = member.action.is_pending();
        let token = auth.clone();
        member
            .outfit
            .saved
            .ensure(ui.ctx(), move || avatar::current(&token));
        member.outfit.assets.ensure(ui.ctx(), avatar::assets);
        let token = auth.clone();
        member
            .collection
            .owned
            .ensure(ui.ctx(), move || commerce::inventory(&token));
        if controls(ui, !busy, l.reload_outfit()) {
            member.outfit.saved = Resource::default();
            member.outfit.assets = Resource::default();
            member.collection.owned = Resource::default();
            member.outfit.edits.clear();
            return;
        }
        let Some(saved) = member.outfit.saved.read(ui) else {
            return;
        };
        ui.add_space(10.);
        let assets = member
            .outfit
            .assets
            .data()
            .and_then(|r| r.as_ref().ok())
            .map(Vec::as_slice)
            .unwrap_or_default();
        preview(
            ui,
            saved,
            Some(&member.outfit.edits),
            assets,
            &mut member.outfit.angle,
        );
        label(ui, l.colors());
        ui.label(l.color_note());
        ui.add_enabled_ui(!busy, |ui| {
            egui::Grid::new("body-colors")
                .num_columns(2)
                .show(ui, |ui| {
                    for key in avatar::PARTS {
                        let Some(mut color) = member
                            .outfit
                            .edits
                            .get(key)
                            .or_else(|| saved.get(key))
                            .and_then(rgb)
                        else {
                            continue;
                        };
                        ui.label(l.part(key));
                        if ui.color_edit_button_srgb(&mut color).changed() {
                            let [r, g, b] = color;
                            member.outfit.edits.insert(
                                key.into(),
                                Value::String(format!("#{r:02x}{g:02x}{b:02x}")),
                            );
                        }
                        ui.end_row();
                    }
                });
            ui.add_space(14.);
            label(ui, l.outfit());
            if let Some(assets) = member.outfit.assets.read(ui) {
                let owned = member.collection.owned.read(ui);
                for slot in avatar::SLOTS {
                    let key = format!("{slot}Id");
                    let current = member
                        .outfit
                        .edits
                        .get(&key)
                        .or_else(|| saved.get(&key))
                        .and_then(Value::as_str);
                    let mut choice = current.map(str::to_string);
                    let name = current
                        .map(|id| {
                            assets
                                .iter()
                                .find(|item| item.id == id)
                                .map(|item| item.name.as_str())
                                .unwrap_or(id)
                        })
                        .unwrap_or(l.none());
                    ui.horizontal_wrapped(|ui| {
                        ui.add_sized([85., 32.], egui::Label::new(l.part(slot)));
                        egui::ComboBox::from_id_salt(slot)
                            .width(175.)
                            .selected_text(name)
                            .show_ui(ui, |ui| {
                                ui.selectable_value(&mut choice, None, l.none());
                                for item in assets.iter().filter(|item| item.kind == slot) {
                                    ui.selectable_value(
                                        &mut choice,
                                        Some(item.id.clone()),
                                        &item.name,
                                    );
                                }
                                for item in owned
                                    .into_iter()
                                    .flatten()
                                    .filter_map(|entry| entry.item.as_ref())
                                    .filter(|i| {
                                        i.slot == slot && !assets.iter().any(|a| a.id == i.id)
                                    })
                                {
                                    ui.selectable_value(
                                        &mut choice,
                                        Some(item.id.clone()),
                                        &item.name,
                                    );
                                }
                            });
                    });
                    if current != choice.as_deref() {
                        member
                            .outfit
                            .edits
                            .insert(key, choice.map(Value::String).unwrap_or(Value::Null));
                    }
                }
            }
        });
        ui.add_space(10.);
        ui.label(l.owner_note());
        if controls(
            ui,
            !busy && !member.outfit.edits.is_empty(),
            l.save_avatar(),
        ) {
            let changes = member.outfit.edits.clone();
            member.begin(ui.ctx(), move || {
                avatar::save(&auth, changes).map(Effect::Avatar)
            });
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn support_short_and_full_colors() {
        assert_eq!(rgb(&Value::from("#fa2")), Some([255, 170, 34]));
        assert_eq!(rgb(&Value::from("#00ff80")), Some([0, 255, 128]));
        assert_eq!(rgb(&Value::from("bad")), None);
    }
}
