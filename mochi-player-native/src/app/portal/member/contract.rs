use crate::api::{account, avatar, commerce, community, payments, social};
use social::FriendAction;

#[test]
#[ignore = "Requires the native_portal integration runner and migrated local Worker"]
fn migrated_worker() {
    let password = "local-only-password";
    let a = account::register("native_a", password).unwrap();
    let b = account::register("native_b", password).unwrap();
    account::logout(&a.token).unwrap();
    let a = account::login("native_a", password).unwrap();
    assert_eq!(
        account::rename(&a.token, "Traveler").unwrap().name(),
        "Traveler"
    );
    assert_eq!(account::profile("native_a").unwrap().user.id, a.user.id);
    assert!(social::search(&a.token, "native_b")
        .unwrap()
        .iter()
        .any(|u| u.id == b.user.id));
    social::friend_action(&a.token, FriendAction::Request(b.user.id.clone())).unwrap();
    let pending = social::friends(&b.token).unwrap();
    assert!(pending.friends.is_empty());
    let invite = pending.requests.unwrap().remove(0);
    assert!(invite.direction == social::Direction::Incoming);
    social::friend_action(&b.token, FriendAction::Accept(invite.id)).unwrap();
    assert_eq!(social::friends(&a.token).unwrap().friends[0].id, b.user.id);
    social::send_message(&a.token, &b.user.id, "hello").unwrap();
    assert_eq!(
        social::inbox(&b.token).unwrap()[0].messages[0].body,
        "hello"
    );
    social::mark_read(&b.token, &a.user.id).unwrap();
    social::friend_action(&a.token, FriendAction::Remove(b.user.id.clone())).unwrap();
    assert!(social::friends(&b.token).unwrap().friends.is_empty());
    community::create(&a.token, "Native players", "Test group").unwrap();
    let group = community::groups(Some(&a.token))
        .unwrap()
        .into_iter()
        .find(|g| g.name == "Native players")
        .unwrap();
    community::toggle_group(&b.token, &group.id).unwrap();
    assert!(community::groups(Some(&b.token))
        .unwrap()
        .iter()
        .any(|g| g.id == group.id && g.joined));
    for post in community::news(Some(&a.token)).unwrap().iter().take(1) {
        community::mark_news_read(&a.token, &post.id).unwrap();
    }
    avatar::current(&a.token).unwrap();
    avatar::assets().unwrap();
    let mut fields = avatar::Fields::new();
    fields.insert("headColor".into(), "#ffeeca".into());
    avatar::save(&a.token, fields).unwrap();
    assert_eq!(avatar::current(&a.token).unwrap()["headColor"], "#ffeeca");
    commerce::wallet(&a.token).unwrap();
    let item = commerce::marketplace(None)
        .unwrap()
        .into_iter()
        .find(|i| i.price == 0)
        .expect("Free item in the local test database");
    commerce::buy(&a.token, &item.id).unwrap();
    commerce::ledger(&a.token).unwrap();
    assert!(commerce::inventory(&a.token)
        .unwrap()
        .iter()
        .any(|i| i.item_id == item.id && i.item.is_some()));
    commerce::offer(&a.token, &item.id, &b.user.username, "withdraw").unwrap();
    let first = commerce::trades(&a.token).unwrap().remove(0);
    commerce::respond(&a.token, &first.id, false).unwrap();
    assert!(commerce::trades(&b.token)
        .unwrap()
        .iter()
        .any(|o| o.id == first.id && o.status == "cancelled"));
    commerce::offer(&a.token, &item.id, &b.user.username, "hello").unwrap();
    let offer = commerce::trades(&b.token)
        .unwrap()
        .into_iter()
        .find(|o| o.status == "open")
        .unwrap();
    assert!(offer.is_incoming);
    commerce::respond(&b.token, &offer.id, true).unwrap();
    assert!(commerce::inventory(&b.token)
        .unwrap()
        .iter()
        .any(|i| i.item_id == item.id));
    payments::packs().unwrap();
    payments::plan().unwrap();
    payments::plus(&a.token).unwrap();
    payments::orders(&a.token).unwrap();
    let second = account::login("native_a", password).unwrap();
    let devices = account::devices(&a.token).unwrap();
    assert!(devices.iter().any(|device| device.is_current));
    let other = devices.iter().find(|device| !device.is_current).unwrap();
    account::sign_out_device(&a.token, &other.id).unwrap();
    assert!(social::friends(&second.token).is_err());
    account::password(&a.token, password, "changed-only-locally").unwrap();
    let token = a.token.clone();
    check_member_pages(a);
    account::logout(&token).unwrap();
    assert!(social::friends(&token).is_err());
}

fn check_member_pages(session: account::Session) {
    use super::{App, Page};
    use crate::app::{portal::Portal, preferences::Preferences, Location};
    use eframe::egui::{self, Context};
    let ctx = Context::default();
    let (preferences, sensitivity, invert_y) = Preferences::load(None);
    let mut app = App {
        #[cfg(target_os = "android")]
        android: None,
        portal: Portal::new(&ctx, None),
        catalog: Some(Ok(vec![])),
        catalog_job: std::sync::mpsc::channel().1,
        location: Location::Catalog,
        notice: None,
        preferences,
        sensitivity,
        invert_y,
        settings: false,
    };
    assert!(app.portal.login.is_some());
    app.portal.member.action = super::Resource::ready(super::Effect::Session(session));
    app.portal.poll(&ctx);
    assert!(app.portal.login.is_none());
    assert_eq!(app.portal.page, Page::Home);
    for width in [1120., 360.] {
        for page in [
            Page::Home,
            Page::Explore,
            Page::More,
            Page::Settings,
            Page::Account,
            Page::Players,
            Page::Friends,
            Page::Messages,
            Page::Groups,
            Page::News,
            Page::Avatar,
            Page::Market,
            Page::Themes,
            Page::Inventory,
            Page::Wallet,
            Page::Trade,
            Page::Plus,
            Page::TopUp,
        ] {
            app.portal.goto(page);
            let started = std::time::Instant::now();
            loop {
                app.portal.poll(&ctx);
                let mut output = ctx.run_ui(
                    egui::RawInput {
                        screen_rect: Some(egui::Rect::from_min_size(
                            egui::Pos2::ZERO,
                            egui::vec2(width, 800.),
                        )),
                        ..Default::default()
                    },
                    |ui| app.portal(ui),
                );
                output.textures_delta.clear();
                assert!(!output.shapes.is_empty());
                let m = &app.portal.member;
                assert!(
                    m.signed_in(),
                    "unexpected sign-out on {}",
                    page.label(app.preferences.language)
                );
                macro_rules! loaded {
                    ($group:ident.$field:ident) => {{
                        match m.$group.$field.cached() {
                            Some(Ok(_)) => true,
                            Some(Err(e)) => panic!(
                                "{} failed to load {}: {e}",
                                page.label(app.preferences.language),
                                stringify!($field)
                            ),
                            None => false,
                        }
                    }};
                }
                let complete = match page {
                    Page::Avatar => {
                        loaded!(outfit.saved) && loaded!(outfit.assets) && loaded!(collection.owned)
                    }
                    Page::Trade => loaded!(trade.offers),
                    Page::Wallet => loaded!(collection.wallet) && loaded!(collection.ledger),
                    Page::Messages => loaded!(social.inbox),
                    Page::Friends => loaded!(social.friends),
                    Page::Market => loaded!(collection.market),
                    Page::Inventory => loaded!(collection.owned),
                    Page::Groups => loaded!(community.groups),
                    Page::News => loaded!(community.news),
                    Page::Themes => loaded!(collection.themes),
                    Page::TopUp => loaded!(billing.packs) && loaded!(billing.orders),
                    Page::Plus => loaded!(billing.plus) && loaded!(billing.plan),
                    _ => true,
                };
                if complete {
                    break;
                }
                assert!(
                    started.elapsed().as_secs() < 8,
                    "Timed out on {}",
                    page.label(app.preferences.language)
                );
                std::thread::sleep(std::time::Duration::from_millis(10));
            }
        }
    }
}
