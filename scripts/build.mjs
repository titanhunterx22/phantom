import { cp, mkdir, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'dist');

async function copySource(source, destination) {
  await mkdir(destination, { recursive: true });
  for (const entry of await readdir(source, { withFileTypes: true })) {
    if (entry.name === 'ai-worker.js' || entry.name === 'ai-worker.bundle.js') continue;
    const from = path.join(source, entry.name);
    const to = path.join(destination, entry.name);
    if (entry.isDirectory()) await copySource(from, to);
    else await cp(from, to);
  }
}

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
await cp(path.join(root, 'manifest.json'), path.join(output, 'manifest.json'));
await copySource(path.join(root, 'src'), path.join(output, 'src'));
await cp(path.join(root, 'assets'), path.join(output, 'assets'), { recursive: true });

await build({
  configFile: false,
  root,
  base: './',
  build: {
    outDir: output,
    emptyOutDir: false,
    lib: {
      entry: path.join(root, 'src', 'ai-worker.js'),
      formats: ['es'],
      fileName: () => 'src/ai-worker.bundle.js'
    },
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
        assetFileNames: 'src/vendor/[name]-[hash][extname]'
      }
    }
  }
});

console.log('PHANTOM extension built in ./dist. Load the dist folder in edge://extensions.');