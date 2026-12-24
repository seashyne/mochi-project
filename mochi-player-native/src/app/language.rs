//! ข้อความแต่ละชุดต้องมี 5 ภาษาเสมอ ถ้าคีย์ใดขาดภาษาใด Rust จะคอมไพล์ไม่ผ่าน
use eframe::egui::{Context, Id, Ui};

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub(super) enum Language {
    #[default]
    Th,
    En,
    Ja,
    Zh,
    Id,
}

pub(super) fn lang(ui: &Ui) -> Language {
    Language::current(ui.ctx())
}

impl Language {
    pub(super) const ALL: [Self; 5] = [Self::Th, Self::En, Self::Ja, Self::Zh, Self::Id];
    pub(super) fn current(ctx: &Context) -> Self {
        ctx.data(|d| d.get_temp(Id::unique("player-language")))
            .unwrap_or_default()
    }
    pub(super) fn install(self, ctx: &Context) {
        ctx.data_mut(|d| d.insert_temp(Id::unique("player-language"), self));
    }
    pub(super) fn code(self) -> &'static str {
        match self {
            Self::Th => "TH",
            Self::En => "EN",
            Self::Ja => "JA",
            Self::Zh => "ZH",
            Self::Id => "ID",
        }
    }
    pub(super) fn name(self) -> &'static str {
        match self {
            Self::Th => "ไทย",
            Self::En => "English",
            Self::Ja => "日本語",
            Self::Zh => "中文",
            Self::Id => "Indonesia",
        }
    }
}

// Static text only. Account names, IDs and content from the API never go through this table.
macro_rules! translations {
    ($($key:ident: $th:literal, $en:literal, $ja:literal, $zh:literal, $id:literal;)*) => {
        impl super::Language {
            $(pub(in crate::app) fn $key(self)->&'static str {
                match self { Self::Th=>$th,Self::En=>$en,Self::Ja=>$ja,Self::Zh=>$zh,Self::Id=>$id }
            })*
        }
    };
}

mod account;
mod game;
mod member;
mod portal;
mod shop;
mod social;
