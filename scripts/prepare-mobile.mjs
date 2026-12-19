import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'www');
const excluded = new Set([
  '.git', '.github', 'node_modules', 'android', 'ios', 'www',
  '.gradle', '.idea', 'dist', 'build'
]);

if (!fs.existsSync(path.join(root, 'index.html'))) {
  throw new Error('index.html was not found in the project root. Run this script from the ExamCompass project root.');
}

fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });

for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
  if (excluded.has(entry.name) || entry.name === 'package-lock.json') continue;
  const source = path.join(root, entry.name);
  const destination = path.join(output, entry.name);
  if (entry.isDirectory()) {
    fs.cpSync(source, destination, { recursive: true, filter: (p) => {
      const relative = path.relative(root, p).split(path.sep);
      return !relative.some((part) => excluded.has(part));
    }});
  } else if (entry.isFile()) {
    fs.copyFileSync(source, destination);
  }
}

console.log('ExamCompass web files copied to www/ for the Android build.');
