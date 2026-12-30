import type { NextFunction, Request as ExpressRequest, Response as ExpressResponse } from 'express';
import { Hono } from 'hono';

export interface HonoPublicProviders {
  getMaintenance: () => unknown;
  getGoogleOAuthPublicConfig: () => {
    enabled: boolean;
    configured: boolean;
    explicitlyDisabled: boolean;
  };
  getSiteConfig: () => unknown;
}

export const HONO_MIGRATED_PUBLIC_PATHS = [
  '/api/hono/health',
  '/api/health',
  '/api/maintenance',
  '/api/auth/google/config',
  '/api/site-config',
] as const;

const HONO_PATH_SET = new Set<string>(HONO_MIGRATED_PUBLIC_PATHS);

function detectRuntimeLabel(): string {
  if (typeof (globalThis as { Bun?: { version?: string } }).Bun !== 'undefined') {
    const bunVer = (globalThis as { Bun?: { version?: string } }).Bun?.version || 'unknown';
    return `bun/${bunVer}`;
  }
  return typeof process !== 'undefined' ? `node/${process.version}` : 'edge';
}

/**
 * Lightweight Hono application serving migrated high-traffic public GET endpoints.
 * Runs identically under Node.js (via Express bridge or @hono/node-server) and Bun.
 */
export function createHonoLightweightApp(providers?: HonoPublicProviders) {
  const app = new Hono();

  app.get('/api/hono/health', (c) =>
    c.json({
      ok: true,
      engine: 'hono',
      runtime: detectRuntimeLabel(),
      migratedRoutes: HONO_MIGRATED_PUBLIC_PATHS,
      timestamp: new Date().toISOString(),
    })
  );

  app.get('/api/health', (c) => {
    c.header('Cache-Control', 'no-store');
    c.header('X-Router-Engine', 'hono');
    return c.json({ ok: true });
  });

  if (providers) {
    app.get('/api/maintenance', (c) => {
      c.header('Cache-Control', 'no-store');
      c.header('X-Router-Engine', 'hono');
      return c.json({
        maintenance: providers.getMaintenance(),
      });
    });

    app.get('/api/auth/google/config', (c) => {
      c.header('Cache-Control', 'no-store');
      c.header('X-Router-Engine', 'hono');
      return c.json(providers.getGoogleOAuthPublicConfig());
    });

    app.get('/api/site-config', (c) => {
      c.header('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
      c.header('X-Router-Engine', 'hono');
      return c.json({
        siteConfig: providers.getSiteConfig(),
      });
    });
  }

  return app;
}

/**
 * Express middleware bridge that delegates migrated public GET paths directly to Hono
 * with zero overhead for all remaining Express routes.
 */
export function createHonoExpressBridge(honoApp: Hono) {
  return (req: ExpressRequest, res: ExpressResponse, next: NextFunction) => {
    if (req.method !== 'GET' || !HONO_PATH_SET.has(req.path)) {
      next();
      return;
    }

    const host = req.get('host') || 'localhost:3000';
    const proto = req.protocol || 'http';
    const url = `${proto}://${host}${req.originalUrl || req.url}`;

    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (v === undefined) continue;
      headers.set(k, Array.isArray(v) ? v.join(', ') : String(v));
    }

    const webReq = new Request(url, { method: 'GET', headers });
    Promise.resolve(honoApp.fetch(webReq))
      .then(async (webRes) => {
        if (webRes.status === 404) {
          next();
          return;
        }
        res.status(webRes.status);
        webRes.headers.forEach((value, key) => {
          res.setHeader(key, value);
        });
        const buf = Buffer.from(await webRes.arrayBuffer());
        res.send(buf);
      })
      .catch(next);
  };
}
