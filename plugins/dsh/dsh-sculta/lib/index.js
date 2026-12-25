/**
 * dsh-sculta — Sculta as a file-first surface for 3D work.
 *
 * One host-only row: eight sculta_* tools, four bundled skills, no tab, no
 * route, no client bundle, zero npm dependencies. Sculta is not bundled. The
 * user's installed CLI is used, or the official native build can be fetched
 * into a verified private OS-temp folder only by an explicit sculta_engine call.
 */

import { readFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { resolveEngine } from './engine.js'
import { TOOL_NAMES, buildTools } from './tools.js'

export const name = 'dsh-sculta'
export const inject = ['tools']

/** Kept in step with package.json by the package's own check. */
export const PLUGIN_VERSION = '0.1.0-alpha.1'

export const SKILL_FILES = [
  { name: 'sculta-modeling', file: '../skills/sculta-modeling/SKILL.md' },
  { name: 'sculta-visual-refinement', file: '../skills/sculta-visual-refinement/SKILL.md' },
  { name: 'sculta-engineering-checks', file: '../skills/sculta-engineering-checks/SKILL.md' },
  { name: 'sculta-delivery', file: '../skills/sculta-delivery/SKILL.md' },
]

export const CAPABILITIES = {
  tools: TOOL_NAMES,
  skills: SKILL_FILES.map((entry) => entry.name),
  exportFormats: ['glb', 'obj', 'stl', '3mf', 'step', 'stp'],
  engineSurfaces: ['native CLI on PATH or DSH_SCULTA_BIN', 'installed npm/WASM CLI (evaluation/render/export only)', 'official native release installed by sculta_engine into OS temp'],
  notBuilt: [
    'a bundled Sculta engine or copied Sculta skills',
    'installing into a system folder or changing PATH',
    'npx or any install on plugin startup',
    'a 3D viewer tab or client bundle',
    'persistent MCP sessions or background processes',
    'the Blender bridge, .blend/.fbx export, STEP input, or .sculta input to convert',
  ],
}

/** The row's shared dependencies, one per boot. */
export function createDeps(ctx, options = {}) {
  return {
    ctx,
    env: options.env ?? process.env,
    platform: options.platform ?? process.platform,
    arch: options.arch ?? process.arch,
    tmpdir: options.tmpdir ?? os.tmpdir(),
    fetch: options.fetch ?? globalThis.fetch,
    now: options.now ?? Date.now,
    log: {
      warn: (text) => ctx.logger?.warn?.('[dsh-sculta] ' + text),
      info: (text) => ctx.logger?.info?.('[dsh-sculta] ' + text),
    },
  }
}

/** The startup line only names discovery; it never probes or downloads. */
export function activationLine(found, tmpdir = os.tmpdir()) {
  if (!found) {
    return 'No Sculta engine found. sculta_engine can download an official native build into ' + path.join(tmpdir, 'dsh-sculta') + ' (explicit call only), or install Sculta yourself and set DSH_SCULTA_BIN.'
  }
  return 'Sculta engine: ' + found.command + ' (' + (found.surface === 'npm-wasm' ? 'npm/WASM CLI' : 'native CLI') + ', ' + found.source + ').'
}

export function parseSkillFile(text) {
  const normalized = String(text).replace(/\r\n?/g, '\n')
  const match = /^---\n([\s\S]*?)\n---\n?/.exec(normalized)
  if (!match) return { meta: {}, content: normalized.trim() }
  const meta = {}
  for (const line of match[1].split('\n')) {
    const entry = /^([A-Za-z][A-Za-z0-9_-]*):\s*(.*)$/.exec(line)
    if (!entry) continue
    let value = entry[2].trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1)
    meta[entry[1]] = value
  }
  return { meta, content: normalized.slice(match[0].length).trim() }
}

export function registerSkills(ctx, log) {
  const skills = typeof ctx.get === 'function' ? ctx.get('skills') : undefined
  if (skills === null || skills === undefined || typeof skills.register !== 'function') {
    log.warn('skill registry unavailable - the four bundled Sculta skills were not registered (the installers copy them into $DSH_HOME/skills)')
    return 0
  }
  let count = 0
  for (const entry of SKILL_FILES) {
    try {
      const file = fileURLToPath(new URL(entry.file, import.meta.url))
      const { meta, content } = parseSkillFile(readFileSync(file, 'utf8'))
      if (content.length === 0) {
        log.warn('skill file is empty: ' + entry.file)
        continue
      }
      const skillName = typeof meta.name === 'string' && meta.name.length > 0 ? meta.name : entry.name
      ctx.effect(
        () =>
          skills.register({
            name: skillName,
            description: typeof meta.description === 'string' ? meta.description : '',
            whenToUse: typeof meta.whenToUse === 'string' ? meta.whenToUse : undefined,
            content,
            provider: 'dsh-sculta',
            source: 'bundled',
            path: file,
            resourceBase: { kind: 'directory', path: path.dirname(file) },
          }),
        'dsh-sculta: skill ' + skillName,
      )
      count += 1
    } catch (error) {
      log.warn('could not register skill ' + entry.name + ': ' + (error && error.message ? error.message : String(error)))
    }
  }
  return count
}

export function apply(ctx) {
  const deps = createDeps(ctx)
  deps.log.info(activationLine(resolveEngine({ env: deps.env, platform: deps.platform, arch: deps.arch, tmpdir: deps.tmpdir }), deps.tmpdir))
  const skillCount = registerSkills(ctx, deps.log)
  deps.log.info('registered ' + skillCount + ' bundled skill(s)')
  for (const tool of buildTools(deps)) {
    ctx.effect(() => ctx.tools.register(tool), 'dsh-sculta: tool ' + tool.name)
  }
}

export const __internals = {
  buildTools,
  createDeps,
  registerSkills,
  parseSkillFile,
  activationLine,
  resolveEngine,
  CAPABILITIES,
  PLUGIN_VERSION,
  SKILL_FILES,
}
