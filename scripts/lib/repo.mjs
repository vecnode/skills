import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

export function compareText(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

export function writeJson(file, value) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

export function badgeBlock(counts) {
  const badges = [
    `![Platforms: Windows, macOS, Linux](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-4D4D4D?style=flat-square)`,
    `![Skills: ${counts.skills}](https://img.shields.io/badge/skills-${counts.skills}-2F6FEB?style=flat-square)`,
    `![DSH plugins: ${counts.plugins}](https://img.shields.io/badge/DSH%20plugins-${counts.plugins}-8250DF?style=flat-square)`,
    `![License: MIT](https://img.shields.io/badge/license-MIT-2EA043?style=flat-square)`,
  ];

  return ['<!-- badges:start -->', badges.join(' '), '<!-- badges:end -->'].join('\n');
}
