import { defineConfig, loadEnv, type Connect, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** Writes the service worker with the files of this build in it. */
function offline(): Plugin {
  return {
    name: 'daybook-offline',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle).filter((f) => !f.endsWith('.map'));
      // code, styles and the letters people see first; the landscapes follow quietly
      const core = files.filter((f) => /\.(js|css)$/.test(f) || /(lora|dm-sans|dm-mono).*latin(?!-ext).*\.woff2$/.test(f) || /dm-mono-zero/.test(f));
      const rest = files.filter((f) => /\.webp$/.test(f) || /(playfair|inter).*latin(?!-ext).*\.woff2$/.test(f));
      const here = (list: string[]) => list.map((f) => `./${f}`);
      const list = { version: createHash('sha1').update(files.sort().join()).digest('hex').slice(0, 10), core: ['./', './manifest.webmanifest', './icon.svg', './icon-192.png', ...here(core)], rest: here(rest) };
      const worker = readFileSync(new URL('./src/offline/sw.js', import.meta.url), 'utf8').replace("{ version: 'dev', core: [], rest: [] }", JSON.stringify(list));
      if (!worker.includes(list.version)) this.error('The service worker did not take its list of files.');
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: worker });
    },
  };
}

/** Runs api/auth.js on this computer, as the host does when Daybook is online. The values come from .env.local. */
function signIn(): Plugin {
  const use = (mode: string, root: string, middlewares: Connect.Server) => {
    for (const [k, v] of Object.entries(loadEnv(mode, root, ['GOOGLE_', 'SESSION_', 'DAYBOOK_TEST_']))) process.env[k] ??= v;
    middlewares.use('/api/auth', (req, res) => {
      const parts: Buffer[] = [];
      req.on('data', (c: Buffer) => parts.push(c));
      req.on('end', () => {
        void (async () => {
          const { POST } = (await import(pathToFileURL(join(root, 'api/auth.js')).href)) as { POST: (r: Request) => Promise<Response> };
          const headers = new Headers(Object.entries(req.headers).flatMap(([k, v]) => (v === undefined ? [] : [[k, String(v)] as [string, string]])));
          const reply = req.method === 'POST' ? await POST(new Request(`http://${req.headers.host}${req.originalUrl}`, { method: 'POST', headers, body: Buffer.concat(parts) })) : new Response(null, { status: 405 });
          res.statusCode = reply.status;
          reply.headers.forEach((v, k) => k !== 'set-cookie' && res.setHeader(k, v));
          res.setHeader('set-cookie', reply.headers.getSetCookie());
          res.end(await reply.text());
        })().catch(() => ((res.statusCode = 500), res.end()));
      });
    });
  };
  return {
    name: 'daybook-sign-in',
    configureServer: (s) => use(s.config.mode, s.config.root, s.middlewares),
    configurePreviewServer: (s) => use(s.config.mode, s.config.root, s.middlewares),
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), offline(), signIn()],
  // one address for both, so the diary you write in development is the one you see in the built app
  server: { port: 2027, strictPort: true },
  preview: { port: 2027, strictPort: true },
  // pages load on demand; naming what they need keeps the first visit to one from reloading the app in development
  optimizeDeps: { include: ['recharts', '@tiptap/core', '@tiptap/react', '@tiptap/starter-kit', '@tiptap/extension-list', '@tiptap/pm/state', '@tiptap/pm/view'] },
  build: { target: 'es2023', chunkSizeWarningLimit: 1000, assetsInlineLimit: 2048 },
});
