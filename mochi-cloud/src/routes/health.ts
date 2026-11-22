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
    version: '26.11.22',
    apps: {
      studio: '26.11.22-creator',
      web: '26.11.22',
      mobile: '26.11.22-mobile',
      engine: '26.11.22-engine'
    },
    timestamp: new Date().toISOString()
  });
});
