/**
 * The dsh-sculta tools: a file-first modeling loop over an installed Sculta
 * CLI, plus one explicit lifecycle tool for a checksum-verified temporary
 * engine. No tool passes a caller's string through a shell and no tool accepts
 * arbitrary CLI flags.
 */

import { randomUUID } from 'node:crypto'
import {
  closeSync,
  existsSync,
  openSync,
  readFileSync,
  readSync,
  renameSync,
  rmSync,
  statSync,
} from 'node:fs'
import path from 'node:path'

import {
  DEFAULT_TIMEOUT_MS,
  DEFAULT_VERSION,
  MAX_TIMEOUT_MS,
  childEnvironment,
  describeEngine,
  installManagedEngine,
  managedRoot,
  missingEngineText,
  probeEngine,
  removeManagedEngines,
  resolveEngine,
  runSculta,
} from './engine.js'
import {
  ensureParent,
  relativeToWorkspace,
  scopeDirectoryPath,
  scopeInputPath,
  scopeOutputPath,
} from './paths.js'

const ANSWER_CHARS = 28_000
const SPEC_CHARS = 100_000
const UNITS = ['m', 'cm', 'mm', 'um', 'in', 'ft']
const VIEWS = ['quad', 'front', 'back', 'right', 'left', 'top', 'iso']
const MODES = ['shaded', 'section', 'wire', 'scale']
const PROFILES = ['general', 'mechanical', 'print', 'visual']
const PIVOTS = ['origin', 'center', 'base']
const EXPORT_FORMATS = new Set(['glb', 'obj', 'stl', '3mf', 'step', 'stp'])
const INSPECT_FORMATS = new Set(['glb', 'gltf', 'obj', 'stl', '3mf', 'ply', 'off', 'usda', 'usdz', 'dae', 'amf', 'x3d', 'wrl', 'fbx', 'vox', 'dxf', 'svg'])
const CONVERT_INPUT = new Set(['glb', 'gltf', 'obj', 'stl', '3mf', 'ply', 'off', 'usda', 'usdz', 'dae', 'amf', 'x3d', 'wrl', 'vox', 'dxf', 'svg'])
const CONVERT_OUTPUT = new Set(['glb', 'gltf', 'obj', 'stl', '3mf', 'ply', 'off', 'usda', 'usdz', 'dae', 'amf', 'x3d', 'wrl', 'vox', 'dxf', 'step', 'stp', 'svg', 'png', 'sculta'])

const OUTPUT = {
  schema: {
    type: 'object',
    properties: { text: { type: 'string' }, view: { type: 'object' } },
    required: ['text', 'view'],
  },
  render: (_args, value) => [{ type: 'text', text: value.text }],
  presentationMeta: (_args, value) => value.view,
}

function clip(text, max = ANSWER_CHARS) {
  const value = String(text === undefined || text === null ? '' : text)
  if (value.length <= max) return value
  return value.slice(0, max) + '\n\u2026 [' + (value.length - max) + ' more characters; the answer is cut]'
}

function messageOf(error) {
  return String(error && error.message ? error.message : error)
}

function refused(text, extra = {}) {
  return { text, view: { ok: false, ...extra } }
}

function timeoutOf(args) {
  const wanted = typeof args.timeoutMs === 'number' && Number.isFinite(args.timeoutMs) ? args.timeoutMs : DEFAULT_TIMEOUT_MS
  return Math.max(1000, Math.min(wanted, MAX_TIMEOUT_MS))
}

function workspaceOf(ctx, exec, sessionId) {
  const header = exec && exec.agent && exec.agent.session ? exec.agent.session.header : undefined
  if (header && typeof header.cwd === 'string' && header.cwd !== '') return header.cwd
  try {
    const sessions = typeof ctx.get === 'function' ? ctx.get('sessions') : undefined
    const live = sessions && typeof sessions.get === 'function' && sessionId !== '' ? sessions.get(sessionId) : undefined
    const cwd = live && live.header ? live.header.cwd : undefined
    if (typeof cwd === 'string' && cwd !== '') return cwd
  } catch {
    // no live session record is available
  }
  return ''
}

function workspaceFor(ctx, exec) {
  const session = exec && exec.agent ? exec.agent.session : undefined
  return workspaceOf(ctx, exec, session && typeof session.id === 'string' ? session.id : '')
}

function engineFor(deps) {
  return resolveEngine({ env: deps.env, platform: deps.platform, arch: deps.arch, tmpdir: deps.tmpdir })
}

function missing(deps) {
  return refused(missingEngineText({ tmpdir: deps.tmpdir }), { missingEngine: true })
}

function invocationEnv(deps) {
  return childEnvironment(deps.env, deps.platform)
}

function parseJson(text) {
  const raw = String(text ?? '').trim()
  if (raw === '') return null
  try {
    return JSON.parse(raw)
  } catch {
    // A warning can precede the one JSON document; try each non-empty line.
  }
  const lines = raw.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    if (!lines[index].startsWith('{')) continue
    try {
      return JSON.parse(lines[index])
    } catch {
      // keep looking for an earlier document
    }
  }
  return null
}

function processText(ran, fallback = '') {
  const stdout = String(ran.stdout ?? '').trim()
  const stderr = String(ran.stderr ?? '').trim()
  if (stdout !== '' && stderr !== '') return stdout + '\n' + stderr
  return stdout || stderr || fallback
}

function processFailure(label, ran) {
  const parts = [label + ' exited with code ' + ran.code + '.']
  if (ran.timedOut) parts.push('The command timed out.')
  if (ran.overflow) parts.push('The command produced more output than the tool accepts.')
  if (ran.signal) parts.push('Signal: ' + ran.signal + '.')
  const text = processText(ran)
  if (text !== '') parts.push(text)
  return clip(parts.join('\n'))
}

function parseFailure(label, ran) {
  return label + ' did not return a readable JSON report (exit code ' + ran.code + ').\n' + clip(processText(ran))
}

function listText(title, rows) {
  if (!Array.isArray(rows) || rows.length === 0) return ''
  return '\n' + title + ':\n' + rows.map((row) => '- ' + (typeof row === 'string' ? row : JSON.stringify(row))).join('\n')
}

function observationText(parsed, ran, label) {
  if (!parsed || typeof parsed !== 'object') return processText(ran, label)
  const lines = []
  if (typeof parsed.text === 'string' && parsed.text.trim() !== '') lines.push(parsed.text.trim())
  else lines.push(label)
  if (parsed.elapsed_ms !== undefined) lines.push('elapsed: ' + parsed.elapsed_ms + ' ms')
  if (parsed.boolean_approximate === true) lines.push('warning: a Boolean operation used a shifted tool; this scene is not strict geometry.')
  const warnings = Array.isArray(parsed.warnings) ? parsed.warnings : []
  if (warnings.length > 0) lines.push('warnings:\n' + warnings.map((warning) => '- ' + (typeof warning === 'string' ? warning : JSON.stringify(warning))).join('\n'))
  if (parsed.lint && typeof parsed.lint === 'object') {
    const lint = parsed.lint
    lines.push('critique: ' + (lint.clean === true ? 'clean' : 'not clean') + '; findings=' + (Array.isArray(lint.findings) ? lint.findings.length : 0) + '; contacts=' + (Array.isArray(lint.contacts) ? lint.contacts.length : 0))
    if (Array.isArray(lint.findings) && lint.findings.length > 0) lines.push(clip(lint.findings.map((finding) => JSON.stringify(finding)).join('\n'), 8000))
  }
  return clip(lines.join('\n'))
}

/** Add `--no-fs`, or `--fs-root DIR`, to a command that evaluates source. */
function fsArgs(args, scope) {
  if (typeof args.fsRoot === 'string' && args.fsRoot.trim() !== '') {
    const dir = scopeDirectoryPath(args.fsRoot, { workspace: scope.workspace, allowRoot: args.allowRoot })
    return ['--fs-root', dir.path]
  }
  return ['--no-fs']
}

function sourceArgs(args, scope) {
  const argv = []
  if (typeof args.unit === 'string') argv.push('--unit', args.unit)
  if (typeof args.dialect === 'string') argv.push('--dialect', args.dialect)
  argv.push(...fsArgs(args, scope))
  return argv
}

function validateEnum(value, allowed, label) {
  if (value !== undefined && !allowed.includes(value)) throw new Error(label + ' must be one of: ' + allowed.join(', ') + '.')
}

function validateNumber(value, label, { min = -Infinity, max = Infinity, integer = false } = {}) {
  if (value === undefined) return undefined
  if (typeof value !== 'number' || !Number.isFinite(value) || (integer && !Number.isInteger(value)) || value < min || value > max) {
    throw new Error(label + ' must be ' + (integer ? 'an integer ' : 'a number ') + 'from ' + min + ' to ' + max + '.')
  }
  return value
}

function extOf(file) {
  return path.extname(file).toLowerCase().replace(/^\./, '')
}

function stageFor(final) {
  const extension = path.extname(final)
  return path.join(path.dirname(final), '.dsh-sculta-' + randomUUID() + extension)
}

function cleanStage(file) {
  if (!file) return
  try {
    if (existsSync(file)) rmSync(file, { force: true })
  } catch {
    // best effort
  }
}

/** Publish a completed staged file, keeping the old file until the new one is in place. */
function publish(stage, final, overwrite) {
  if (existsSync(final) && !overwrite) throw new Error('output already exists: ' + final + ' (pass overwrite: true to replace it)')
  let backup = null
  if (existsSync(final)) {
    backup = final + '.dsh-sculta-backup-' + randomUUID()
    renameSync(final, backup)
  }
  try {
    renameSync(stage, final)
  } catch (error) {
    if (backup && existsSync(backup) && !existsSync(final)) {
      try {
        renameSync(backup, final)
      } catch {
        // the original remains at backup and is named below
      }
    }
    throw error
  }
  if (backup) {
    try {
      rmSync(backup, { force: true })
    } catch {
      // the replacement succeeded; a stale backup is not a failed export
    }
  }
}

function readHead(file, bytes) {
  const handle = openSync(file, 'r')
  try {
    const buffer = Buffer.alloc(bytes)
    const count = readSync(handle, buffer, 0, bytes, 0)
    return buffer.subarray(0, count)
  } finally {
    closeSync(handle)
  }
}

function pngInfo(file) {
  const head = readHead(file, 24)
  if (head.length < 24 || head.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error('render did not produce a PNG')
  if (head.subarray(12, 16).toString('ascii') !== 'IHDR') throw new Error('PNG has no IHDR header')
  return { width: head.readUInt32BE(16), height: head.readUInt32BE(20) }
}

function svgLooksValid(file) {
  const text = readFileSync(file, 'utf8')
  if (!/<svg\b/i.test(text)) throw new Error('blueprint did not produce an SVG document')
}

function describeArtifact(file, extension) {
  const extensionName = String(extension).toLowerCase()
  const bytes = statSync(file).size
  if (bytes <= 0) throw new Error('the engine reported success but wrote an empty ' + extensionName + ' file')
  if (extensionName === 'glb') {
    const head = readHead(file, 12)
    if (head.length < 12 || head.subarray(0, 4).toString('ascii') !== 'glTF') throw new Error('the GLB header is missing')
    if (head.readUInt32LE(4) !== 2) throw new Error('the GLB is not glTF version 2')
    if (head.readUInt32LE(8) !== bytes) throw new Error('the GLB length does not match its header')
  } else if (extensionName === 'stl') {
    const head = readHead(file, 84)
    const binary = head.length === 84 && bytes === 84 + 50 * head.readUInt32LE(80)
    const ascii = /^\s*solid\b/i.test(head.toString('utf8'))
    if (!binary && !ascii) throw new Error('the STL is neither a complete binary STL nor ASCII STL')
  } else if (extensionName === '3mf') {
    const head = readHead(file, 4)
    if (head.length < 4 || head.subarray(0, 2).toString('ascii') !== 'PK') throw new Error('the 3MF is not an OPC ZIP container')
  } else if (extensionName === 'step' || extensionName === 'stp') {
    const text = readHead(file, 256).toString('utf8').trimStart()
    if (!text.startsWith('ISO-10303-21')) throw new Error('the STEP file has no ISO-10303-21 header')
  } else if (extensionName === 'png') {
    return { bytes, ...pngInfo(file) }
  } else if (extensionName === 'svg') {
    svgLooksValid(file)
  }
  return { bytes }
}

function artifactLabel(format) {
  return format === 'png' ? 'PNG preview' : format === 'svg' ? 'SVG output' : format.toUpperCase() + ' file'
}

function statusTool(deps) {
  return {
    name: 'sculta_status',
    description:
      'Report which Sculta engine this row will use, its path, version, and whether it is a native or npm/WASM CLI. It is read-only and does not download. If no engine is found, call `sculta_engine` action install or install official Sculta yourself.',
    parameters: { type: 'object', additionalProperties: false, properties: {} },
    output: OUTPUT,
    presentCall: () => ({ card: 'generic', title: 'Sculta status', kind: 'other' }),
    presentResult: (_args, result) => ({ card: 'generic', title: 'Sculta status', content: result && result.text ? result.text : '' }),
    async execute() {
      const engine = engineFor(deps)
      if (!engine) return missing(deps)
      const checked = await probeEngine(engine, { env: deps.env, timeoutMs: 20_000 })
      const ok = checked.probe.code === 0 && checked.version !== ''
      const managed = managedRoot(deps.tmpdir)
      const lines = [
        'Selected engine: ' + describeEngine(engine),
        'path: ' + engine.path,
        'version: ' + (checked.version || '(no version answer)'),
        'surface: ' + (engine.surface === 'npm-wasm' ? 'installed npm/WASM CLI - evaluation and export only; inspect and convert need native' : 'native CLI - all row tools available'),
        'managed temporary root: ' + managed + ' (exists: ' + (existsSync(managed) ? 'yes' : 'no') + ')',
        'DSH_SCULTA_BIN overrides discovery; an installed managed copy is preferred over PATH.',
      ]
      if (!ok) lines.push('', 'The selected program did not answer `--version` as Sculta. Check DSH_SCULTA_BIN or remove the managed copy with sculta_engine.')
      return {
        text: lines.join('\n'),
        view: {
          ok,
          engine: { path: engine.path, command: engine.command, source: engine.source, surface: engine.surface, version: checked.version, managed: engine.managed === true },
          managedRoot: managed,
          probe: checked.probe,
        },
      }
    },
  }
}

function engineTool(deps) {
  return {
    name: 'sculta_engine',
    description: [
      'Manage the plugin\'s own temporary copy of official Sculta. It never changes a system installation, PATH, or DSH_SCULTA_BIN target.',
      'action "install" downloads the official GitHub release archive and its .sha256 file, verifies the digest, extracts Sculta into the OS temp folder, and checks `sculta --version`. It needs confirm: "install". Ask the user before downloading; nothing is fetched on plugin startup or by other tools.',
      'action "remove" deletes only the plugin-managed temp folder and needs confirm: "remove". The source model files and exported artifacts are never touched.',
    ].join('\n'),
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['action'],
      properties: {
        action: { type: 'string', enum: ['install', 'remove'], description: 'install into temp or remove what this plugin installed.' },
        confirm: { type: 'string', description: 'Repeat "install" or "remove" to confirm that action.' },
        version: { type: 'string', description: 'Official release version for install, e.g. v0.5.1. Default: ' + DEFAULT_VERSION + '.' },
        timeoutMs: { type: 'number', description: 'Deadline for verifying the downloaded executable, at most ' + MAX_TIMEOUT_MS + '.' },
      },
    },
    output: OUTPUT,
    presentCall: (args) => ({ card: 'generic', title: 'Sculta engine: ' + String(args && args.action ? args.action : ''), kind: 'other' }),
    presentResult: (_args, result) => ({ card: 'generic', title: 'Sculta engine', content: result && result.text ? result.text : '' }),
    async execute(args) {
      if (args.action !== 'install' && args.action !== 'remove') return refused('sculta_engine action must be "install" or "remove".')
      if (args.action === 'install' && args.confirm !== 'install') {
        return refused('Installation downloads from GitHub and writes into temporary storage. Call sculta_engine with action "install" and confirm "install" after the user agrees.')
      }
      if (args.action === 'remove' && args.confirm !== 'remove') {
        return refused('Run sculta_engine action "remove" with confirm "remove" to erase the plugin-managed temp copy.')
      }
      try {
        if (args.action === 'install') {
          const result = await installManagedEngine({
            version: args.version ?? DEFAULT_VERSION,
            platform: deps.platform,
            arch: deps.arch,
            tmpdir: deps.tmpdir,
            env: deps.env,
            fetchImpl: deps.fetch,
            timeoutMs: timeoutOf(args),
            now: deps.now,
          })
          const text = [
            result.status === 'already-installed' ? 'The managed Sculta engine was already installed and verified.' : 'Installed official Sculta into the plugin-managed temporary folder.',
            'version: ' + result.version,
            'path: ' + result.path,
            'asset: ' + result.asset,
            'checksum: ' + result.checksum + ' (' + (result.verification || 'release SHA-256 checked') + ')',
            'Storage is temporary; call sculta_engine action "remove" with confirm "remove" to erase it.',
          ].join('\n')
          return { text, view: { ok: true, ...result, managedRoot: managedRoot(deps.tmpdir) } }
        }
        const removed = removeManagedEngines({ tmpdir: deps.tmpdir })
        if (!removed.removed) {
          return { text: 'No plugin-managed Sculta temp install was present. ' + removed.path + ' was not changed.', view: { ok: true, ...removed } }
        }
        return { text: 'Erased the plugin-managed Sculta temporary folder: ' + removed.path + '\nNo system Sculta installation was changed.', view: { ok: true, ...removed } }
      } catch (error) {
        return refused('sculta_engine: ' + messageOf(error), { action: args.action })
      }
    },
  }
}

function specTool(deps) {
  return {
    name: 'sculta_spec',
    description:
      'Read the language reference compiled into the installed Sculta CLI (`sculta spec`), or a focused topic such as patterns, stdlib, limits, scene, deform, curves, uv, remesh, or normals. Use this instead of relying on remembered syntax; it matches the engine version.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        topic: { type: 'string', description: 'Optional topic name from the installed spec, e.g. patterns or limits.' },
        dialect: { type: 'string', enum: ['pipe', 'compact'], description: 'Language dialect. Default pipe.' },
        gbnf: { type: 'boolean', description: 'Return the constrained-decoding grammar instead of prose.' },
        timeoutMs: { type: 'number', description: 'Deadline. Default ' + DEFAULT_TIMEOUT_MS + ', at most ' + MAX_TIMEOUT_MS + '.' },
      },
    },
    output: OUTPUT,
    presentCall: (args) => ({ card: 'generic', title: 'Sculta reference', kind: 'other', summary: String(args && args.topic ? args.topic : 'full spec') }),
    presentResult: (_args, result) => ({ card: 'generic', title: 'Sculta reference', content: result && result.text ? result.text : '' }),
    async execute(args) {
      const engine = engineFor(deps)
      if (!engine) return missing(deps)
      if (typeof args.topic === 'string' && args.topic !== '' && !/^[a-z][a-z0-9-]{0,30}$/.test(args.topic)) {
        return refused('A topic is one lowercase word such as patterns or limits.')
      }
      const argv = ['spec']
      if (typeof args.topic === 'string' && args.topic !== '') argv.push('--topic', args.topic)
      if (typeof args.dialect === 'string') argv.push('--dialect', args.dialect)
      if (args.gbnf === true) argv.push('--gbnf')
      const ran = await runSculta(engine, argv, { env: invocationEnv(deps), timeoutMs: timeoutOf(args), maxBytes: 4 * 1024 * 1024 })
      if (ran.code !== 0) return refused(processFailure('sculta spec', ran), { exitCode: ran.code })
      const full = ran.stdout.trimEnd()
      return {
        text: clip(full, SPEC_CHARS),
        view: { ok: true, characters: full.length, truncated: full.length > SPEC_CHARS, topic: args.topic ?? null, gbnf: args.gbnf === true, dialect: args.dialect ?? 'pipe' },
      }
    },
  }
}

function evalTool(deps, ctx) {
  return {
    name: 'sculta_eval',
    description: [
      'Evaluate a `.sculta` source file in the workspace with the installed Sculta engine and return its structured observation: per-part volume, size, bounding box, watertightness, manifold checks, warnings and diff.',
      'Strict mode is the default and rejects invalid solids. `critique: true` adds deterministic craftsmanship lint and the assembly contact graph. Evaluation writes no model output; use sculta_render and sculta_export for files.',
      'Source evaluation has no filesystem access unless `fsRoot` names an allowed import directory. `allowRoot` authorizes another folder for this call.',
    ].join('\n'),
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['file'],
      properties: {
        file: { type: 'string', description: 'Workspace `.sculta` source file to evaluate.' },
        strict: { type: 'boolean', description: 'Reject non-watertight, non-manifold or otherwise invalid results. Default true.' },
        critique: { type: 'boolean', description: 'Add deterministic lint findings and pairwise assembly contacts.' },
        profile: { type: 'string', enum: PROFILES, description: 'Lint threshold profile; most useful with critique.' },
        unit: { type: 'string', enum: UNITS, description: 'Initial model unit before evaluating the script. Default m; scripts can declare units().' },
        dialect: { type: 'string', enum: ['pipe', 'compact'], description: 'Language dialect. Default pipe.' },
        fsRoot: { type: 'string', description: 'Allowed directory for script load/import. Omit for no filesystem access.' },
        allowRoot: { type: 'string', description: 'An extra folder authorized for this call.' },
        timeoutMs: { type: 'number', description: 'Deadline. Default ' + DEFAULT_TIMEOUT_MS + ', at most ' + MAX_TIMEOUT_MS + '.' },
      },
    },
    output: OUTPUT,
    presentCall: (args) => ({ card: 'generic', title: 'Evaluate Sculta model', kind: 'other', summary: String(args && args.file ? args.file : '') }),
    presentResult: (_args, result) => ({ card: 'generic', title: 'Sculta evaluation', content: result && result.text ? result.text : '' }),
    async execute(args, exec) {
      const engine = engineFor(deps)
      if (!engine) return missing(deps)
      try {
        validateEnum(args.profile, PROFILES, 'profile')
        validateEnum(args.unit, UNITS, 'unit')
        validateEnum(args.dialect, ['pipe', 'compact'], 'dialect')
        const workspace = workspaceFor(ctx, exec)
        const source = scopeInputPath(args.file, { workspace, allowRoot: args.allowRoot })
        if (extOf(source.path) !== 'sculta') return refused('sculta_eval needs a `.sculta` source file, not ' + path.basename(source.path) + '.')
        const strict = args.strict !== false
        const argv = ['eval', '--json', strict ? '--strict' : '--no-strict']
        if (args.critique === true) argv.push('--critique')
        if (typeof args.profile === 'string') argv.push('--profile', args.profile)
        argv.push(...sourceArgs(args, source))
        argv.push('--', source.path)
        const ran = await runSculta(engine, argv, { env: invocationEnv(deps), cwd: source.workspace, timeoutMs: timeoutOf(args) })
        const parsed = parseJson(ran.stdout)
        if (!parsed) return refused(parseFailure('sculta eval', ran), { exitCode: ran.code })
        const ok = ran.code === 0 && parsed.ok !== false
        const label = ok ? 'Sculta evaluated the source.' : 'Sculta did not accept the source.'
        return {
          text: clip(label + '\n' + observationText(parsed, ran, '') + (ran.code !== 0 ? '\nexit code: ' + ran.code : '')),
          view: { ok, exitCode: ran.code, strict, critique: args.critique === true, observation: parsed },
        }
      } catch (error) {
        return refused('sculta_eval: ' + messageOf(error))
      }
    },
  }
}

function renderTool(deps, ctx) {
  return {
    name: 'sculta_render',
    description: [
      'Evaluate a `.sculta` source and write a PNG studio preview or SVG engineering blueprint into the workspace, then return the file path and its measured image dimensions or SVG validation. Look at the PNG after rendering; a written file is not a judgement about the design.',
      'A preview defaults to the whole named scene. Choose view quad/front/back/right/left/top/iso, mode shaded/section/wire/scale, and size. A blueprint uses the orthogonal SVG drawing instead. Existing outputs are not overwritten without `overwrite: true`.',
    ].join('\n'),
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['file', 'out'],
      properties: {
        file: { type: 'string', description: 'Workspace `.sculta` source file.' },
        out: { type: 'string', description: 'Destination PNG (preview) or SVG (blueprint) inside the workspace.' },
        kind: { type: 'string', enum: ['preview', 'blueprint'], description: 'preview = PNG studio render; blueprint = SVG orthographic drawing. Default preview.' },
        scene: { type: 'boolean', description: 'Render all named parts as one scene. Default true.' },
        view: { type: 'string', enum: VIEWS, description: 'Preview camera. Default quad.' },
        size: { type: 'number', description: 'Preview PNG edge size in pixels, 32 to 2048. Default 512.' },
        mode: { type: 'string', enum: MODES, description: 'Preview diagnostic mode. Default shaded.' },
        aa: { type: 'boolean', description: 'Use 2x supersampled antialiasing for a PNG preview.' },
        callouts: { type: 'boolean', description: 'Add bore/bolt-circle callouts to an SVG blueprint.' },
        unit: { type: 'string', enum: UNITS, description: 'Initial model unit. Default m.' },
        dialect: { type: 'string', enum: ['pipe', 'compact'], description: 'Language dialect. Default pipe.' },
        fsRoot: { type: 'string', description: 'Allowed directory for script load/import. Omit for no filesystem access.' },
        overwrite: { type: 'boolean', description: 'Replace an existing destination file. Default false.' },
        allowRoot: { type: 'string', description: 'An extra folder authorized for this call.' },
        timeoutMs: { type: 'number', description: 'Deadline. Default ' + DEFAULT_TIMEOUT_MS + ', at most ' + MAX_TIMEOUT_MS + '.' },
      },
    },
    output: OUTPUT,
    presentCall: (args) => ({ card: 'generic', title: 'Render Sculta model', kind: 'other', summary: String(args && args.out ? args.out : '') }),
    presentResult: (_args, result) => ({ card: 'generic', title: 'Sculta render', content: result && result.text ? result.text : '' }),
    async execute(args, exec) {
      const engine = engineFor(deps)
      if (!engine) return missing(deps)
      let stage = ''
      try {
        const kind = args.kind ?? 'preview'
        validateEnum(kind, ['preview', 'blueprint'], 'kind')
        validateEnum(args.view, VIEWS, 'view')
        validateEnum(args.mode, MODES, 'mode')
        validateEnum(args.unit, UNITS, 'unit')
        validateEnum(args.dialect, ['pipe', 'compact'], 'dialect')
        const size = validateNumber(args.size, 'size', { min: 32, max: 2048, integer: true }) ?? 512
        const workspace = workspaceFor(ctx, exec)
        const source = scopeInputPath(args.file, { workspace, allowRoot: args.allowRoot })
        if (extOf(source.path) !== 'sculta') return refused('sculta_render needs a `.sculta` source file.')
        const extension = kind === 'preview' ? 'png' : 'svg'
        if (extOf(args.out) !== extension) return refused(kind + ' output must end in .' + extension + '.')
        const output = scopeOutputPath(args.out, { workspace: source.workspace, allowRoot: args.allowRoot })
        if (output.existed && args.overwrite !== true) return refused('Output already exists: ' + output.path + '. Pass overwrite: true to replace it.')
        if (output.path === source.path) return refused('The render destination cannot be the source file.')
        ensureParent(output)
        stage = stageFor(output.path)
        const argv = [kind === 'preview' ? 'render' : 'draw', '--strict']
        if (args.scene !== false) argv.push('--scene')
        argv.push(...sourceArgs(args, source))
        if (kind === 'preview') {
          argv.push('--out', stage, '--view', args.view ?? 'quad', '--size', String(size), '--mode', args.mode ?? 'shaded')
          if (args.aa === true) argv.push('--aa')
        } else {
          argv.push('--out', stage)
          if (args.callouts === true) argv.push('--callouts')
        }
        argv.push('--', source.path)
        const ran = await runSculta(engine, argv, { env: invocationEnv(deps), cwd: source.workspace, timeoutMs: timeoutOf(args) })
        if (ran.code !== 0) return refused(processFailure('sculta ' + (kind === 'preview' ? 'render' : 'draw'), ran), { exitCode: ran.code, kind })
        if (!existsSync(stage)) return refused('Sculta reported success but did not write the requested ' + extension + ' output.')
        const metrics = kind === 'preview' ? pngInfo(stage) : (svgLooksValid(stage), {})
        publish(stage, output.path, args.overwrite === true)
        stage = ''
        const detail = kind === 'preview' ? metrics.width + 'x' + metrics.height + ' PNG' : 'SVG blueprint'
        return {
          text: 'Sculta ' + kind + ' written: ' + relativeToWorkspace(output.path, source.workspace) + '\n' + detail + ' — ' + statSync(output.path).size + ' bytes\n' + (kind === 'preview' ? 'Open it with the image viewer or read_image; the file being present does not establish that the design looks right.' : 'Inspect the blueprint or render a PNG to review the design.'),
          view: { ok: true, kind, file: output.path, bytes: statSync(output.path).size, ...metrics, scene: args.scene !== false },
        }
      } catch (error) {
        return refused('sculta_render: ' + messageOf(error))
      } finally {
        cleanStage(stage)
      }
    },
  }
}

function exportTool(deps, ctx) {
  return {
    name: 'sculta_export',
    description: [
      'Evaluate a `.sculta` source and export it as GLB, OBJ, STL, 3MF or STEP (`.glb`, `.obj`, `.stl`, `.3mf`, `.step`/`.stp`) inside the workspace. The format comes from the destination extension.',
      'Defaults to the whole named scene (`scene: true`) and strict evaluation. The written file is checked at its header; when the native `inspect` command exists the tool also reads the exported model back. This does not invoke Blender or write `.blend`/`.fbx`.',
    ].join('\n'),
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['file', 'out'],
      properties: {
        file: { type: 'string', description: 'Workspace `.sculta` source file.' },
        out: { type: 'string', description: 'Destination mesh file inside the workspace. Extension chooses format.' },
        scene: { type: 'boolean', description: 'Export all named parts. Default true. False exports only the last-modified part.' },
        strict: { type: 'boolean', description: 'Require strict invariants. Default true; false is explicit and reported.' },
        unit: { type: 'string', enum: UNITS, description: 'Initial model unit. Default m.' },
        dialect: { type: 'string', enum: ['pipe', 'compact'], description: 'Language dialect. Default pipe.' },
        fsRoot: { type: 'string', description: 'Allowed directory for script load/import. Omit for no filesystem access.' },
        overwrite: { type: 'boolean', description: 'Replace an existing destination file. Default false.' },
        allowRoot: { type: 'string', description: 'An extra folder authorized for this call.' },
        timeoutMs: { type: 'number', description: 'Deadline. Default ' + DEFAULT_TIMEOUT_MS + ', at most ' + MAX_TIMEOUT_MS + '.' },
      },
    },
    output: OUTPUT,
    presentCall: (args) => ({ card: 'generic', title: 'Export Sculta model', kind: 'other', summary: String(args && args.out ? args.out : '') }),
    presentResult: (_args, result) => ({ card: 'generic', title: 'Sculta export', content: result && result.text ? result.text : '' }),
    async execute(args, exec) {
      const engine = engineFor(deps)
      if (!engine) return missing(deps)
      let stage = ''
      try {
        validateEnum(args.unit, UNITS, 'unit')
        validateEnum(args.dialect, ['pipe', 'compact'], 'dialect')
        const workspace = workspaceFor(ctx, exec)
        const source = scopeInputPath(args.file, { workspace, allowRoot: args.allowRoot })
        if (extOf(source.path) !== 'sculta') return refused('sculta_export needs a `.sculta` source file.')
        const extension = extOf(args.out)
        if (!EXPORT_FORMATS.has(extension)) return refused('sculta_export writes one of: ' + [...EXPORT_FORMATS].join(', ') + '. Use sculta_convert for other formats.')
        const output = scopeOutputPath(args.out, { workspace: source.workspace, allowRoot: args.allowRoot })
        if (output.existed && args.overwrite !== true) return refused('Output already exists: ' + output.path + '. Pass overwrite: true to replace it.')
        if (output.path === source.path) return refused('The export destination cannot be the source file.')
        ensureParent(output)
        stage = stageFor(output.path)
        const strict = args.strict !== false
        const argv = ['eval', '--json', strict ? '--strict' : '--no-strict']
        if (args.scene !== false) argv.push('--scene')
        argv.push(...sourceArgs(args, source))
        argv.push('--out', stage, '--', source.path)
        const ran = await runSculta(engine, argv, { env: invocationEnv(deps), cwd: source.workspace, timeoutMs: timeoutOf(args) })
        const parsed = parseJson(ran.stdout)
        if (!parsed) return refused(parseFailure('sculta export', ran), { exitCode: ran.code })
        if (ran.code !== 0) return refused(processFailure('sculta export', ran), { exitCode: ran.code, observation: parsed })
        if (!existsSync(stage)) return refused('Sculta reported success but did not write the requested ' + extension + ' file.', { observation: parsed })
        const artifact = describeArtifact(stage, extension)
        publish(stage, output.path, args.overwrite === true)
        stage = ''
        let inspection = null
        let verification = 'file header and size checked'
        if (engine.surface === 'native' && INSPECT_FORMATS.has(extension)) {
          const readBack = await runSculta(engine, ['inspect', '--json', output.path], { env: invocationEnv(deps), cwd: source.workspace, timeoutMs: Math.min(timeoutOf(args), 30_000), maxBytes: 8 * 1024 * 1024 })
          if (readBack.code === 0) {
            inspection = parseJson(readBack.stdout)
            verification = inspection ? 'file header checked and native inspect read the model back' : 'file header checked; inspect did not return JSON'
          } else {
            verification += '; native inspect did not complete (see inspection error)'
            inspection = { ok: false, text: clip(processText(readBack), 1000) }
          }
        } else if (engine.surface !== 'native') {
          verification += '; inspect is unavailable in the npm/WASM CLI'
        }
        const lines = [
          'Sculta exported ' + artifactLabel(extension) + ': ' + relativeToWorkspace(output.path, source.workspace),
          artifact.bytes + ' bytes; scene=' + (args.scene !== false) + '; strict=' + strict + '; verification: ' + verification,
          observationText(parsed, ran, 'Evaluation succeeded.'),
        ]
        if (inspection && inspection.ok === true) lines.push('read-back invariants: ' + JSON.stringify(inspection.invariants ?? {}))
        if (inspection && inspection.ok === false) lines.push('inspect: ' + clip(inspection.text ?? 'failed', 1000))
        return {
          text: clip(lines.join('\n')),
          view: { ok: true, file: output.path, format: extension, bytes: artifact.bytes, scene: args.scene !== false, strict, observation: parsed, inspection },
        }
      } catch (error) {
        return refused('sculta_export: ' + messageOf(error))
      } finally {
        cleanStage(stage)
      }
    },
  }
}

function inspectTool(deps, ctx) {
  return {
    name: 'sculta_inspect',
    description:
      'Inspect a mesh or 2D profile file with `sculta inspect --json` and return invariants and geometric features such as planes, bores, bosses, symmetry, and wall-thickness estimates. Native Sculta only; an installed npm/WASM CLI is reported as missing this capability. Input must be in the workspace.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['file'],
      properties: {
        file: { type: 'string', description: 'Existing mesh/profile inside the workspace.' },
        unit: { type: 'string', enum: UNITS, description: 'Unit to apply while inspecting (the CLI has no persistent unit).' },
        yup: { type: 'boolean', description: 'Explicitly treat the input as Y-up (true) or Z-up (false). Omit for the engine default.' },
        allowRoot: { type: 'string', description: 'An extra folder authorized for this call.' },
        timeoutMs: { type: 'number', description: 'Deadline. Default ' + DEFAULT_TIMEOUT_MS + ', at most ' + MAX_TIMEOUT_MS + '.' },
      },
    },
    output: OUTPUT,
    presentCall: (args) => ({ card: 'generic', title: 'Inspect model', kind: 'other', summary: String(args && args.file ? args.file : '') }),
    presentResult: (_args, result) => ({ card: 'generic', title: 'Sculta inspection', content: result && result.text ? result.text : '' }),
    async execute(args, exec) {
      const engine = engineFor(deps)
      if (!engine) return missing(deps)
      if (engine.surface === 'npm-wasm') return refused('sculta_inspect requires the native Sculta CLI; the installed npm/WASM CLI does not implement inspect. Install the official native release or point DSH_SCULTA_BIN at it.')
      try {
        validateEnum(args.unit, UNITS, 'unit')
        const workspace = workspaceFor(ctx, exec)
        const file = scopeInputPath(args.file, { workspace, allowRoot: args.allowRoot })
        const extension = extOf(file.path)
        if (!INSPECT_FORMATS.has(extension)) return refused('sculta_inspect does not inspect .' + extension + ' files.')
        const argv = ['inspect', '--json']
        if (typeof args.unit === 'string') argv.push('--unit', args.unit)
        if (args.yup === true) argv.push('--yup')
        else if (args.yup === false) argv.push('--no-yup')
        argv.push(file.path)
        const ran = await runSculta(engine, argv, { env: invocationEnv(deps), cwd: file.workspace, timeoutMs: timeoutOf(args), maxBytes: 16 * 1024 * 1024 })
        const parsed = parseJson(ran.stdout)
        if (!parsed) return refused(parseFailure('sculta inspect', ran), { exitCode: ran.code })
        const ok = ran.code === 0 && parsed.ok !== false
        return {
          text: clip((ok ? 'Sculta inspected ' : 'Sculta could not inspect ') + relativeToWorkspace(file.path, file.workspace) + '\n' + (typeof parsed.text === 'string' ? parsed.text : JSON.stringify(parsed))),
          view: { ok, exitCode: ran.code, file: file.path, observation: parsed },
        }
      } catch (error) {
        return refused('sculta_inspect: ' + messageOf(error))
      }
    },
  }
}

function convertArgs(args, input, stage) {
  const argv = ['convert', '--json']
  if (args.fromUnit !== undefined) argv.push('--from-unit', args.fromUnit)
  if (args.toUnit !== undefined) argv.push('--to-unit', args.toUnit)
  if (args.fromUp !== undefined) argv.push('--from-up', args.fromUp)
  if (args.toUp !== undefined) argv.push('--to-up', args.toUp)
  if (args.merge === true) argv.push('--merge')
  if (args.repair === true) argv.push('--repair')
  if (args.encoding === 'ascii') argv.push('--ascii')
  else if (args.encoding === 'binary') argv.push('--binary')
  if (args.extrude !== undefined) argv.push('--extrude', String(args.extrude))
  if (args.section !== undefined) argv.push('--section', String(args.section))
  if (args.voxelRes !== undefined) argv.push('--voxel-res', String(args.voxelRes))
  if (args.pivot !== undefined) argv.push('--pivot', args.pivot)
  if (args.smooth !== undefined) argv.push('--smooth', String(args.smooth))
  if (args.size !== undefined) argv.push('--size', String(args.size))
  if (args.view !== undefined) argv.push('--view', args.view)
  argv.push('-o', stage, '--', input)
  return argv
}

function convertTool(deps, ctx) {
  return {
    name: 'sculta_convert',
    description: [
      'Convert or repair an existing workspace asset with the native Sculta CLI. The input and output extensions choose the formats; common inputs include GLB, glTF, OBJ, STL, 3MF, PLY, OFF, USD/USDZ, DAE, AMF, X3D, VRML, VOX, DXF and SVG. Outputs also include STEP, voxel, section SVG/DXF and PNG preview.',
      'Typed options cover units, up-axis, repair, merge, ASCII/binary, 2D extrusion, sectioning, voxel resolution, pivot, smoothing and preview size/view. It does not run the Blender bridge, does not accept `.blend` or `.fbx`, and does not convert `.sculta` sources or read STEP input. Use sculta_export for a source and sculta_inspect to read the result.',
    ].join('\n'),
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['input', 'out'],
      properties: {
        input: { type: 'string', description: 'Existing asset in the workspace to convert.' },
        out: { type: 'string', description: 'Destination file in the workspace; extension chooses the output format.' },
        fromUnit: { type: 'string', enum: UNITS, description: 'Source model unit when the file does not carry one.' },
        toUnit: { type: 'string', enum: UNITS, description: 'Target model unit.' },
        fromUp: { type: 'string', enum: ['auto', 'y', 'z'], description: 'Source up-axis.' },
        toUp: { type: 'string', enum: ['auto', 'y', 'z'], description: 'Target up-axis.' },
        merge: { type: 'boolean', description: 'Merge multi-part input into one mesh.' },
        repair: { type: 'boolean', description: 'Topology-preserving vertex welding, degeneracy cleanup, winding and healing.' },
        encoding: { type: 'string', enum: ['ascii', 'binary'], description: 'Encoding for STL/PLY output where supported.' },
        extrude: { type: 'number', description: 'Extrusion depth for a 2D DXF/SVG input, in source units.' },
        section: { type: 'number', description: 'Z elevation at which to cut a 2D SVG/DXF section.' },
        voxelRes: { type: 'number', description: 'Longest-axis voxel resolution, integer 4 to 128, for VOX output.' },
        pivot: { type: 'string', enum: PIVOTS, description: 'Node pivot for glTF/GLB-style output.' },
        smooth: { type: 'number', description: 'Auto-smooth angle in degrees, 0 to 180.' },
        size: { type: 'number', description: 'PNG preview edge size in pixels, 32 to 2048.' },
        view: { type: 'string', enum: VIEWS, description: 'PNG preview view.' },
        overwrite: { type: 'boolean', description: 'Replace an existing destination file. Default false.' },
        allowRoot: { type: 'string', description: 'An extra folder authorized for this call.' },
        timeoutMs: { type: 'number', description: 'Deadline. Default ' + DEFAULT_TIMEOUT_MS + ', at most ' + MAX_TIMEOUT_MS + '.' },
      },
    },
    output: OUTPUT,
    presentCall: (args) => ({ card: 'generic', title: 'Convert 3D asset', kind: 'other', summary: String(args && args.out ? args.out : '') }),
    presentResult: (_args, result) => ({ card: 'generic', title: 'Sculta conversion', content: result && result.text ? result.text : '' }),
    async execute(args, exec) {
      const engine = engineFor(deps)
      if (!engine) return missing(deps)
      if (engine.surface === 'npm-wasm') return refused('sculta_convert requires the native Sculta CLI; the npm/WASM CLI does not implement convert. Install the official native release or point DSH_SCULTA_BIN at it.')
      let stage = ''
      try {
        validateEnum(args.fromUnit, UNITS, 'fromUnit')
        validateEnum(args.toUnit, UNITS, 'toUnit')
        validateEnum(args.fromUp, ['auto', 'y', 'z'], 'fromUp')
        validateEnum(args.toUp, ['auto', 'y', 'z'], 'toUp')
        validateEnum(args.encoding, ['ascii', 'binary'], 'encoding')
        validateEnum(args.pivot, PIVOTS, 'pivot')
        validateEnum(args.view, VIEWS, 'view')
        validateNumber(args.extrude, 'extrude', { min: 0.000001, max: 1_000_000 })
        validateNumber(args.section, 'section', { min: -1_000_000, max: 1_000_000 })
        validateNumber(args.voxelRes, 'voxelRes', { min: 4, max: 128, integer: true })
        validateNumber(args.smooth, 'smooth', { min: 0, max: 180 })
        const size = validateNumber(args.size, 'size', { min: 32, max: 2048, integer: true })
        const workspace = workspaceFor(ctx, exec)
        const input = scopeInputPath(args.input, { workspace, allowRoot: args.allowRoot })
        const inExtension = extOf(input.path)
        const outExtension = extOf(args.out)
        if (!CONVERT_INPUT.has(inExtension)) {
          return refused('sculta_convert does not accept .' + inExtension + ' input here (no .blend, .fbx, .step/.stp or .sculta; use sculta_export for a source).')
        }
        if (!CONVERT_OUTPUT.has(outExtension) || outExtension === 'sculta') {
          return refused('sculta_convert does not write .' + outExtension + ' here. Use sculta_export for a `.sculta` source.')
        }
        const output = scopeOutputPath(args.out, { workspace: input.workspace, allowRoot: args.allowRoot })
        if (output.existed && args.overwrite !== true) return refused('Output already exists: ' + output.path + '. Pass overwrite: true to replace it.')
        if (output.path === input.path) return refused('The conversion destination cannot be the input file.')
        ensureParent(output)
        stage = stageFor(output.path)
        const argv = convertArgs(args, input.path, stage)
        const ran = await runSculta(engine, argv, { env: invocationEnv(deps), cwd: input.workspace, timeoutMs: timeoutOf(args), maxBytes: 16 * 1024 * 1024 })
        const report = parseJson(ran.stdout)
        if (!report) return refused(parseFailure('sculta convert', ran), { exitCode: ran.code })
        if (ran.code !== 0) return refused(processFailure('sculta convert', ran), { exitCode: ran.code, report })
        if (!existsSync(stage)) return refused('Sculta reported a successful conversion but did not write ' + outExtension + '.', { report })
        const artifact = describeArtifact(stage, outExtension)
        publish(stage, output.path, args.overwrite === true)
        stage = ''
        const lines = [
          'Sculta converted ' + relativeToWorkspace(input.path, input.workspace) + ' -> ' + relativeToWorkspace(output.path, input.workspace),
          artifact.bytes + ' bytes; ' + (report.input_format ?? inExtension) + ' -> ' + (report.output_format ?? outExtension) + '; parts=' + (report.parts ?? '?') + '; watertight=' + (report.watertight ?? '?'),
        ]
        if (Array.isArray(report.warnings) && report.warnings.length > 0) lines.push('warnings:\n' + report.warnings.map((warning) => '- ' + (typeof warning === 'string' ? warning : JSON.stringify(warning))).join('\n'))
        return {
          text: clip(lines.join('\n')),
          view: { ok: true, file: output.path, input: input.path, bytes: artifact.bytes, format: outExtension, report, ...(artifact.width ? { width: artifact.width, height: artifact.height } : {}) },
        }
      } catch (error) {
        return refused('sculta_convert: ' + messageOf(error))
      } finally {
        cleanStage(stage)
      }
    },
  }
}

/** Build every tool against the row's shared dependencies. */
export function buildTools(deps) {
  const ctx = deps.ctx
  return [
    statusTool(deps),
    engineTool(deps),
    specTool(deps),
    evalTool(deps, ctx),
    renderTool(deps, ctx),
    exportTool(deps, ctx),
    inspectTool(deps, ctx),
    convertTool(deps, ctx),
  ]
}

export const TOOL_NAMES = [
  'sculta_status',
  'sculta_engine',
  'sculta_spec',
  'sculta_eval',
  'sculta_render',
  'sculta_export',
  'sculta_inspect',
  'sculta_convert',
]
