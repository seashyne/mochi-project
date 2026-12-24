use super::{motion, typography, Page, Palette};
use crate::app::language::lang;
use eframe::egui::{
    self, Align2, Pos2, Rect, Role, Sense, Shape, Stroke, StrokeKind, Ui, WidgetInfo,
};

pub fn item(ui: &Ui, rect: Rect, page: Page, active: bool, compact: bool, theme: &Palette) -> bool {
    let label = page.label(lang(ui));
    let response = ui.interact(
        rect,
        ui.make_persistent_id(("nav", page, rect.height() as u32)),
        Sense::click(),
    );
    response.widget_info(|| WidgetInfo::selected(Role::Button, true, active, label));
    let painter = ui.painter();
    let selection = motion::state(&response, "active", active);
    let hover = motion::hover(&response);
    let press = motion::press(&response);
    let color = theme
        .quiet
        .lerp_to_gamma(theme.text, hover)
        .lerp_to_gamma(theme.ink, selection);
    let rect = rect.shrink(1.6 * press);
    let fill = theme.raised.lerp_to_gamma(theme.accent, selection);
    painter.rect_filled(rect, 13., fill.gamma_multiply(hover.max(selection)));
    if response.has_focus() {
        painter.rect_stroke(
            rect.expand(2.0),
            10.0,
            Stroke::new(1.5, theme.accent),
            StrokeKind::Outside,
        );
    }
    if compact {
        icon(
            ui,
            rect.center_top() + egui::vec2(0.0, 14.0 - hover * 1.5),
            page,
            Stroke::new(1.5, color),
        );
        painter.text(
            rect.center_bottom() - egui::vec2(0.0, 4.0),
            Align2::CENTER_BOTTOM,
            label,
            typography::font(if rect.width() < 62. { 10.5 } else { 12. }),
            color,
        );
    } else {
        icon(
            ui,
            rect.left_center() + egui::vec2(21.0 + hover * 2., 0.0),
            page,
            Stroke::new(1.6, color),
        );
        painter.text(
            rect.left_center() + egui::vec2(42.0 + hover * 2., 0.0),
            Align2::LEFT_CENTER,
            label,
            typography::font(15.),
            color,
        );
    }
    response
        .on_hover_cursor(egui::CursorIcon::PointingHand)
        .clicked()
}

pub(super) fn icon(ui: &Ui, center: Pos2, page: Page, stroke: Stroke) {
    let painter = ui.painter();
    let path = |points: &[(f32, f32)]| {
        Shape::line(
            points
                .iter()
                .map(|&(x, y)| center + egui::vec2(x, y))
                .collect(),
            stroke,
        )
    };
    match page {
        Page::Home => {
            painter.add(path(&[(-8.0, -1.0), (0.0, -8.0), (8.0, -1.0)]));
            painter.add(path(&[
                (-6.0, -2.0),
                (-6.0, 7.0),
                (-2.0, 7.0),
                (-2.0, 2.0),
                (2.0, 2.0),
                (2.0, 7.0),
                (6.0, 7.0),
                (6.0, -2.0),
            ]));
        }
        Page::Explore => {
            painter.circle_stroke(center, 8.0, stroke);
            painter.add(path(&[
                (4.0, -4.0),
                (1.0, 1.0),
                (-4.0, 4.0),
                (-1.0, -1.0),
                (4.0, -4.0),
            ]));
        }
        Page::Avatar => {
            painter.add(path(&[
                (-3., -7.),
                (-9., -4.),
                (-7., 0.),
                (-5., -1.),
                (-5., 7.),
                (5., 7.),
                (5., -1.),
                (7., 0.),
                (9., -4.),
                (3., -7.),
                (1., -4.),
                (-1., -4.),
                (-3., -7.),
            ]));
        }
        Page::Trade => {
            painter.add(path(&[(-8., -4.), (8., -4.), (4., -8.)]));
            painter.add(path(&[(8., 4.), (-8., 4.), (-4., 8.)]));
        }
        Page::TopUp | Page::Plus => {
            if page == Page::TopUp {
                painter.circle_stroke(center, 8., stroke);
            } else {
                painter.add(path(&[
                    (0., -9.),
                    (3., -3.),
                    (9., 0.),
                    (3., 3.),
                    (0., 9.),
                    (-3., 3.),
                    (-9., 0.),
                    (-3., -3.),
                    (0., -9.),
                ]));
            }
            painter.add(path(&[(-4., 0.), (4., 0.)]));
            painter.add(path(&[(0., -4.), (0., 4.)]));
        }
        Page::More => {
            for x in [-4.5, 4.5] {
                for y in [-4.5, 4.5] {
                    painter.rect_stroke(
                        Rect::from_center_size(center + egui::vec2(x, y), egui::Vec2::splat(6.4)),
                        2.,
                        stroke,
                        StrokeKind::Middle,
                    );
                }
            }
        }
        Page::Players => {
            painter.circle_stroke(center - egui::vec2(2., 2.), 5.8, stroke);
            painter.add(path(&[(2., 2.), (8., 8.)]));
        }
        Page::Account | Page::Friends => {
            let x = if page == Page::Friends { -2.0 } else { 0.0 };
            painter.circle_stroke(center + egui::vec2(x, -4.0), 3.2, stroke);
            painter.add(path(&[
                (x - 6., 7.),
                (x - 6., 4.),
                (x - 3., 2.),
                (x + 3., 2.),
                (x + 6., 4.),
                (x + 6., 7.),
            ]));
            if page == Page::Friends {
                painter.add(path(&[(4., -7.), (6., -5.), (6., -3.), (4., -1.)]));
                painter.add(path(&[(6., 1.), (8., 3.), (8., 7.)]));
            }
        }
        Page::Messages => {
            painter.add(path(&[
                (-8., -6.),
                (8., -6.),
                (8., 4.),
                (-1., 4.),
                (-6., 8.),
                (-6., 4.),
                (-8., 4.),
                (-8., -6.),
            ]));
            painter.add(path(&[(-4., -1.), (4., -1.)]));
        }
        Page::Groups => {
            painter.circle_stroke(center, 8., stroke);
            painter.add(path(&[(-8., 0.), (8., 0.)]));
            painter.add(path(&[
                (0., -8.),
                (-3., -4.),
                (-3., 4.),
                (0., 8.),
                (3., 4.),
                (3., -4.),
                (0., -8.),
            ]));
        }
        Page::Market | Page::Inventory => {
            painter.add(path(&[
                (-7., -4.),
                (7., -4.),
                (8., 7.),
                (-8., 7.),
                (-7., -4.),
            ]));
            if page == Page::Market {
                painter.add(path(&[
                    (-3., -2.),
                    (-3., -6.),
                    (-1., -8.),
                    (1., -8.),
                    (3., -6.),
                    (3., -2.),
                ]));
            } else {
                painter.add(path(&[(-7., -4.), (-5., -7.), (5., -7.), (7., -4.)]));
                painter.add(path(&[(-3., 0.), (3., 0.)]));
            }
        }
        Page::Wallet | Page::News => {
            painter.rect_stroke(
                Rect::from_center_size(center, egui::vec2(16., 13.)),
                2.,
                stroke,
                StrokeKind::Middle,
            );
            if page == Page::News {
                for y in [-3., 0., 3.] {
                    painter.add(path(&[(-5., y), (5., y)]));
                }
            } else {
                painter.add(path(&[(8., -2.), (2., -2.), (2., 2.), (8., 2.)]));
            }
        }
        Page::Themes => {
            painter.circle_stroke(center, 8., stroke);
            for (x, y) in [(-4., 0.), (0., -4.), (4., 0.)] {
                painter.circle_filled(center + egui::vec2(x, y), 1.5, stroke.color);
            }
        }
        Page::Settings => {
            for (y, x) in [(-5.0, 2.0), (0.0, -3.0), (5.0, 2.0)] {
                let knob = center + egui::vec2(x, y);
                painter.add(path(&[(-8.0, y), (x - 2.0, y)]));
                painter.add(path(&[(x + 2.0, y), (8.0, y)]));
                painter.circle_stroke(knob, 2.0, stroke);
            }
        }
    }
}
