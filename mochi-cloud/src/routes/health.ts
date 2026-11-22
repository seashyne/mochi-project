import { Hono } from 'hono';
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
    version: '26.1.0',
    semver: '0.1.0',
    apps: {
      studio: '26.0.0-creator',
      web: '26.1.0',
      mobile: '26.1.0-mobile',
      engine: '26.1.0-engine',
      semver: '0.1.0'
    },
    timestamp: new Date().toISOString()
  });
});
