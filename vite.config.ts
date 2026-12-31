import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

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

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), offline()],
  // one address for both, so the diary you write in development is the one you see in the built app
  server: { port: 2027, strictPort: true },
  preview: { port: 2027, strictPort: true },
  // pages load on demand; naming what they need keeps the first visit to one from reloading the app in development
  optimizeDeps: { include: ['recharts', '@tiptap/core', '@tiptap/react', '@tiptap/starter-kit', '@tiptap/extension-list', '@tiptap/pm/state', '@tiptap/pm/view'] },
  build: { target: 'es2023', chunkSizeWarningLimit: 900, assetsInlineLimit: 2048 },
});
