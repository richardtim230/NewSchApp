#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const stateFile = path.join(root, '.backend-url');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const showCurrent = args.includes('--current');
const requestedUrl = args.find((arg) => !arg.startsWith('--'));
const legacyUrls = [
  'https://api.examguard.com.ng',
  'https://examguide.onrender.com',
];

function normalizeUrl(value) {
  let parsed;
  try { parsed = new URL(value); } catch { throw new Error('Enter a valid backend URL, including https://'); }
  if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Backend URL must use http:// or https://');
  if (parsed.search || parsed.hash) throw new Error('Backend URL must not contain a query string or fragment.');
  return value.replace(/\/+$/, '');
}

const savedUrl = fs.existsSync(stateFile) ? fs.readFileSync(stateFile, 'utf8').trim() : '';
if (showCurrent) {
  console.log(`Configured backend URL: ${savedUrl || 'Not set (legacy URLs are still in use)'}`);
  process.exit(0);
}
if (!requestedUrl) {
  console.error('Usage: node scripts/switch-api-url.mjs <backend-url> [--dry-run]');
  console.error('       node scripts/switch-api-url.mjs --current');
  process.exit(1);
}

let newUrl;
try { newUrl = normalizeUrl(requestedUrl); } catch (error) {
  console.error(error.message);
  process.exit(1);
}

const replacements = [...new Set([...legacyUrls, savedUrl].filter(Boolean))]
  .filter((url) => url !== newUrl);
const excludedDirs = new Set(['.git', 'node_modules']);
const excludedFiles = new Set([
  path.relative(root, fileURLToPath(import.meta.url)).split(path.sep).join('/'),
  '.backend-url',
]);
const changedFiles = [];
let replacementCount = 0;

function walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    const relativePath = path.relative(root, fullPath).split(path.sep).join('/');
    if (entry.isDirectory()) {
      if (!excludedDirs.has(entry.name)) walk(fullPath);
      continue;
    }
    if (!entry.isFile() || excludedFiles.has(relativePath)) continue;
    let buffer;
    try { buffer = fs.readFileSync(fullPath); } catch { continue; }
    if (buffer.includes(0)) continue;
    const original = buffer.toString('utf8');
    let updated = original;
    let fileReplacements = 0;
    for (const oldUrl of replacements) {
      const escaped = oldUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const matches = updated.match(new RegExp(escaped, 'g'));
      if (matches) {
        fileReplacements += matches.length;
        updated = updated.replace(new RegExp(escaped, 'g'), newUrl);
      }
    }
    if (fileReplacements) {
      changedFiles.push({ path: relativePath, count: fileReplacements });
      replacementCount += fileReplacements;
      if (!dryRun) fs.writeFileSync(fullPath, updated, 'utf8');
    }
  }
}

walk(root);
if (!dryRun) fs.writeFileSync(stateFile, `${newUrl}\n`, 'utf8');
console.log(`${dryRun ? 'Dry run: ' : ''}${replacementCount} reference(s) in ${changedFiles.length} file(s) ${dryRun ? 'would be' : 'were'} updated.`);
for (const file of changedFiles) console.log(`  ${file.path} (${file.count})`);
if (!dryRun) console.log(`Backend URL saved as: ${newUrl}`);
if (replacementCount === 0) console.log('No matching legacy or previously configured backend URLs were found.');
