// Edge profanity & phishing/scam link filter for GameRoomDO chat and D1 direct messages (M33).

const BLOCKED_TERMS = [
  'fuck', 'shit', 'bitch', 'asshole', 'bastard', 'dickhead',
  'retard', 'faggot', 'nigger', 'slut', 'whore', 'kys'
];

const BLOCKED_RE = new RegExp(`\\b(${BLOCKED_TERMS.join('|')})\\b`, 'gi');
const SCAM_URL_RE = /\b(?:https?:\/\/)?(?:discord\.gg|bit\.ly|tinyurl\.com|free-coins|robux-free)\S*/gi;

export function sanitizeChatText(input: string): { filtered: string; flagged: boolean } {
  let flagged = false;
  let out = input.replace(BLOCKED_RE, (match) => {
    flagged = true;
    return '*'.repeat(Math.max(3, match.length));
  });
  out = out.replace(SCAM_URL_RE, () => {
    flagged = true;
    return '[filtered-link]';
  });
  return { filtered: out, flagged };
}
