import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// The app's code version: a hash of everything that shapes the code, but not of the daily orbital
// data, so a data refresh does not ask open pages to reload. Written to version.json; open pages
// compare it with their own copy and reload when it changes (src/hooks/use-app-version.ts).
function files(path: string): string[] {
  return statSync(path).isDirectory()
    ? readdirSync(path)
        .sort()
        .flatMap((name) => files(join(path, name)))
    : [path];
}
const hash = createHash('sha256');
for (const file of [
  ...files('src'),
  'index.html',
  'package-lock.json',
  'vite.config.ts',
  'public/favicon.svg',
]) {
  hash.update(file + '\0');
  hash.update(readFileSync(file));
}
const version = hash.digest('hex').slice(0, 12);

const versionFile = (): Plugin => ({
  name: 'northbound-version',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version }) + '\n' });
  },
});

export default defineConfig({
  base: '/sat-track/',
  plugins: [react(), versionFile()],
  define: { __APP_VERSION__: JSON.stringify(version) },
  server: { host: '0.0.0.0', allowedHosts: ['terminal.local'] },
});
