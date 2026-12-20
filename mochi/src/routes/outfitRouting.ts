// Outfit Studio route helpers. The studio is a sub-view of the avatar tab, so
// it gets its own linkable pathname (refresh-safe, shareable) without adding a
// top-level navigation tab. `getNavTabFromPathname` maps this path to 'avatar'.

export const OUTFIT_STUDIO_PATH = '/avatar/outfits';
/** Fired so an already-mounted AvatarPage can switch to the studio sub-view. */
export const OPEN_OUTFIT_EVENT = 'mochi:open-outfit-studio';

export function isOutfitStudioPathname(pathname: string): boolean {
  return pathname.trim().replace(/\/+$/, '') === OUTFIT_STUDIO_PATH;
}

/** Entry point used by the shop and the avatar picker to reach the studio. */
export function openOutfitStudio(navigateToAvatar: () => void): void {
  if (typeof window !== 'undefined') {
    if (window.location.pathname !== OUTFIT_STUDIO_PATH) {
      window.history.pushState({}, '', OUTFIT_STUDIO_PATH);
    }
    window.dispatchEvent(new Event(OPEN_OUTFIT_EVENT));
  }
  navigateToAvatar();
}
