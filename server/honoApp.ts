import { Hono } from 'hono';

/**
 * Lightweight Hono foundation app for incremental migration from Express (server.ts).
 * Can run on Node.js (@hono/node-server) or Bun for lower memory overhead on Termux/VPS.
 */
export function createHonoLightweightApp() {
  const app = new Hono();

  app.get('/api/hono/health', (c) =>
    c.json({
      ok: true,
      engine: 'hono',
      runtime: typeof process !== 'undefined' ? process.version : 'edge',
      timestamp: new Date().toISOString(),
    })
  );

  return app;
}
