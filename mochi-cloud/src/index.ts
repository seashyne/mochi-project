import { Hono } from 'hono';
import { MochiEnv, AppVariables } from './types/env';
import { corsMiddleware } from './middleware/cors';
import { isCdnHostname, serveCdnRequest } from './services/cdnServe';
import { healthRouter } from './routes/health';
import { CLOUD_PLATFORM_SEMVER, CLOUD_PLATFORM_VERSION } from './config/version';
import { authRouter } from './routes/auth';
import { accountProfilesRouter } from './routes/accountProfiles';
import { authRecoveryRouter } from './routes/authRecovery';
import { draftsRouter } from './routes/drafts';
import { studioTeamRouter } from './routes/studioTeam';
import { gamesRouter } from './routes/games';
import { gameEngagementRouter } from './routes/gameEngagement';
import { assetsRouter } from './routes/assets';
import { assetsMultipartRouter } from './routes/assetsMultipart';
import { assetFilesRouter } from './routes/assetFiles';
import { filesRouter } from './routes/files';
import { assetAccessRouter } from './routes/assetAccess';
import { roomsRouter } from './routes/rooms';
import { adminRouter } from './routes/admin';
import { avatarsRouter } from './routes/avatars';
import { clothingRouter } from './routes/clothing';
import { bodyPartsRouter } from './routes/bodyParts';
import { avatarAssetsRouter } from './routes/avatarAssets';
import { emotePacksRouter } from './routes/emotePacks';
import { assetReportsRouter } from './routes/avatarAssetReports';
import { shopRouter } from './routes/shop';
import { partiesRouter } from './routes/parties';
import { telemetryRouter } from './routes/telemetry';
import { reportsRouter } from './routes/reports';
import { socialRouter } from './routes/social';
import { socialCommunityRouter } from './routes/socialCommunity';
import { groupStudioRouter } from './routes/groupStudio';
import { billingRouter } from './routes/billing';
import { globalStoresRouter } from './routes/globalStores';
import { dataStoresRouter } from './routes/dataStores';
import { teleportRouter } from './routes/teleport';
import { toolboxRouter } from './routes/toolbox';
import { marketplaceRouter } from './routes/marketplace';
import { paymentsRouter } from './routes/payments';
import { plusPaymentsRouter } from './routes/plusPayments';
import { economyRouter } from './routes/economy';
import { adminEconomyRouter } from './routes/adminEconomy';
import { releaseMatureEscrow } from './services/economyEscrow';
import { GameRoomDO } from './do/GameRoomDO';
import { StudioDraftDO } from './do/StudioDraftDO';

// Create central Hono application instance
export const app = new Hono<{
  Bindings: MochiEnv;
  Variables: AppVariables;
}>();

// Edge CDN direct asset serving for assets.tonnam.online (legacy lenout hosts are kept readable)
app.use('*', async (c, next) => {
  const host = new URL(c.req.url).hostname.toLowerCase();
  if (isCdnHostname(host)) {
    return serveCdnRequest(c);
  }
  await next();
});

// Global security headers for REST & edge responses
app.use('*', async (c, next) => {
  await next();
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
});

// Global parameterized CORS middleware for standard REST endpoints
app.use('*', corsMiddleware);

// Root informational endpoint
app.get('/', (c) => {
  return c.json({
    name: 'mochi-cloud-api',
    description: 'Mochi Project Standalone Cloud Backend API',
    version: CLOUD_PLATFORM_VERSION,
    semver: CLOUD_PLATFORM_SEMVER,
    docs: '/api/v1/health'
  });
});

// Modular sub-routers
app.route('/api/v1/health', healthRouter);
app.route('/api/v1/auth', accountProfilesRouter);
app.route('/api/v1/auth', authRouter);
app.route('/api/v1/auth', authRecoveryRouter);
// Team Create routes are mounted first: "/shared" and "/:id/team/*" must not
// be swallowed by the draft router's "/:id" catch-all.
app.route('/api/v1/games/drafts', studioTeamRouter);
app.route('/api/v1/games/drafts', draftsRouter);
app.route('/api/v1/games', gameEngagementRouter);
app.route('/api/v1/games', gamesRouter);
app.route('/api/v1/assets', assetsMultipartRouter);
app.route('/api/v1/assets', assetFilesRouter);
app.route('/api/v1/assets', assetsRouter);
app.route('/api/v1/files', filesRouter);
app.route('/api/v1/access', assetAccessRouter);
app.route('/api/v1/rooms', roomsRouter);
app.route('/api/v1/admin/economy', adminEconomyRouter);
app.route('/api/v1/admin', adminRouter);
// Descriptor/appearance routes precede the /:userId catch-all in avatarsRouter.
app.route('/api/v1/avatars', avatarAssetsRouter);
app.route('/api/v1/avatars', emotePacksRouter);
app.route('/api/v1/avatar-assets', assetReportsRouter);
app.route('/api/v1/avatars/clothing', clothingRouter);
app.route('/api/v1/avatars/body-part', bodyPartsRouter);
app.route('/api/v1/avatars', avatarsRouter);
app.route('/api/v1/shop', shopRouter);
app.route('/api/v1/parties', partiesRouter);
app.route('/api/v1/telemetry', telemetryRouter);
app.route('/api/v1/reports', reportsRouter);
app.route('/api/v1/social', groupStudioRouter);
app.route('/api/v1/social', socialCommunityRouter);
app.route('/api/v1/social', socialRouter);
app.route('/api/v1/billing', billingRouter);
app.route('/api/v1/stores', globalStoresRouter);
app.route('/api/v1/stores', dataStoresRouter);
app.route('/api/v1/teleport', teleportRouter);
app.route('/api/v1/toolbox', toolboxRouter);
app.route('/api/v1/marketplace', marketplaceRouter);
app.route('/api/v1/payments/plus', plusPaymentsRouter);
app.route('/api/v1/payments', paymentsRouter);
app.route('/api/v1/economy', economyRouter);

// Global 404 handler
app.notFound((c) => {
  return c.json(
    {
      error: 'Not Found',
      path: c.req.path
    },
    404
  );
});

// Global error handler (masks raw internal details in production)
app.onError((err, c) => {
  console.error('[mochi-cloud] unhandled error:', err);
  const isProd = c.env.ENVIRONMENT === 'production';
  return c.json(
    {
      error: 'Internal Server Error',
      message: isProd ? 'An unexpected server error occurred' : err.message
    },
    500
  );
});

// Export Durable Object class binding for Cloudflare Workers runtime
export { GameRoomDO, StudioDraftDO };

// Export standard Worker fetch + scheduled cron handler (releases mature 14-day creator escrow)
export default {
  fetch: app.fetch,
  async scheduled(_controller: ScheduledController, env: MochiEnv, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(releaseMatureEscrow(env.DB));
  }
};
