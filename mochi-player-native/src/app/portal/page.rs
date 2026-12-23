#[derive(Clone, Copy, PartialEq, Eq, Debug, Hash)]
pub(super) enum Page {
    Home,
    Explore,
    Players,
    Account,
    Avatar,
    Trade,
    TopUp,
    Plus,
    Friends,
    Messages,
    Market,
    Groups,
    News,
    Inventory,
    Wallet,
    Themes,
    More,
    Settings,
}

impl Page {
    pub(super) fn requires_account(self) -> bool {
        matches!(
            self,
            Self::Friends
                | Self::Messages
                | Self::Inventory
                | Self::Wallet
                | Self::Avatar
                | Self::Trade
        )
    }

    pub(super) fn label(self, l: crate::app::language::Language) -> &'static str {
        match self {
            Self::Players => l.players(),
            Self::Home => l.home(),
            Self::Explore => l.explore(),
            Self::Avatar => l.avatar(),
            Self::Trade => l.trade(),
            Self::TopUp => l.top_up(),
            Self::Plus => "Plus",
            Self::Account => l.account(),
            Self::Friends => l.friends(),
            Self::Messages => l.messages(),
            Self::Market => l.market(),
            Self::Groups => l.communities(),
            Self::News => l.news(),
            Self::Inventory => l.inventory(),
            Self::Wallet => l.wallet(),
            Self::Themes => l.themes(),
            Self::More => l.more(),
            Self::Settings => l.settings(),
        }
    }
}

pub(super) const NAV: &[Page] = &[
    Page::Home,
    Page::Explore,
    Page::Avatar,
    Page::Market,
    Page::Friends,
    Page::Messages,
    Page::Players,
    Page::More,
];
pub(super) const COMPACT_NAV: &[Page] = &[
    Page::Home,
    Page::Explore,
    Page::Friends,
    Page::Messages,
    Page::More,
];

pub(super) fn groups(l: crate::app::language::Language) -> [(&'static str, &'static [Page]); 4] {
    [
        (
            l.my_account(),
            &[Page::Account, Page::Avatar, Page::Settings],
        ),
        (
            l.community(),
            &[
                Page::Players,
                Page::Friends,
                Page::Messages,
                Page::Groups,
                Page::News,
            ],
        ),
        (
            l.collection(),
            &[Page::Market, Page::Inventory, Page::Themes, Page::Trade],
        ),
        (l.payments(), &[Page::Wallet, Page::TopUp, Page::Plus]),
    ]
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::app::language::Language;
    use std::collections::HashSet;

    #[test]
    fn both_layouts_reach_every_page_and_put_messages_on_the_main_bar() {
        for language in Language::ALL {
            for nav in [NAV, COMPACT_NAV] {
                let mut pages: HashSet<_> = nav.iter().copied().collect();
                assert_eq!(pages.len(), nav.len());
                assert!(pages.contains(&Page::Messages));
                for (heading, group) in groups(language) {
                    assert!(!heading.is_empty());
                    pages.extend(group.iter().copied());
                }
                assert_eq!(pages.len(), 18);
                assert!(pages.iter().all(|page| !page.label(language).is_empty()));
            }
        }
        assert!(!Page::Players.requires_account());
        assert!(Page::Friends.requires_account());
        assert!(Page::Messages.requires_account());
    }
}
