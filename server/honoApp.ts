import type { Context } from 'hono';
import type { NextFunction, Request as ExpressRequest, Response as ExpressResponse } from 'express';
import { Hono } from 'hono';

export interface CachedPublicJsonEntry {
  jsonBuf: Uint8Array;
  brBuf: Uint8Array | null;
  gzBuf: Uint8Array | null;
  etag: string;
  ttlSeconds: number;
  swrSeconds: number;
}

export interface HonoPublicStatsQuery {
  kelurahan?: string;
  period?: string;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface HonoPublicProviders {
  getMaintenance: () => unknown;
  getGoogleOAuthPublicConfig: () => {
    enabled: boolean;
    configured: boolean;
    explicitlyDisabled: boolean;
  };
  getSiteConfig: () => unknown;
  getCachedPosts?: () => CachedPublicJsonEntry;
  getCachedPublicStats?: (query: HonoPublicStatsQuery) => CachedPublicJsonEntry;
  getCachedCustomPagesPublic?: () => CachedPublicJsonEntry;
  getThemeSettings?: () => unknown;
}

export const HONO_MIGRATED_PUBLIC_PATHS = [
  '/api/hono/health',
  '/api/health',
  '/api/maintenance',
  '/api/auth/google/config',
  '/api/site-config',
  '/api/posts',
  '/api/reports/public-stats',
  '/api/custom-pages/public',
  '/api/settings/theme',
] as const;

const HONO_PATH_SET = new Set<string>(HONO_MIGRATED_PUBLIC_PATHS);

function detectRuntimeLabel(): string {
  if (typeof (globalThis as { Bun?: { version?: string } }).Bun !== 'undefined') {
    const bunVer = (globalThis as { Bun?: { version?: string } }).Bun?.version || 'unknown';
    return `bun/${bunVer}`;
  }
  return typeof process !== 'undefined' ? `node/${process.version}` : 'edge';
}

function respondWithCachedPublicJson(c: Context, entry: CachedPublicJsonEntry) {
  const headers = new Headers();
  headers.set(
    'Cache-Control',
    `public, max-age=${entry.ttlSeconds}, stale-while-revalidate=${entry.swrSeconds}`
  );
  headers.set('ETag', entry.etag);
  headers.set('Vary', 'Accept-Encoding');
  headers.set('X-Router-Engine', 'hono');

  const ifNoneMatch = (c.req.header('if-none-match') || '').trim();
  if (
    ifNoneMatch &&
    (ifNoneMatch === '*' ||
      ifNoneMatch
        .split(',')
        .map((tag) => tag.trim())
        .includes(entry.etag))
  ) {
    return new Response(null, { status: 304, headers });
  }

  headers.set('Content-Type', 'application/json; charset=utf-8');
  const acceptEncoding = c.req.header('accept-encoding') || '';
  if (entry.brBuf && /\bbr\b/i.test(acceptEncoding)) {
    headers.set('Content-Encoding', 'br');
    headers.set('Content-Length', String(entry.brBuf.byteLength));
    return new Response(Buffer.from(entry.brBuf), { status: 200, headers });
  }
  if (entry.gzBuf && /\bgzip\b/i.test(acceptEncoding)) {
    headers.set('Content-Encoding', 'gzip');
    headers.set('Content-Length', String(entry.gzBuf.byteLength));
    return new Response(Buffer.from(entry.gzBuf), { status: 200, headers });
  }

  headers.set('Content-Length', String(entry.jsonBuf.byteLength));
  return new Response(Buffer.from(entry.jsonBuf), { status: 200, headers });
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

    if (providers.getCachedPosts) {
      const getCachedPosts = providers.getCachedPosts;
      app.get('/api/posts', (c) => respondWithCachedPublicJson(c, getCachedPosts()));
    }

    if (providers.getCachedPublicStats) {
      const getCachedPublicStats = providers.getCachedPublicStats;
      app.get('/api/reports/public-stats', (c) => {
        const entry = getCachedPublicStats({
          kelurahan: c.req.query('kelurahan'),
          period: c.req.query('period'),
          status: c.req.query('status'),
          dateFrom: c.req.query('dateFrom'),
          dateTo: c.req.query('dateTo'),
        });
        return respondWithCachedPublicJson(c, entry);
      });
    }

    if (providers.getCachedCustomPagesPublic) {
      const getCachedCustomPagesPublic = providers.getCachedCustomPagesPublic;
      app.get('/api/custom-pages/public', (c) =>
        respondWithCachedPublicJson(c, getCachedCustomPagesPublic())
      );
    }

    if (providers.getThemeSettings) {
      const getThemeSettings = providers.getThemeSettings;
      app.get('/api/settings/theme', (c) => {
        c.header('Cache-Control', 'no-store');
        c.header('X-Router-Engine', 'hono');
        return c.json(getThemeSettings());
      });
    }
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

    let webReq: Request;
    try {
      const targetPath = req.originalUrl || req.url || req.path;
      const url = new URL(targetPath, 'http://hono.local');
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (v === undefined) continue;
        const lower = k.toLowerCase();
        if (lower === 'host') continue;
        headers.set(k, Array.isArray(v) ? v.join(', ') : String(v));
      }
      webReq = new Request(url.toString(), { method: 'GET', headers });
    } catch {
      next();
      return;
    }
    Promise.resolve(honoApp.fetch(webReq))
      .then(async (webRes) => {
        if (webRes.status === 404) {
          next();
          return;
        }
        res.status(webRes.status);
        res.removeHeader('Pragma');
        webRes.headers.forEach((value, key) => {
          res.setHeader(key, value);
        });
        if (webRes.status === 304) {
          res.end();
          return;
        }
        const buf = Buffer.from(await webRes.arrayBuffer());
        res.end(buf);
      })
      .catch(next);
  };
}
