import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';

import react from '@vitejs/plugin-react';
import { loadEnv, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

function localApiPlugin(): Plugin {
  return {
    name: 'local-vercel-api',
    configureServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), '');
      for (const [key, value] of Object.entries(env)) {
        if (process.env[key] === undefined) {
          process.env[key] = value;
        }
      }

      const apiRoot = path.resolve(process.cwd(), 'api');

      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url ?? '/';
        const pathname = new URL(rawUrl, 'http://localhost').pathname;

        if (!pathname.startsWith('/api/')) {
          next();
          return;
        }

        const relPath = pathname.slice('/api/'.length).replace(/\/+$/, '');
        const segments = relPath.split('/').filter(Boolean);
        if (segments.length === 0 || segments.some((s) => s.startsWith('_') || s === '..')) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: false, code: 'NOT_FOUND', message: 'API route not found' }));
          return;
        }

        const filePath = path.resolve(apiRoot, `${relPath}.ts`);
        if (!filePath.startsWith(apiRoot + path.sep) || !fs.existsSync(filePath)) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: false, code: 'NOT_FOUND', message: 'API route not found' }));
          return;
        }

        try {
          const mod = (await server.ssrLoadModule(filePath)) as {
            default?: (req: IncomingMessage, res: ServerResponse) => Promise<void> | void;
          };
          if (typeof mod.default !== 'function') {
            throw new Error(`Missing default handler export in ${relPath}.ts`);
          }
          await mod.default(req, res);
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Local API error';
          console.error(`[local-api] ${pathname} failed:`, message);
          if (!res.writableEnded) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(
              JSON.stringify({ ok: false, code: 'SERVER', message: 'Internal server error' }),
            );
          }
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), localApiPlugin()],
  build: {
    sourcemap: false,
  },
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, 'shared'),
    },
  },
  test: {
    environment: 'node',
    include: ['**/*.test.ts', '**/*.test.tsx'],
    exclude: ['tests/**/*.rules.test.ts', 'node_modules', 'dist'],
  },
});
