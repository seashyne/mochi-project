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
    version: '26.2.2',
    semver: '0.2.2',
    apps: {
      studio: '26.1.2-creator',
      web: '26.2.2',
      mobile: '26.2.2-mobile',
      engine: '26.2.2-engine',
      cloud: '26.2.2-cloud',
      semver: '0.2.2'
    },
    timestamp: new Date().toISOString()
  });
});
