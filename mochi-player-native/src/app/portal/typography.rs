use eframe::egui::{Context, FontData, FontDefinitions, FontFamily, FontId, RichText};

pub(super) fn font(size: f32) -> FontId {
    FontId::new(size, FontFamily::Name("semibold".into()))
}
pub(in crate::app) fn title(text: impl Into<String>, size: f32) -> RichText {
    RichText::new(text).font(font(size))
}

// The two semibold faces are decompressed from the web Player's 600 WOFF2 subsets.
pub(super) fn install(ctx: &Context) {
    let mut fonts = FontDefinitions::default();
    let mut strong = vec![];
    for (name, bytes) in [
        (
            "Plex Latin 600",
            include_bytes!("../../../assets/IBMPlexSansThai-SemiBold-latin.ttf").as_slice(),
        ),
        (
            "Plex Thai 600",
            include_bytes!("../../../assets/IBMPlexSansThai-SemiBold-thai.ttf").as_slice(),
        ),
    ] {
        fonts
            .font_data
            .insert(name.into(), FontData::from_static(bytes).into());
        strong.push(name.into());
    }
    fonts.font_data.insert(
        "Plex".into(),
        FontData::from_static(include_bytes!(
            "../../../assets/IBMPlexSansThai-Regular.ttf"
        ))
        .into(),
    );
    fonts
        .families
        .entry(FontFamily::Proportional)
        .or_default()
        .insert(0, "Plex".into());
    // Read only local system fonts. Never download fonts or block on a network call.
    if let Some(font) = system_cjk() {
        fonts.font_data.insert("System CJK".into(), font.into());
        fonts
            .families
            .entry(FontFamily::Proportional)
            .or_default()
            .push("System CJK".into());
    }
    strong.extend(fonts.families[&FontFamily::Proportional].iter().cloned());
    fonts
        .families
        .insert(FontFamily::Name("semibold".into()), strong);
    ctx.set_fonts(fonts);
}

fn system_cjk() -> Option<FontData> {
    #[cfg(target_os = "windows")]
    let paths = [
        "C:/Windows/Fonts/msyh.ttc",
        "C:/Windows/Fonts/YuGothM.ttc",
        "C:/Windows/Fonts/meiryo.ttc",
        "C:/Windows/Fonts/simsun.ttc",
    ];
    #[cfg(target_os = "android")]
    let paths = [
        "/system/fonts/NotoSansCJK-Regular.ttc",
        "/system/fonts/DroidSansFallback.ttf",
    ];
    #[cfg(not(any(target_os = "windows", target_os = "android")))]
    let paths = [
        "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
        "/usr/share/fonts/truetype/droid/DroidSansFallbackFull.ttf",
        "/System/Library/Fonts/ヒラギノ角ゴシック W3.ttc",
    ];
    paths
        .iter()
        .find_map(|path| std::fs::read(path).ok().map(FontData::from_owned))
}
