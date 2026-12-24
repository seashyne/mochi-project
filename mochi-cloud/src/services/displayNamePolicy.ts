// Published display text (item names, descriptions) must pass the same edge
// filter as chat: blocked terms and scam links never reach the shop catalog.

import { sanitizeChatText } from './profanityFilter';

/** Returns an error message when published text is refused, or null when it is fine. */
export function checkPublishText(name: string, description?: string | null): string | null {
  if (sanitizeChatText(name).flagged) return 'Name contains blocked language';
  if (description && sanitizeChatText(description).flagged) return 'Description contains blocked language';
  return null;
}
