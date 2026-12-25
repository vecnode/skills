#!/usr/bin/env node

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import {
  claudeManifest,
  claudeMarketplace,
  CODEX_PLUGIN_SCHEMA,
  codexManifest,
  codexMarketplace,
  copilotManifest,
  copilotMarketplace,
  cursorManifest,
  cursorMarketplace,
  snapshotVersion,
} from './lib/plugin-formats.mjs';
import { badgeBlock, compareText, readJson, repoRoot } from './lib/repo.mjs';

const failures = [];
const textExtensions = /\.(?:json|md|txt|ya?ml|js|mjs|cjs)$/i;
const pluginKinds = new Set([
  'dsh-bundle',
  'codex-plugin',
  'claude-code-plugin',
  'cursor-plugin',
  'copilot-plugin',
]);
const nativeLayouts = {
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
const codexFields = new Set([
  '$schema',
  'name',
  'version',
  'description',
  'author',
  'homepage',
  'repository',
  'license',
  'keywords',
]);
const claudeFields = new Set([
  'name',
  'displayName',
  'version',
  'description',
  'author',
  'homepage',
  'repository',
  'license',
  'keywords',
]);
const cursorFields = new Set([
  'name',
  'displayName',
  'description',
  'version',
  'minClientVersions',
  'author',
  'publisher',
  'homepage',
  'repository',
  'license',
  'logo',
  'keywords',
  'category',
  'tags',
  'commands',
  'agents',
  'skills',
  'rules',
  'hooks',
  'variables',
  'mcpServers',
]);

function check(condition, message) {
  if (!condition) failures.push(message);
}

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .sort(compareText)
        .map((key) => [key, stable(value[key])]),
    );
  }
  return value;
}

function sameJson(left, right) {
  return JSON.stringify(stable(left)) === JSON.stringify(stable(right));
}

function listDirs(path) {
  if (!existsSync(path)) return [];
  return readdirSync(path, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort(compareText);
}

function filesUnder(directory) {
  const files = [];
  function walk(current) {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) files.push(relative(directory, full).split(sep).join('/'));
    }
  }
  walk(directory);
  return files.sort(compareText);
}

function sameTree(a, b) {
  const left = filesUnder(a);
  const right = filesUnder(b);
  if (JSON.stringify(left) !== JSON.stringify(right)) return false;
  return left.every((file) => readFileSync(join(a, file)).equals(readFileSync(join(b, file))));
}

function skillFrontmatter(file) {
  const text = readFileSync(file, 'utf8');
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  return match ? match[1] : undefined;
}

function main() {
  const catalog = readJson(join(repoRoot, 'catalog.json'));
  const upstream = readJson(join(repoRoot, 'upstream.json'));
  const pluginRoot = join(repoRoot, 'plugins', 'dsh');
  const allPluginsRoot = join(repoRoot, 'plugins');
  const skillRoot = join(repoRoot, 'skills');
  const targetsRoot = join(repoRoot, 'targets');

  const targets = listDirs(targetsRoot)
    .filter((name) => !name.startsWith('_'))
    .map((name) => {
      const file = join(targetsRoot, name, 'target.json');
      check(existsSync(file), `Missing target descriptor: ${name}`);
      if (!existsSync(file)) return undefined;
      const target = readJson(file);
      check(target.id === name, `Target folder/id mismatch: ${name} vs ${target.id}`);
      return target;
    })
    .filter(Boolean);

  check(catalog.schemaVersion === 1, 'catalog.json: unsupported schemaVersion');
  check(catalog.license === 'MIT', 'catalog.json: license must be MIT');
  check(Array.isArray(catalog.plugins), 'catalog.json: plugins must be an array');
  check(Array.isArray(catalog.skills), 'catalog.json: skills must be an array');

  const plugins = catalog.plugins ?? [];
  const skills = catalog.skills ?? [];
  const dshPlugins = plugins.filter((plugin) => plugin.kind === 'dsh-bundle');
  const nativePlugins = plugins.filter((plugin) => plugin.kind !== 'dsh-bundle');
  const allSkillNames = skills.map((skill) => skill.name).sort(compareText);

  check(catalog.counts?.plugins === plugins.length, 'catalog.json: plugin count mismatch');
  check(catalog.counts?.skills === skills.length, 'catalog.json: skill count mismatch');
  check(plugins.length > 0, 'catalog.json: no plugins listed');
  check(skills.length > 0, 'catalog.json: no skills listed');
  for (const plugin of plugins) {
    check(pluginKinds.has(plugin.kind), `${plugin.name}: unknown plugin kind ${plugin.kind}`);
  }

  const actualPluginDirs = listDirs(pluginRoot);
  check(
    JSON.stringify(actualPluginDirs) === JSON.stringify(dshPlugins.map((plugin) => plugin.name).sort(compareText)),
    'plugins/dsh does not match the DSH bundles listed in catalog.json',
  );

  const actualSkillDirs = listDirs(skillRoot);
  check(
    JSON.stringify(actualSkillDirs) === JSON.stringify(allSkillNames),
    'skills/ does not match the skills listed in catalog.json',
  );

  const dsh = targets.find((target) => target.id === 'dsh');
  check(Boolean(dsh), 'Missing DSH target descriptor');
  check(
    JSON.stringify(dsh?.bundleOrder) === JSON.stringify(dshPlugins.map((plugin) => plugin.name)),
    'DSH bundleOrder does not match catalog.json bundle order',
  );
  const embeddedSkills = [];
  for (const plugin of dshPlugins) {
    check(plugin.path === `plugins/dsh/${plugin.name}`, `${plugin.name}: unexpected snapshot path`);
    check(plugin.upstream === `packages/${plugin.name}`, `${plugin.name}: unexpected upstream path`);
    check(JSON.stringify(plugin.targets) === JSON.stringify(['dsh']), `${plugin.name}: targets must be [dsh]`);

    const directory = join(pluginRoot, plugin.name);
    const manifestFile = join(directory, 'package.json');
    check(existsSync(manifestFile), `${plugin.name}: package.json missing`);
    if (existsSync(manifestFile)) {
      const manifest = readJson(manifestFile);
      check(manifest.name === plugin.name, `${plugin.name}: package name mismatch`);
      check(manifest.version === plugin.version, `${plugin.name}: package version mismatch`);
      check(manifest.license === 'MIT', `${plugin.name}: package license must be MIT`);
    }

    const bundled = listDirs(join(directory, 'skills')).filter((skill) =>
      existsSync(join(directory, 'skills', skill, 'SKILL.md')),
    );
    for (const skill of bundled) embeddedSkills.push({ package: plugin.name, name: skill });
    check(
      JSON.stringify(plugin.skills) === JSON.stringify(bundled),
      `${plugin.name}: catalogued skills do not match the bundled skills`,
    );
  }
  embeddedSkills.sort((a, b) => compareText(a.name, b.name) || compareText(a.package, b.package));
  check(
    JSON.stringify(embeddedSkills) ===
      JSON.stringify(
        skills
          .map((skill) => ({ package: skill.package, name: skill.name }))
          .sort((a, b) => compareText(a.name, b.name) || compareText(a.package, b.package)),
      ),
    'The skills under plugins/dsh do not match the catalogued skills',
  );

  for (const target of targets.filter((item) => item.skillDelivery === 'plugin')) {
    const layout = nativeLayouts[target.id];
    check(Boolean(layout), `${target.id}: no native plugin layout is defined`);
    if (!layout) continue;

    const spec = target.plugin;
    const version = snapshotVersion(spec, upstream.commit);
    const targetPlugins = plugins.filter((plugin) => plugin.targets?.includes(target.id));
    check(targetPlugins.length === 1, `${target.id}: expected one catalogued plugin`);
    check(target.marketplace?.path === layout.marketplacePath, `${target.id}: unexpected marketplace path`);

    const plugin = targetPlugins[0];
    if (plugin) {
      check(plugin.kind === layout.kind, `${target.id}: wrong plugin kind`);
      check(plugin.name === spec.name, `${target.id}: wrong plugin name`);
      check(plugin.path === spec.path, `${target.id}: wrong plugin path`);
      check(plugin.version === version, `${target.id}: plugin version is stale`);
      check(JSON.stringify(plugin.targets) === JSON.stringify([target.id]), `${target.id}: wrong plugin targets`);
      check(
        JSON.stringify(plugin.skills) === JSON.stringify(allSkillNames),
        `${target.id}: native plugin does not list every skill`,
      );
    }

    const directory = resolve(repoRoot, spec.path);
    const layoutRoot = join(repoRoot, layout.pluginRoot);
    check(existsSync(directory), `${target.id}: plugin directory missing`);
    check(
      JSON.stringify(listDirs(layoutRoot)) === JSON.stringify([spec.name]),
      `${layout.pluginRoot}: unexpected generated plugin folders`,
    );
    if (existsSync(directory)) {
      const embedded = join(directory, 'skills');
      check(existsSync(embedded), `${target.id}: plugin skills/ missing`);
      if (existsSync(embedded)) {
        check(sameTree(skillRoot, embedded), `${target.id}: plugin skills differ from skills/`);
      }
    }

    const marketplaceFile = resolve(repoRoot, target.marketplace.path);
    check(existsSync(marketplaceFile), `${target.id}: marketplace file missing`);

    if (target.id === 'codex') {
      const manifestFile = join(directory, 'plugin.json');
      check(existsSync(manifestFile), 'codex: plugin.json missing');
      if (existsSync(manifestFile)) {
        const manifest = readJson(manifestFile);
        check(manifest.$schema === CODEX_PLUGIN_SCHEMA, 'codex: unexpected plugin schema URL');
        check(
          Object.keys(manifest).every((key) => codexFields.has(key)),
          'codex: plugin.json has fields outside the portable Agent Plugins schema',
        );
        check(sameJson(manifest, codexManifest(target, version)), 'codex: plugin.json is out of date');
      }
      if (existsSync(marketplaceFile)) {
        check(
          sameJson(readJson(marketplaceFile), codexMarketplace(target)),
          'codex: marketplace entry is out of date',
        );
      }
    } else if (target.id === 'claude-code') {
      const manifestFile = join(directory, '.claude-plugin', 'plugin.json');
      check(existsSync(manifestFile), 'claude-code: .claude-plugin/plugin.json missing');
      if (existsSync(manifestFile)) {
        const manifest = readJson(manifestFile);
        check(
          Object.keys(manifest).every((key) => claudeFields.has(key)),
          'claude-code: plugin.json has unknown fields',
        );
        check(sameJson(manifest, claudeManifest(target, version)), 'claude-code: plugin.json is out of date');
      }
      if (existsSync(marketplaceFile)) {
        check(
          sameJson(readJson(marketplaceFile), claudeMarketplace(target)),
          'claude-code: marketplace entry is out of date',
        );
      }
    } else if (target.id === 'cursor') {
      const manifestFile = join(directory, '.cursor-plugin', 'plugin.json');
      check(existsSync(manifestFile), 'cursor: .cursor-plugin/plugin.json missing');
      if (existsSync(manifestFile)) {
        const manifest = readJson(manifestFile);
        check(
          Object.keys(manifest).every((key) => cursorFields.has(key)),
          'cursor: plugin.json has fields outside the Cursor plugin schema',
        );
        check(sameJson(manifest, cursorManifest(target, version)), 'cursor: plugin.json is out of date');
      }
      if (existsSync(marketplaceFile)) {
        check(
          sameJson(readJson(marketplaceFile), cursorMarketplace(target)),
          'cursor: marketplace entry is out of date',
        );
      }
    } else if (target.id === 'copilot') {
      const manifestFile = join(directory, 'plugin.json');
      check(existsSync(manifestFile), 'copilot: plugin.json missing');
      if (existsSync(manifestFile)) {
        const manifest = readJson(manifestFile);
        check(manifest.$schema === CODEX_PLUGIN_SCHEMA, 'copilot: unexpected plugin schema URL');
        check(
          Object.keys(manifest).every((key) => codexFields.has(key)),
          'copilot: plugin.json has fields outside the Agent Plugins 1.0 schema',
        );
        check(sameJson(manifest, copilotManifest(target, version)), 'copilot: plugin.json is out of date');
      }
      if (existsSync(marketplaceFile)) {
        check(
          sameJson(readJson(marketplaceFile), copilotMarketplace(target, version)),
          'copilot: marketplace entry is out of date',
        );
      }
    } else {
      check(false, `${target.id}: no native manifest verifier is defined`);
    }
  }

  const expectedNativeCount = Object.keys(nativeLayouts).length;
  check(nativePlugins.length === expectedNativeCount, 'catalog.json: native plugin count mismatch');

  for (const skill of skills) {
    check(skill.path === `skills/${skill.name}`, `${skill.name}: unexpected skill path`);
    check(
      skill.upstream === `packages/${skill.package}/skills/${skill.name}`,
      `${skill.name}: unexpected upstream path`,
    );

    const flat = join(skillRoot, skill.name);
    const bundled = join(pluginRoot, skill.package, 'skills', skill.name);
    const flatSkill = join(flat, 'SKILL.md');
    check(existsSync(flatSkill), `${skill.name}: skills/${skill.name}/SKILL.md missing`);
    check(existsSync(join(bundled, 'SKILL.md')), `${skill.name}: bundled SKILL.md missing`);
    if (existsSync(flat) && existsSync(bundled)) {
      check(sameTree(flat, bundled), `${skill.name}: flat skill and bundled skill differ`);
    }
    if (existsSync(flatSkill)) {
      const frontmatter = skillFrontmatter(flatSkill);
      check(Boolean(frontmatter), `${skill.name}: SKILL.md has no YAML frontmatter`);
      if (frontmatter) {
        const nameMatch = frontmatter.match(/^name:\s*["']?([^"'\r\n]+?)["']?\s*$/m);
        check(nameMatch?.[1] === skill.name, `${skill.name}: frontmatter name does not match the folder`);
        check(/^description:/m.test(frontmatter), `${skill.name}: frontmatter has no description`);
      }
    }

    const expectedTargets = targets
      .filter(
        (target) =>
          target.skillDelivery === 'bundles' ||
          target.skillDelivery === 'plugin' ||
          (Array.isArray(target.enabledSkills) && target.enabledSkills.includes(skill.name)),
      )
      .map((target) => target.id)
      .sort(compareText);
    check(
      JSON.stringify(skill.targets) === JSON.stringify(expectedTargets),
      `${skill.name}: target list does not match the target descriptors`,
    );
  }

  for (const target of targets) {
    if (!Array.isArray(target.enabledSkills)) continue;
    for (const name of target.enabledSkills) {
      check(skills.some((skill) => skill.name === name), `${target.id}: unknown enabled skill ${name}`);
    }
  }

  const expectedTargetCounts = targets.map((target) => ({
    id: target.id,
    status: target.status,
    pluginCount: plugins.filter((plugin) => plugin.targets.includes(target.id)).length,
    skillCount: skills.filter((skill) => skill.targets.includes(target.id)).length,
  }));
  check(
    JSON.stringify(catalog.targets) === JSON.stringify(expectedTargetCounts),
    'catalog.json: target summary does not match the target descriptors',
  );

  check(Boolean(upstream.source), 'upstream.json: source missing');
  check(/^[0-9a-f]{40}$/.test(upstream.commit ?? ''), 'upstream.json: commit must be a 40-character SHA');
  check(typeof upstream.sourceDirty === 'boolean', 'upstream.json: sourceDirty must be boolean');
  check(upstream.license === 'MIT', 'upstream.json: license must be MIT');
  check(catalog.dshVersion === upstream.dshVersion, 'catalog.json and upstream.json disagree on the DSH version');

  const readme = readFileSync(join(repoRoot, 'README.md'), 'utf8').replaceAll('\r\n', '\n');
  const badgePattern = /<!-- badges:start -->[\s\S]*?<!-- badges:end -->/;
  const badgeMatch = readme.match(badgePattern);
  check(Boolean(badgeMatch), 'README.md: badge block missing');
  check(
    !/AGPL|vn-code project/i.test(readme),
    'README.md: license wording should describe this repository as MIT-licensed',
  );
  check(/^## Plugins$/m.test(readme), 'README.md: plugin table heading must be Plugins');
  check(
    /^## Third-party content the pack vendors$/m.test(readme),
    'README.md: third-party vendor notice section missing',
  );
  check(
    readme.includes('[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)'),
    'README.md: third-party notice should link to THIRD-PARTY-NOTICES.md',
  );
  if (badgeMatch) {
    check(
      badgeMatch[0] === badgeBlock(catalog.counts),
      'README.md: badge counts are stale; run the sync script',
    );
  }

  const license = readFileSync(join(repoRoot, 'LICENSE'), 'utf8');
  check(/^MIT License/m.test(license), 'LICENSE must be the MIT License');

  const noticesFile = join(repoRoot, 'THIRD-PARTY-NOTICES.md');
  check(existsSync(noticesFile), 'THIRD-PARTY-NOTICES.md missing');
  if (existsSync(noticesFile)) {
    check(
      !readFileSync(noticesFile, 'utf8').includes('AGPL-3.0-only'),
      'THIRD-PARTY-NOTICES.md still carries the old license',
    );
  }

  const staleLicenseFiles = [];
  function scanLicenseText(directory) {
    if (!existsSync(directory)) return;
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const full = join(directory, entry.name);
      if (entry.isDirectory()) scanLicenseText(full);
      else if (entry.isFile() && textExtensions.test(entry.name)) {
        if (readFileSync(full, 'utf8').includes('AGPL-3.0-only')) {
          staleLicenseFiles.push(relative(repoRoot, full).split(sep).join('/'));
        }
      }
    }
  }
  scanLicenseText(allPluginsRoot);
  check(staleLicenseFiles.length === 0, `Snapshot still mentions AGPL-3.0-only: ${staleLicenseFiles.join(', ')}`);

  if (failures.length > 0) {
    console.error(`Verification failed (${failures.length}):`);
    for (const failure of failures) console.error(`  - ${failure}`);
    process.exit(1);
  }

  console.log(
    `Verified ${plugins.length} plugins (${dshPlugins.length} DSH bundles + ${nativePlugins.length} native), ${skills.length} skills, ${targets.length} targets.`,
  );
  console.log('License, metadata, skill integrity, plugin manifests, marketplaces and README badges are consistent.');
}

try {
  main();
} catch (error) {
  console.error(`verify failed: ${error.message}`);
  process.exit(1);
}
