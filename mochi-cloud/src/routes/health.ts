import { Hono } from 'hono';
import { CLOUD_APP_VERSIONS, CLOUD_PLATFORM_SEMVER, CLOUD_PLATFORM_VERSION } from '../config/version';
import { MochiEnv, AppVariables } from '../types/env';

export const healthRouter = new Hono<{
  Bindings: MochiEnv;
  Variables: AppVariables;
}>();

// Health check endpoint for monitoring and uptime probes
healthRouter.get('/', (c) => {
  return c.json({
    status: 'ok',
    service: 'mochi-cloud',
    version: CLOUD_PLATFORM_VERSION,
    semver: CLOUD_PLATFORM_SEMVER,
    apps: CLOUD_APP_VERSIONS,
    timestamp: new Date().toISOString()
  });
});
