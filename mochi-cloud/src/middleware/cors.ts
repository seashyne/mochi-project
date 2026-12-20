import { Context, Next } from 'hono';
import { MochiEnv, AppVariables } from '../types/env';

// Parameterized dynamic CORS middleware supporting tonnam.online and custom domains
const LAN_DEV_ORIGIN_RE =
  /^http:\/\/(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}):(?:5173|5174|4173|4174)$/;

export async function corsMiddleware(
  c: Context<{ Bindings: MochiEnv; Variables: AppVariables }>,
  next: Next
) {
  const origin = c.req.header('Origin') || '';
  const configured =
    c.env.ALLOWED_ORIGINS ||
    'https://tonnam.online,https://www.tonnam.online,https://studio.tonnam.online,http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174,capacitor://localhost,https://localhost,tauri://localhost,http://tauri.localhost,https://tauri.localhost';

  const allowedList = configured
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

  const isWildcard = allowedList.includes('*');
  const isLanDevAllowed = allowedList.includes('local-lan') && LAN_DEV_ORIGIN_RE.test(origin);
  const isMatch = isLanDevAllowed || (origin && allowedList.includes(origin.toLowerCase()));

  let resolvedOrigin: string;
  if (isWildcard) {
    resolvedOrigin = origin || '*';
  } else if (isMatch) {
    resolvedOrigin = origin;
  } else {
    resolvedOrigin = allowedList[0] || 'https://tonnam.online';
  }

  c.header('Access-Control-Allow-Origin', resolvedOrigin);
  c.header('Vary', 'Origin');
  c.header(
    'Access-Control-Allow-Methods',
    'GET, POST, PUT, DELETE, PATCH, OPTIONS'
  );
  c.header(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, X-Requested-With, X-Upload-Token, X-Part-Sha256'
  );
  c.header('Access-Control-Allow-Credentials', 'true');
  c.header('Access-Control-Max-Age', '86400');

  // Handle preflight OPTIONS request
  if (c.req.method === 'OPTIONS') {
    return c.body(null, 204);
  }

  await next();
}
