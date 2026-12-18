// Copies MediaPipe's WASM runtime into public/ so the app self-hosts it (no CDN at runtime).
// Only the classic-script variant is copied: FilesetResolver.forVisionTasks(path) loads vision_wasm_internal.*
// unless asked for the ES-module build, which this app never uses (saves 15 MB per deploy).
import { copyFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FILES = ['vision_wasm_internal.js', 'vision_wasm_internal.wasm'];
const STALE = ['vision_wasm_module_internal.js', 'vision_wasm_module_internal.wasm'];

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const target = join(root, 'public', 'mediapipe', 'wasm');

const missing = FILES.filter((file) => !existsSync(join(source, file)));
if (missing.length > 0) {
  console.error(`[copy-mediapipe] missing in ${source}: ${missing.join(', ')} — is @mediapipe/tasks-vision installed?`);
  process.exit(1);
}
mkdirSync(target, { recursive: true });
FILES.forEach((file) => copyFileSync(join(source, file), join(target, file)));
STALE.forEach((file) => rmSync(join(target, file), { force: true }));
console.info(`[copy-mediapipe] copied ${FILES.join(', ')} → ${target}`);
