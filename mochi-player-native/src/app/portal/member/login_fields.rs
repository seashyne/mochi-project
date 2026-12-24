use crate::app::{
    language::lang,
    portal::{motion, typography::title, Palette},
};
use eframe::egui::{self, Rect, Response, Sense, Stroke, StrokeKind, TextEdit, Ui};
pub(super) fn submitted(ui: &Ui, response: &Response) -> bool {
    response.lost_focus() && ui.input(|i| i.key_pressed(egui::Key::Enter))
}

pub(super) fn field(
    ui: &mut Ui,
    theme: &Palette,
    caption: &str,
    value: &mut String,
    mut eye: Option<&mut bool>,
    tight: bool,
) -> Response {
    if !tight {
        ui.label(title(caption, 14.));
    }
    let (rect, _) = ui.allocate_exact_size(egui::vec2(ui.available_width(), 48.), Sense::hover());
    let secret = eye.is_some();
    let edit = Rect::from_min_max(
        rect.min + egui::vec2(42., 4.),
        rect.max - egui::vec2(if secret { 43. } else { 12. }, 4.),
    );
    ui.painter().rect_filled(rect, 12., theme.rail);
    let response = ui.place(
        edit,
        TextEdit::singleline(value)
            .id(egui::Id::unique(("login-field", secret)))
            .hint_text(if tight { caption } else { "" })
            .frame(egui::Frame::NONE)
            .align(egui::Align2::LEFT_CENTER)
            .char_limit(if secret { 256 } else { 254 })
            .password(eye.as_ref().is_some_and(|show| !**show))
            .desired_width(edit.width()),
    );
    if response.has_focus() && !ui.clip_rect().contains_rect(rect) {
        response.scroll_to_me_animation(
            Some(egui::Align::Center),
            egui::style::ScrollAnimation::none(),
        );
    }
    let focus = motion::state(&response, "focus", response.has_focus());
    let color = theme.quiet.lerp_to_gamma(theme.accent, focus);
    let p = ui.painter();
    p.rect_stroke(
        rect,
        12.,
        Stroke::new(1. + focus, theme.stroke.lerp_to_gamma(theme.accent, focus)),
        StrokeKind::Inside,
    );
    let center = rect.left_center() + egui::vec2(21., 0.);
    let stroke = Stroke::new(1.55, color);
    if let Some(show) = eye.take() {
        p.rect_stroke(
            Rect::from_center_size(center + egui::vec2(0., 3.), egui::vec2(14., 10.)),
            3.,
            stroke,
            StrokeKind::Middle,
        );
        p.line(
            vec![
                center + egui::vec2(-4., -2.),
                center + egui::vec2(-4., -6.),
                center + egui::vec2(-2., -8.),
                center + egui::vec2(2., -8.),
                center + egui::vec2(4., -6.),
                center + egui::vec2(4., -2.),
            ],
            stroke,
        );
        p.circle_filled(center + egui::vec2(0., 3.), 1.5, color);
        let c = rect.right_center() - egui::vec2(22., 0.);
        let r = ui.interact(
            Rect::from_center_size(c, egui::Vec2::splat(42.)),
            ui.make_persistent_id("reveal"),
            Sense::click(),
        );
        let hint = if *show {
            lang(ui).hide_password()
        } else {
            lang(ui).show_password()
        };
        r.widget_info(|| egui::WidgetInfo::labeled(egui::Role::Button, true, hint));
        let line = Stroke::new(1.6, color.lerp_to_gamma(theme.text, motion::hover(&r)));
        let points = (0..=32)
            .map(|i| {
                let a = i as f32 * std::f32::consts::TAU / 32.;
                c + egui::vec2(9. * a.cos(), 5.8 * a.sin() * a.sin().abs())
            })
            .collect();
        p.line(points, line);
        p.circle_stroke(c, 2.2, line);
        if *show {
            p.line_segment([c - egui::vec2(8., 8.), c + egui::vec2(8., 8.)], line);
        }
        if r.on_hover_text(hint)
            .on_hover_cursor(egui::CursorIcon::PointingHand)
            .clicked()
        {
            *show = !*show;
        }
    } else {
        crate::app::portal::navigation::icon(ui, center, super::Page::Account, stroke);
    }
    response
}

pub(super) fn field_secret(
    ui: &mut Ui,
    theme: &Palette,
    caption: &str,
    value: &mut String,
    tight: bool,
) -> Response {
    if !tight {
        ui.label(title(caption, 14.));
    }
    ui.add_sized(
        [ui.available_width(), 46.],
        TextEdit::singleline(value)
            .id(egui::Id::unique("login-otp"))
            .hint_text(if tight { caption } else { "" })
            .char_limit(10)
            .password(true)
            .background_color(theme.rail),
    )
}

pub(super) fn primary(ui: &mut Ui, theme: &Palette, caption: &str, ready: bool) -> bool {
    let (rect, _) = ui.allocate_exact_size(egui::vec2(ui.available_width(), 49.), Sense::hover());
    let enabled = ready && ui.is_enabled();
    let r = ui.interact(
        rect,
        ui.make_persistent_id(("primary", caption)),
        if enabled {
            Sense::click()
        } else {
            Sense::hover()
        },
    );
    r.widget_info(|| egui::WidgetInfo::labeled(egui::Role::Button, enabled, caption));
    let hover = motion::hover(&r) * f32::from(enabled);
    let press = motion::press(&r) * f32::from(enabled);
    let fill = theme.accent.lerp_to_gamma(
        if theme.ink == egui::Color32::WHITE {
            egui::Color32::BLACK
        } else {
            egui::Color32::WHITE
        },
        0.14 * hover,
    );
    let p = ui.painter();
    p.rect_filled(
        rect.shrink(1.7 * press),
        13.,
        if enabled {
            fill
        } else {
            theme.card.lerp_to_gamma(fill, 0.7)
        },
    );
    let center = rect.center();
    let text = p.text(
        center - egui::vec2(12., 0.),
        egui::Align2::CENTER_CENTER,
        caption,
        crate::app::portal::typography::font(16.),
        theme.ink,
    );
    let end = text.right_center() + egui::vec2(22. + hover * 3., 0.);
    let stroke = Stroke::new(1.9, theme.ink);
    p.line_segment([end - egui::vec2(13., 0.), end], stroke);
    p.line(
        vec![end - egui::vec2(5., 5.), end, end + egui::vec2(-5., 5.)],
        stroke,
    );
    if r.has_focus() {
        p.rect_stroke(
            rect.expand(3.),
            15.,
            Stroke::new(1.5, theme.accent),
            StrokeKind::Outside,
        );
    }
    enabled && r.on_hover_cursor(egui::CursorIcon::PointingHand).clicked()
}
