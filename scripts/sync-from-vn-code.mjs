#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import {
  claudeManifest,
  claudeMarketplace,
  codexManifest,
  codexMarketplace,
  copilotManifest,
  copilotMarketplace,
  cursorManifest,
  cursorMarketplace,
  snapshotVersion,
} from './lib/plugin-formats.mjs';
import { badgeBlock, compareText, readJson, repoRoot, writeJson } from './lib/repo.mjs';

const SOURCE_URL = 'https://github.com/vecnode/vn-code';
const LICENSE_FILE = /\.(?:json|md|txt|ya?ml)$/i;
const UPSTREAM_LICENSE = 'AGPL-3.0-only';
const NATIVE_LAYOUTS = {
  codex: {
    kind: 'codex-plugin',
    pluginRoot: 'plugins/codex',
    marketplacePath: '.agents/plugins/marketplace.json',
  },
  'claude-code': {
    kind: 'claude-code-plugin',
    pluginRoot: 'plugins/claude-code',
    marketplacePath: '.claude-plugin/marketplace.json',
  },
  cursor: {
    kind: 'cursor-plugin',
    pluginRoot: 'plugins/cursor',
    marketplacePath: '.cursor-plugin/marketplace.json',
  },
  copilot: {
    kind: 'copilot-plugin',
    pluginRoot: 'plugins/copilot',
    marketplacePath: '.github/plugin/marketplace.json',
  },
};

function option(name) {
  const index = process.argv.indexOf(name);
  if (index === -1) return undefined;
  const value = process.argv[index + 1];
  if (!value || value.startsWith('--')) {
    throw new Error(`${name} needs a path`);
  }
  return value;
}

function git(source, args) {
  return execFileSync('git', ['-C', source, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function listDirs(path) {
  if (!existsSync(path)) return [];
  return readdirSync(path, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort(compareText);
}

function replaceRequired(text, before, after) {
  if (!text.includes(before)) {
    throw new Error(`vn-code changed; could not find: ${before.slice(0, 90)}`);
  }
  return text.replace(before, after);
}

function normalizeOwnLicense(directory) {
  const changed = [];

  function walk(current) {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && LICENSE_FILE.test(entry.name)) {
        const text = readFileSync(full, 'utf8');
        if (text.includes(UPSTREAM_LICENSE)) {
          writeFileSync(full, text.replaceAll(UPSTREAM_LICENSE, 'MIT'), 'utf8');
          changed.push(relative(directory, full).split(sep).join('/'));
        }
      }
    }
  }

  walk(directory);
  return changed.sort(compareText);
}

function noticesFrom(sourceText) {
  let text = replaceRequired(
    sourceText,
    'vn-code is distributed under **AGPL-3.0-only** (see [LICENSE](LICENSE)). It also',
    'This distribution is released under the **MIT License** (see [LICENSE](LICENSE)). It also',
  );
  text = replaceRequired(
    text,
    'components are **not relicensed** by vn-code:',
    'components are **not relicensed** by this distribution:',
  );
  text = text.replaceAll('packages/dsh-', 'plugins/dsh/dsh-');

  const marker = '## What a redistributor of vn-code owes';
  const index = text.indexOf(marker);
  if (index === -1) {
    throw new Error('vn-code changed; could not find the redistributor section in THIRD-PARTY-NOTICES.md');
  }

  text =
    text.slice(0, index) +
    [
      '## What a redistributor owes',
      '',
      '1. **The MIT terms** for vecnode-authored code: keep the [LICENSE](LICENSE) and',
      '   copyright notice with copies of this distribution.',
      '2. **The notices above** for third-party components: their license files stay',
      '   beside their bytes, Apache NOTICE files stay with their tree, and the LGPL',
      '   p5.js keeps its source pointer.',
      '3. **No endorsement or relicensing** of third-party work under a different term.',
      '',
      'If you believe something here is included without its license, open an issue and',
      'it will be corrected or removed.',
      '',
    ].join('\n');

  if (text.includes(UPSTREAM_LICENSE)) {
    throw new Error('The generated third-party notice still mentions the upstream license');
  }
  return text;
}

function targetSupports(target, skillName) {
  if (target.skillDelivery === 'bundles' || target.skillDelivery === 'plugin') return true;
  return Array.isArray(target.enabledSkills) && target.enabledSkills.includes(skillName);
}

function inside(parent, child, label) {
  const from = resolve(parent) + sep;
  if (!resolve(child).startsWith(from)) {
    throw new Error(`${label} escapes ${parent}: ${child}`);
  }
  return resolve(child);
}

function validateNativeTarget(target) {
  const layout = NATIVE_LAYOUTS[target.id];
  if (!layout) throw new Error(`No plugin generator for target: ${target.id}`);
  if (target.plugin?.name !== 'vecnode-skills') {
    throw new Error(`${target.id}: unexpected plugin name`);
  }
  if (typeof target.plugin.path !== 'string' || !target.plugin.path.startsWith(`${layout.pluginRoot}/`)) {
    throw new Error(`${target.id}: plugin path must be inside ${layout.pluginRoot}/`);
  }
  if (!/^\d+\.\d+\.\d+$/.test(target.plugin.versionBase ?? '')) {
    throw new Error(`${target.id}: plugin versionBase must be a three-part version`);
  }
  if (target.marketplace?.path !== layout.marketplacePath) {
    throw new Error(`${target.id}: marketplace path must be ${layout.marketplacePath}`);
  }
  return layout;
}

function main() {
  const source = resolve(process.cwd(), option('--source') ?? process.env.VN_CODE_DIR ?? '../vn-code');
  const sourcePackages = join(source, 'packages');
  const pinFile = join(source, '.dsh-version.json');

  if (!existsSync(sourcePackages) || !existsSync(pinFile)) {
    throw new Error(`Not a vn-code checkout: ${source}. Pass --source <path> or set VN_CODE_DIR.`);
  }

  const pin = readJson(pinFile);
  if (typeof pin.dsh !== 'string' || !pin.dsh) {
    throw new Error('vn-code .dsh-version.json has no dsh version');
  }

  const commit = git(source, ['rev-parse', 'HEAD']);
  if (!/^[0-9a-f]{40}$/.test(commit)) {
    throw new Error(`Unexpected vn-code commit id: ${commit}`);
  }
  const dirty =
    git(source, ['status', '--porcelain', '--', 'packages', '.dsh-version.json', 'THIRD-PARTY-NOTICES.md'])
      .length > 0;

  const packageDirs = listDirs(sourcePackages).filter((name) => name.startsWith('dsh-'));
  if (packageDirs.length === 0) throw new Error('No dsh-* packages found in vn-code');

  for (const name of packageDirs) {
    const manifest = readJson(join(sourcePackages, name, 'package.json'));
    if (manifest.name !== name) {
      throw new Error(`Package folder/name mismatch: ${name} vs ${manifest.name}`);
    }
  }

  const targetsRoot = join(repoRoot, 'targets');
  const targets = listDirs(targetsRoot)
    .filter((name) => !name.startsWith('_'))
    .map((name) => {
      const target = readJson(join(targetsRoot, name, 'target.json'));
      if (target.id !== name) throw new Error(`Target folder/id mismatch: ${name} vs ${target.id}`);
      return target;
    });

  const dsh = targets.find((target) => target.id === 'dsh');
  if (!dsh) throw new Error('targets/dsh/target.json is missing');
  if (!Array.isArray(dsh.bundleOrder) || dsh.bundleOrder.length === 0) {
    throw new Error('targets/dsh/target.json bundleOrder must be a non-empty array');
  }
  if (new Set(dsh.bundleOrder).size !== dsh.bundleOrder.length) {
    throw new Error('targets/dsh/target.json bundleOrder contains duplicates');
  }
  for (const name of dsh.bundleOrder) {
    if (!packageDirs.includes(name)) {
      throw new Error(`targets/dsh/target.json lists an unknown vn-code package: ${name}`);
    }
  }
  const bundleOrder = dsh.bundleOrder;

  const nativeTargets = targets
    .filter((target) => target.skillDelivery === 'plugin')
    .map((target) => ({ target, layout: validateNativeTarget(target) }));
  const nativeIds = new Set(nativeTargets.map(({ target }) => target.id));
  for (const target of targets) {
    if (NATIVE_LAYOUTS[target.id] && !nativeIds.has(target.id)) {
      throw new Error(`${target.id}: skillDelivery must be plugin`);
    }
  }

  const pluginRoot = inside(join(repoRoot, 'plugins'), join(repoRoot, 'plugins', 'dsh'), 'DSH plugin root');
  const skillRoot = join(repoRoot, 'skills');
  const generatedRoots = [pluginRoot, skillRoot];
  for (const { target, layout } of nativeTargets) {
    inside(join(repoRoot, 'plugins'), resolve(repoRoot, target.plugin.path), 'plugin path');
    generatedRoots.push(resolve(repoRoot, layout.pluginRoot));
    rmSync(resolve(repoRoot, target.marketplace.path), { force: true });
  }
  for (const directory of generatedRoots) rmSync(directory, { recursive: true, force: true });
  mkdirSync(pluginRoot, { recursive: true });
  mkdirSync(skillRoot, { recursive: true });

  const normalizedFiles = [];
  for (const name of bundleOrder) {
    const destination = join(pluginRoot, name);
    cpSync(join(sourcePackages, name), destination, { recursive: true });
    normalizedFiles.push(...normalizeOwnLicense(destination).map((file) => `${name}/${file}`));
  }

  const skills = [];
  const seen = new Set();
  for (const pkg of bundleOrder) {
    const sourceSkills = join(pluginRoot, pkg, 'skills');
    for (const skill of listDirs(sourceSkills)) {
      const sourceSkill = join(sourceSkills, skill);
      if (!existsSync(join(sourceSkill, 'SKILL.md'))) continue;
      if (seen.has(skill)) throw new Error(`Duplicate skill name across packages: ${skill}`);
      seen.add(skill);
      cpSync(sourceSkill, join(skillRoot, skill), { recursive: true });
      skills.push({
        name: skill,
        package: pkg,
        path: `skills/${skill}`,
        upstream: `packages/${pkg}/skills/${skill}`,
      });
    }
  }
  skills.sort((a, b) => compareText(a.name, b.name));

  const skillNames = new Set(skills.map((skill) => skill.name));
  for (const target of targets) {
    if (!Array.isArray(target.enabledSkills)) continue;
    for (const name of target.enabledSkills) {
      if (!skillNames.has(name)) throw new Error(`${target.id} enables unknown skill: ${name}`);
    }
  }

  const dshPlugins = bundleOrder.map((name) => {
    const manifest = readJson(join(pluginRoot, name, 'package.json'));
    if (manifest.license !== 'MIT') throw new Error(`${name} license was not normalized to MIT`);
    return {
      name,
      kind: 'dsh-bundle',
      version: manifest.version,
      path: `plugins/dsh/${name}`,
      upstream: `packages/${name}`,
      targets: ['dsh'],
      skills: skills.filter((skill) => skill.package === name).map((skill) => skill.name),
    };
  });

  const nativePlugins = [];
  for (const { target, layout } of nativeTargets) {
    const spec = target.plugin;
    const pluginDirectory = inside(join(repoRoot, 'plugins'), resolve(repoRoot, spec.path), 'plugin path');
    const version = snapshotVersion(spec, commit);
    mkdirSync(pluginDirectory, { recursive: true });
    cpSync(skillRoot, join(pluginDirectory, 'skills'), { recursive: true });

    if (target.id === 'codex') {
      writeJson(join(pluginDirectory, 'plugin.json'), codexManifest(target, version));
      writeJson(resolve(repoRoot, target.marketplace.path), codexMarketplace(target));
    } else if (target.id === 'claude-code') {
      writeJson(join(pluginDirectory, '.claude-plugin', 'plugin.json'), claudeManifest(target, version));
      writeJson(resolve(repoRoot, target.marketplace.path), claudeMarketplace(target));
    } else if (target.id === 'cursor') {
      writeJson(join(pluginDirectory, '.cursor-plugin', 'plugin.json'), cursorManifest(target, version));
      writeJson(resolve(repoRoot, target.marketplace.path), cursorMarketplace(target));
    } else if (target.id === 'copilot') {
      writeJson(join(pluginDirectory, 'plugin.json'), copilotManifest(target, version));
      writeJson(resolve(repoRoot, target.marketplace.path), copilotMarketplace(target, version));
    } else {
      throw new Error(`No manifest writer for target: ${target.id}`);
    }

    nativePlugins.push({
      name: spec.name,
      kind: layout.kind,
      version,
      path: spec.path,
      marketplace: target.marketplace.path,
      targets: [target.id],
      skills: skills.map((skill) => skill.name),
    });
  }

  const plugins = [...dshPlugins, ...nativePlugins];
  const catalogSkills = skills.map((skill) => ({
    ...skill,
    targets: targets.filter((target) => targetSupports(target, skill.name)).map((target) => target.id),
  }));

  const counts = { plugins: plugins.length, skills: catalogSkills.length };
  const catalog = {
    schemaVersion: 1,
    license: 'MIT',
    dshVersion: pin.dsh,
    counts,
    targets: targets.map((target) => ({
      id: target.id,
      status: target.status,
      pluginCount: plugins.filter((plugin) => plugin.targets.includes(target.id)).length,
      skillCount: catalogSkills.filter((skill) => skill.targets.includes(target.id)).length,
    })),
    plugins,
    skills: catalogSkills,
  };

  const upstream = {
    source: SOURCE_URL,
    commit,
    dshVersion: pin.dsh,
    sourceDirty: dirty,
    snapshotLicense: 'MIT',
    upstreamLicense: UPSTREAM_LICENSE,
    scope: ['packages/dsh-*', 'packages/dsh-*/skills', 'THIRD-PARTY-NOTICES.md'],
    modifications: [
      'Only DSH packages and their skill bundles are copied; the rest of vn-code is omitted.',
      'License metadata for vecnode-authored material is changed from AGPL-3.0-only to MIT in this distribution.',
      'Third-party components retain their original licenses and notices.',
      'Codex, Claude Code, Cursor and GitHub Copilot plugins are generated from the copied skills using each host-specific standard plugin layout.',
    ],
  };

  writeJson(join(repoRoot, 'catalog.json'), catalog);
  writeJson(join(repoRoot, 'upstream.json'), upstream);

  const notices = noticesFrom(readFileSync(join(source, 'THIRD-PARTY-NOTICES.md'), 'utf8'));
  writeFileSync(join(repoRoot, 'THIRD-PARTY-NOTICES.md'), notices, 'utf8');

  const readmeFile = join(repoRoot, 'README.md');
  const readme = readFileSync(readmeFile, 'utf8').replaceAll('\r\n', '\n');
  const badgePattern = /<!-- badges:start -->[\s\S]*?<!-- badges:end -->/;
  if (!badgePattern.test(readme)) throw new Error('README.md has no badge block');
  writeFileSync(readmeFile, readme.replace(badgePattern, badgeBlock(counts)), 'utf8');

  console.log(`Synced vn-code ${commit.slice(0, 12)}${dirty ? ' (dirty working tree)' : ''}`);
  console.log(
    `  ${dshPlugins.length} DSH bundles, ${nativePlugins.length} native agent plugins, ${counts.skills} skills`,
  );
  console.log(`  ${normalizedFiles.length} snapshot files normalized to MIT`);
  console.log('  catalog.json, upstream.json, THIRD-PARTY-NOTICES.md and README.md badges updated');
}

try {
  main();
} catch (error) {
  console.error(`sync failed: ${error.message}`);
  process.exit(1);
}
