import { DRAFT_LOCK_HEADER, SITE_HEADER, siteSlugFromOrigin } from '@elevate/core'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { secureHeaders } from 'hono/secure-headers'
import type { Deps } from './deps'
import { createErrorHandler } from './lib/errors'
import { type AppEnv, authenticate } from './middleware/auth'
import { requestId } from './middleware/request-id'
import { requestLogger } from './middleware/request-logger'
import { requestOrigin } from './middleware/request-origin'
import { authRoutes } from './routes/auth'
import { catalogRoutes } from './routes/catalog'
import { certificateRoutes } from './routes/certificates'
import { checkoutRoutes } from './routes/checkout'
import { classRoutes } from './routes/classes'
import { devRoutes } from './routes/dev'
import { filesRoutes } from './routes/files'
import { healthRoutes } from './routes/health'
import { learningRoutes } from './routes/learning'
import { meRoutes } from './routes/me'
import { mediaRoutes } from './routes/media'
import { supportRoutes } from './routes/support'
import { teachRoutes } from './routes/teach'
import { teachClassTemplateRoutes } from './routes/teach-class-templates'
import { teachClassRoutes } from './routes/teach-classes'
import { webhookRoutes } from './routes/webhooks'

export function createApp(deps: Deps) {
  const { env } = deps
  const allowedOrigins = [env.LEARNER_URL, env.TEACH_URL, env.SUPPORT_URL]

  const app = new Hono<AppEnv>()
    .basePath('/api')
    .use(requestId())
    .use(requestOrigin())
    .use(
      secureHeaders({
        // Thumbnails, audio and certificate PDFs are loaded by the portals on other origins.
        crossOriginResourcePolicy: 'cross-origin',
        crossOriginEmbedderPolicy: false,
        contentSecurityPolicy: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
      }),
    )
    .use(
      cors({
        // Dev: any origin (Expo web on a LAN IP, Expo Go). Prod: the three portals, and the
        // profiles' course sites, each one name under the learner domain.
        origin: (origin) =>
          !env.isProd ||
          allowedOrigins.includes(origin) ||
          siteSlugFromOrigin(env.LEARNER_URL, origin) !== null
            ? origin
            : null,
        allowHeaders: [
          'Authorization',
          'Content-Type',
          'X-Request-Id',
          SITE_HEADER,
          DRAFT_LOCK_HEADER,
        ],
        exposeHeaders: ['X-Request-Id'],
        maxAge: 600,
      }),
    )
    .use(requestLogger(deps.log))
    .use(authenticate(deps))
    .onError(createErrorHandler(deps.log))
    .notFound((c) => c.json({ error: { code: 'not_found', message: 'Not found' } }, 404))

  const routes = app
    .route('/', healthRoutes(deps))
    .route('/auth', authRoutes(deps))
    .route('/me', meRoutes(deps))
    .route('/me/enrollments', learningRoutes(deps))
    .route('/me/classes', classRoutes(deps))
    .route('/media', mediaRoutes(deps))
    .route('/files', filesRoutes(deps))
    .route('/webhooks', webhookRoutes(deps))
    .route('/teach', teachRoutes(deps))
    .route('/teach', teachClassRoutes(deps))
    .route('/teach', teachClassTemplateRoutes(deps))
    .route('/support', supportRoutes(deps))
    .route('/catalog', catalogRoutes(deps))
    .route('/checkout', checkoutRoutes(deps))
    .route('/certificates', certificateRoutes(deps))

  // Development only, and left out of the typed client: present only with the dev endpoints
  // setting on, outside production, as the other dev answers are.
  if (env.DEV_ENDPOINTS_ENABLED && !env.isProd) app.route('/dev', devRoutes(deps))

  return routes
}

export type AppType = ReturnType<typeof createApp>
