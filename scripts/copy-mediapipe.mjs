// Copies MediaPipe's WASM runtime into public/ so the app self-hosts it (no CDN at runtime).
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const target = join(root, 'public', 'mediapipe', 'wasm');

if (!existsSync(source)) {
  console.error(`[copy-mediapipe] ${source} not found — is @mediapipe/tasks-vision installed?`);
  process.exit(1);
}
mkdirSync(target, { recursive: true });
cpSync(source, target, { recursive: true });
console.info(`[copy-mediapipe] copied wasm runtime → ${target}`);
