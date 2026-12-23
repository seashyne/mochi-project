use super::theme::Palette;
use eframe::egui::{self, Align2, Color32, Context, Image, Rect, TextureHandle, Ui, Vec2};

const SKY: &[u8] = include_bytes!("../../../../mochi/public/landing/hero-valley.jpg");
const AVATAR: &[u8] = include_bytes!("../../../../mochi/public/landing/explorer-wave.webp");

pub struct Art {
    valley: Option<TextureHandle>,
    explorer: Option<TextureHandle>,
}

fn texture(ctx: &Context, name: &str, bytes: &[u8]) -> Option<TextureHandle> {
    let mut pixels = image::load_from_memory(bytes)
        .ok()?
        .thumbnail(1536, 1536)
        .into_rgba8();
    if name == "portal valley" {
        let width = pixels.width() as f32;
        for (x, _, pixel) in pixels.enumerate_pixels_mut() {
            let blend = 0.76 * (1.0 - x as f32 / width).powf(1.9) + 0.19;
            for (channel, overlay) in pixel.0[..3].iter_mut().zip([25.0, 20.0, 82.0]) {
                *channel = ((*channel as f32) * (1.0 - blend) + overlay * blend) as u8;
            }
        }
    }
    let size = [pixels.width() as usize, pixels.height() as usize];
    let img = egui::ColorImage::from_rgba_unmultiplied(size, pixels.as_raw());
    Some(ctx.load_texture(name, img, egui::TextureOptions::LINEAR))
}

impl Art {
    pub fn load(ctx: &Context) -> Self {
        Self {
            valley: texture(ctx, "portal valley", SKY),
            explorer: texture(ctx, "portal explorer", AVATAR),
        }
    }

    pub(super) fn login_background(&self, ui: &Ui, light: bool, art: Option<Rect>) {
        let screen = ui.max_rect();
        let p = ui.painter();
        p.rect_filled(screen, 0., Color32::from_rgb(32, 40, 90));
        if let Some(valley) = &self.valley {
            let source = valley.resolution_vec2();
            let factor = (screen.width() / source.x).max(screen.height() / source.y);
            let uv =
                Rect::from_center_size(egui::pos2(0.5, 0.5), screen.size() / (source * factor));
            p.image(valley.id(), screen, uv, Color32::WHITE);
        }
        // A single quad shades the whole window without rendering a second scene.
        let tint = |alpha| Color32::from_rgba_unmultiplied(12, 16, 54, alpha);
        let mut wash = egui::Mesh::default();
        let top = if light { 40 } else { 108 };
        let bottom = if light { 110 } else { 206 };
        wash.colored_vertex(screen.left_top(), tint(top));
        wash.colored_vertex(screen.right_top(), tint(top + 25));
        wash.colored_vertex(screen.right_bottom(), tint(bottom));
        wash.colored_vertex(screen.left_bottom(), tint(bottom));
        wash.add_triangle(0, 1, 2);
        wash.add_triangle(0, 2, 3);
        p.add(wash);
        let Some(rect) = art else { return };
        let headline = rect.height() >= 440. && rect.width() >= 345.;
        let size = (rect.height() - if headline { 108. } else { 4. })
            .min(rect.width() * 0.89)
            .min(525.);
        let center = rect.center() - egui::vec2(0., if headline { 51. } else { 0. });
        let p = ui.painter().with_clip_rect(rect.intersect(ui.clip_rect()));
        for (scale, alpha) in [(0.42, 28), (0.49, 45)] {
            p.circle(
                center,
                size * scale,
                Color32::from_white_alpha(7),
                egui::Stroke::new(1., Color32::from_white_alpha(alpha)),
            );
        }
        for (x, y, r) in [
            (-0.42, -0.27, 7.),
            (0.31, -0.39, 5.),
            (0.43, 0.17, 6.),
            (-0.35, 0.34, 4.),
        ] {
            let point = center + size * egui::vec2(x, y);
            let points = (0..8)
                .map(|i| {
                    point
                        + Vec2::angled(i as f32 * std::f32::consts::FRAC_PI_4)
                            * r
                            * if i % 2 == 0 { 1. } else { 0.26 }
                })
                .collect();
            p.add(egui::Shape::convex_polygon(
                points,
                Color32::from_white_alpha(208),
                egui::Stroke::NONE,
            ));
        }
        if let Some(art) = &self.explorer {
            let dims = egui::vec2(
                size * art.resolution_vec2().x / art.resolution_vec2().y,
                size,
            );
            Image::new(art)
                .fit_to_exact_size(dims)
                .paint_at(ui, Rect::from_center_size(center, dims));
        }
        if headline {
            let pos = center + egui::vec2(0., size * 0.5 + 36.);
            let text = crate::app::language::lang(ui).hero();
            let font = super::typography::font((rect.width() * 0.073).min(42.));
            p.text(
                pos + egui::vec2(0., 3.),
                Align2::CENTER_CENTER,
                text,
                font.clone(),
                Color32::from_black_alpha(105),
            );
            p.text(pos, Align2::CENTER_CENTER, text, font, Color32::WHITE);
        }
    }

    pub fn hero(&self, ui: &mut Ui, compact: bool, signed_in: bool) -> bool {
        let height = if compact { 190.0 } else { 250.0 };
        let (rect, _) = ui.allocate_exact_size(
            egui::vec2(ui.available_width(), height),
            egui::Sense::hover(),
        );
        ui.painter()
            .rect_filled(rect, 18.0, Color32::from_rgb(44, 39, 106));
        if let Some(valley) = &self.valley {
            cover(ui, rect, valley, 18.0, Color32::WHITE);
        }
        if let Some(explorer) = &self.explorer {
            let tall = if compact {
                171.0_f32.min(rect.width() * 0.46)
            } else {
                227.0
            };
            let wide = tall * explorer.resolution_vec2().x / explorer.resolution_vec2().y;
            let avatar = Rect::from_min_size(
                egui::pos2(
                    rect.right() - wide - if compact { 10.0 } else { 35.0 },
                    rect.bottom() - tall - 9.0,
                ),
                egui::vec2(wide, tall),
            );
            ui.place(
                avatar,
                Image::new(explorer).fit_to_exact_size(avatar.size()),
            );
        }
        let x = rect.left() + if compact { 16.0 } else { 30.0 };
        let font = if rect.width() < 590.0 { 25.0 } else { 40.0 };
        let l = crate::app::language::lang(ui);
        let title = if rect.width() < 590.0 {
            l.hero_short()
        } else {
            l.hero()
        };
        ui.painter().text(
            egui::pos2(x, rect.top() + if compact { 34.0 } else { 61.0 }),
            Align2::LEFT_TOP,
            title,
            super::typography::font(font),
            Color32::WHITE,
        );
        let button =
            Rect::from_min_size(egui::pos2(x, rect.bottom() - 62.0), egui::vec2(149.0, 42.0));
        ui.place(
            button,
            egui::Button::new(
                super::typography::title(if signed_in { l.worlds() } else { l.sign_up() }, 15.)
                    .color(Color32::from_rgb(30, 27, 72)),
            )
            .fill(Color32::WHITE)
            .corner_radius(10.0),
        )
        .clicked()
    }
}

pub fn cover(ui: &mut Ui, rect: Rect, texture: &TextureHandle, radius: f32, tint: Color32) {
    let source = texture.resolution_vec2();
    let factor = (rect.width() / source.x).max(rect.height() / source.y);
    let uv = Rect::from_center_size(egui::pos2(0.5, 0.5), rect.size() / (source * factor));
    ui.place(
        rect,
        Image::new(texture)
            .fit_to_exact_size(rect.size())
            .uv(uv)
            .maintain_aspect_ratio(false)
            .corner_radius(radius)
            .tint(tint),
    );
}

pub fn controller(ui: &Ui, center: egui::Pos2, size: f32, theme: &Palette) {
    let line = egui::Stroke::new(2.0, theme.accent);
    let body = Rect::from_center_size(center, egui::vec2(size, size * 0.57));
    ui.painter()
        .rect_stroke(body, 7.0, line, egui::StrokeKind::Inside);
    let dpad = center - egui::vec2(size * 0.24, 0.0);
    ui.painter()
        .line_segment([dpad - Vec2::X * 4.0, dpad + Vec2::X * 4.0], line);
    ui.painter()
        .line_segment([dpad - Vec2::Y * 4.0, dpad + Vec2::Y * 4.0], line);
    ui.painter()
        .circle_filled(center + egui::vec2(size * 0.21, -3.0), 2.0, theme.accent);
    ui.painter()
        .circle_filled(center + egui::vec2(size * 0.30, 3.0), 2.0, theme.accent);
}
