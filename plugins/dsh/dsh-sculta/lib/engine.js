/**
 * Sculta engine discovery, invocation and the managed temporary install.
 *
 * The install is the ONE network operation this row offers, only when the
 * agent calls `sculta_engine` with the confirmation word. It downloads an
 * official GitHub Release asset, checks the release's SHA-256 file, extracts
 * exactly one executable into a private directory under the OS temp folder,
 * and records what it installed. Removing it deletes only that directory.
 *
 * Nothing here is bundled or assumed to exist. The source file stays the
 * project; the engine is a program the user can replace or delete.
 */

import { spawn } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { extractScultaExecutable } from './archive.js'

export const RELEASE_REPOSITORY = 'wrong-nebula/sculta'
export const DEFAULT_VERSION = 'v0.5.1'
export const MANAGED_ROOT_NAME = 'dsh-sculta'
export const MANAGED_ROOT_MARKER = '.dsh-sculta-managed.json'
export const INSTALL_MARKER = '.dsh-sculta-install.json'
export const DEFAULT_TIMEOUT_MS = 120_000
export const MAX_TIMEOUT_MS = 900_000
export const MAX_DOWNLOAD_BYTES = 64 * 1024 * 1024

/** The default release's official per-asset checksums (from its .sha256 assets). */
export const PINNED_CHECKSUMS = {
  'v0.5.1': {
    'sculta-windows-x86_64.zip': '34cb428eb7bfc8f0e9391e2efd12511395beeaa3183711d9cf2ead05947faf47',
    'sculta-macos-aarch64.tar.gz': '2b716db7aa8a5c8d9ea62dedef3061edc72f3fa901c6db7712acef8a886c61db',
    'sculta-macos-x86_64.tar.gz': 'd4dc8c96ecd2ee7f537faac6452457b242644ac4697608940a7555526304956e',
    'sculta-linux-x86_64-musl.tar.gz': '21dab1a66b001a521b266c1b82877d50501f5e684f0ff15185d5ae989104d10d',
    'sculta-linux-aarch64-musl.tar.gz': '0e2cc8826fbde80d574904ae45d0b5c75a0caa07cf60f386275ad9edf77e4a6f',
  },
}

export function normalizeVersion(input) {
  const raw = String(input === undefined || input === null ? DEFAULT_VERSION : input).trim()
  if (!/^v?\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(raw)) {
    throw new Error('A Sculta release version looks like v0.5.1 (got ' + JSON.stringify(raw) + ').')
  }
  return raw.startsWith('v') ? raw : 'v' + raw
}

/** Which official native archive belongs to this platform and CPU. */
export function releaseAsset(platform = process.platform, arch = process.arch) {
  if (platform === 'win32') {
    if (arch !== 'x64' && arch !== 'arm64') return null
    return { name: 'sculta-windows-x86_64.zip', format: 'zip' }
  }
  if (platform === 'darwin') {
    if (arch !== 'x64' && arch !== 'arm64') return null
    return { name: 'sculta-macos-' + (arch === 'arm64' ? 'aarch64' : 'x86_64') + '.tar.gz', format: 'tar.gz' }
  }
  if (platform === 'linux') {
    if (arch !== 'x64' && arch !== 'arm64') return null
    return { name: 'sculta-linux-' + (arch === 'arm64' ? 'aarch64' : 'x86_64') + '-musl.tar.gz', format: 'tar.gz' }
  }
  return null
}

export function managedRoot(tmpdir = os.tmpdir()) {
  return path.join(tmpdir, MANAGED_ROOT_NAME)
}

export function managedEnginesRoot(tmpdir = os.tmpdir()) {
  return path.join(managedRoot(tmpdir), 'engines')
}

export function sha256Hex(buffer) {
  return createHash('sha256').update(buffer).digest('hex')
}

/** Read one asset's digest from a Sculta `.sha256` release file. */
export function parseChecksumFile(text, asset) {
  const rows = String(text).replace(/\r\n?/g, '\n').split('\n')
  for (const row of rows) {
    const match = /^([A-Fa-f0-9]{64})\s+\*?(.+?)\s*$/.exec(row.trim())
    if (match && match[2] === asset) return match[1].toLowerCase()
  }
  throw new Error('the release checksum file does not name ' + asset)
}

export function parseScultaVersion(text) {
  const match = /\bsculta\s+v?(\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?)/i.exec(String(text))
  return match ? match[1] : ''
}

function envValue(env, name) {
  if (!env) return undefined
  const direct = env[name]
  if (direct !== undefined) return direct
  const lower = name.toLowerCase()
  for (const key of Object.keys(env)) if (key.toLowerCase() === lower) return env[key]
  return undefined
}

/** Only the environment a headless modeling child needs; API keys do not travel with it. */
export function childEnvironment(env = process.env, platform = process.platform) {
  const names =
    platform === 'win32'
      ? ['PATH', 'Path', 'PATHEXT', 'SystemRoot', 'SYSTEMROOT', 'WINDIR', 'TEMP', 'TMP', 'USERPROFILE', 'LOCALAPPDATA', 'APPDATA']
      : ['PATH', 'HOME', 'TMPDIR', 'TEMP', 'TMP', 'LANG', 'LC_ALL']
  const result = {}
  const seen = new Set()
  for (const name of names) {
    const key = name.toLowerCase()
    if (seen.has(key)) continue
    const value = envValue(env, name)
    if (typeof value === 'string' && value !== '') {
      result[name] = value
      seen.add(key)
    }
  }
  return result
}

export function runSculta(engine, args, { env = process.env, cwd, timeoutMs = DEFAULT_TIMEOUT_MS, maxBytes = 24 * 1024 * 1024 } = {}) {
  return new Promise((resolve) => {
    const argv = [...(engine.argsPrefix ?? []), ...args]
    let child
    try {
      child = spawn(engine.command, argv, { cwd, env, windowsHide: true, shell: false, stdio: ['ignore', 'pipe', 'pipe'] })
    } catch (error) {
      resolve({ code: -1, signal: null, stdout: '', stderr: error && error.message ? error.message : String(error), timedOut: false, overflow: false })
      return
    }
    const stdout = []
    const stderr = []
    let outBytes = 0
    let errBytes = 0
    let timedOut = false
    let overflow = false
    let settled = false
    const limit = Math.max(1024, Math.min(Number(maxBytes) || 0, 128 * 1024 * 1024))
    const ceiling = Math.max(1000, Math.min(Number(timeoutMs) || DEFAULT_TIMEOUT_MS, MAX_TIMEOUT_MS))
    const finish = (value) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(value)
    }
    const timer = setTimeout(() => {
      timedOut = true
      try {
        child.kill()
      } catch {
        // the close event still settles the call
      }
    }, ceiling)
    child.stdout.on('data', (chunk) => {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      outBytes += buffer.length
      if (outBytes > limit) {
        overflow = true
        try {
          child.kill()
        } catch {
          // reported below
        }
        return
      }
      stdout.push(buffer)
    })
    child.stderr.on('data', (chunk) => {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      errBytes += buffer.length
      if (errBytes > limit) {
        overflow = true
        try {
          child.kill()
        } catch {
          // reported below
        }
        return
      }
      stderr.push(buffer)
    })
    child.on('error', (error) => {
      finish({
        code: -1,
        signal: null,
        stdout: Buffer.concat(stdout).toString('utf8'),
        stderr: Buffer.concat(stderr).toString('utf8') + '\n' + (error && error.message ? error.message : String(error)),
        timedOut,
        overflow,
      })
    })
    child.on('close', (code, signal) => {
      finish({
        code: typeof code === 'number' ? code : -1,
        signal: signal ?? null,
        stdout: Buffer.concat(stdout).toString('utf8'),
        stderr: Buffer.concat(stderr).toString('utf8'),
        timedOut,
        overflow,
      })
    })
  })
}

function readInstallMarker(dir) {
  try {
    const marker = JSON.parse(readFileSync(path.join(dir, INSTALL_MARKER), 'utf8'))
    if (marker && marker.schema === 'dsh-sculta-install-1') return marker
  } catch {
    // not a managed install
  }
  return null
}

function managedCandidate(dir, marker, platform) {
  const binary = marker && typeof marker.binary === 'string' ? marker.binary : platform === 'win32' ? 'sculta.exe' : 'sculta'
  const file = path.join(dir, binary)
  if (!existsSync(file)) return null
  return {
    command: file,
    argsPrefix: [],
    path: file,
    source: 'managed-temp',
    surface: 'native',
    version: marker && typeof marker.version === 'string' ? marker.version : '',
    managed: true,
    installDir: dir,
  }
}

/** Managed native installs that still have their marker and executable. */
export function listManagedEngines({ tmpdir = os.tmpdir(), platform = process.platform, arch = process.arch } = {}) {
  const root = managedEnginesRoot(tmpdir)
  if (!existsSync(root)) return []
  const rows = []
  let names = []
  try {
    names = readdirSync(root, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
      .map((entry) => entry.name)
  } catch {
    return []
  }
  for (const name of names) {
    const dir = path.join(root, name)
    const marker = readInstallMarker(dir)
    if (!marker) continue
    if (marker.platform !== platform || marker.arch !== arch) continue
    const candidate = managedCandidate(dir, marker, platform)
    if (!candidate) continue
    rows.push({ ...candidate, installedAt: marker.installedAt ?? '', asset: marker.asset ?? '' })
  }
  rows.sort((a, b) => String(b.installedAt).localeCompare(String(a.installedAt)))
  return rows
}

function candidateForFile(file, source, platform) {
  try {
    if (!existsSync(file) || !statSync(file).isFile()) return null
  } catch {
    return null
  }
  const extension = path.extname(file).toLowerCase()
  if (extension === '.mjs' || extension === '.js' || extension === '.cjs') {
    return { command: process.execPath, argsPrefix: [file], path: file, source, surface: 'npm-wasm', managed: false }
  }
  if (platform === 'win32') {
    if (extension !== '.exe') return null
    return { command: file, argsPrefix: [], path: file, source, surface: 'native', managed: false }
  }
  let surface = 'native'
  try {
    const head = readFileSync(file).subarray(0, 160).toString('utf8')
    if (head.startsWith('#!') && /\bnode\b/i.test(head.split('\n')[0])) surface = 'npm-wasm'
  } catch {
    // an unreadable executable will fail the probe; still let the probe name it
  }
  return { command: file, argsPrefix: [], path: file, source, surface, managed: false }
}

function explicitCandidate(env, platform) {
  const explicit = envValue(env, 'DSH_SCULTA_BIN')
  if (typeof explicit !== 'string' || explicit.trim() === '') return null
  const raw = explicit.trim().replace(/^"(.*)"$/, '$1')
  const file = path.isAbsolute(raw) ? raw : path.resolve(raw)
  return candidateForFile(file, 'DSH_SCULTA_BIN', platform)
}

function pathCandidates(env, platform) {
  const pathValue = envValue(env, 'PATH') ?? envValue(env, 'Path') ?? ''
  if (typeof pathValue !== 'string' || pathValue === '') return []
  const delimiter = platform === 'win32' ? ';' : ':'
  const found = []
  const seen = new Set()
  for (let dir of pathValue.split(delimiter)) {
    dir = dir.trim().replace(/^"(.*)"$/, '$1')
    if (dir === '' || seen.has(dir)) continue
    seen.add(dir)
    if (platform === 'win32') {
      const native = candidateForFile(path.join(dir, 'sculta.exe'), 'PATH', platform)
      if (native) {
        found.push(native)
        continue
      }
      const npmEntry = path.join(dir, 'node_modules', 'sculta-3d', 'bin', 'sculta.mjs')
      const npm = candidateForFile(npmEntry, 'PATH (npm package)', platform)
      if (npm) found.push(npm)
    } else {
      const native = candidateForFile(path.join(dir, 'sculta'), 'PATH', platform)
      if (native) found.push(native)
    }
  }
  return found
}

function conventionalCandidates(env, platform) {
  const home = envValue(env, 'HOME') || os.homedir()
  const localAppData = envValue(env, 'LOCALAPPDATA')
  const files = []
  if (platform === 'win32' && typeof localAppData === 'string' && localAppData !== '') {
    files.push(path.join(localAppData, 'sculta', 'bin', 'sculta.exe'))
  } else if (platform !== 'win32' && typeof home === 'string' && home !== '') {
    files.push(path.join(home, '.local', 'bin', 'sculta'))
  }
  return files.map((file) => candidateForFile(file, 'standard install folder', platform)).filter(Boolean)
}

/**
 * Resolve the engine that the next tool call will use, without starting it.
 *
 * Precedence is explicit environment path, managed temp copy, PATH, standard
 * install folder. The presence of a name is not proof: `probeEngine` is what
 * establishes the version.
 */
export function resolveEngine({ env = process.env, platform = process.platform, arch = process.arch, tmpdir = os.tmpdir() } = {}) {
  const explicit = explicitCandidate(env, platform)
  if (explicit) return explicit
  const managed = listManagedEngines({ tmpdir, platform, arch })[0]
  if (managed) return managed
  const fromPath = pathCandidates(env, platform)
  if (fromPath.length > 0) return fromPath[0]
  const conventional = conventionalCandidates(env, platform)
  if (conventional.length > 0) return conventional[0]
  return null
}

export async function probeEngine(engine, { env = process.env, timeoutMs = 20_000 } = {}) {
  const ran = await runSculta(engine, ['--version'], { env: childEnvironment(env), timeoutMs, maxBytes: 256 * 1024 })
  const version = parseScultaVersion(ran.stdout + '\n' + ran.stderr)
  return {
    ...engine,
    version: version || engine.version || '',
    probe: { code: ran.code, timedOut: ran.timedOut, overflow: ran.overflow, version, stderr: ran.stderr.trim() },
  }
}

export function describeEngine(engine) {
  if (!engine) return 'no Sculta engine'
  return engine.command + ' — ' + (engine.surface === 'npm-wasm' ? 'installed npm/WASM CLI' : 'native CLI') + ' — ' + (engine.source || 'unknown source')
}

export function missingEngineText({ tmpdir = os.tmpdir() } = {}) {
  return [
    'No Sculta engine is available.',
    'Call `sculta_engine` with action "install" and confirm "install" to download the official native release into ' + managedEnginesRoot(tmpdir) + ' (temporary storage).',
    'Alternatively install official Sculta yourself (https://github.com/' + RELEASE_REPOSITORY + '/releases), or point DSH_SCULTA_BIN at an existing native binary or npm CLI script.',
    'The plugin does not use npx and does not install anything unless you call that tool.',
  ].join('\n')
}

async function downloadBytes(fetchImpl, url, { maxBytes, timeoutMs }) {
  if (typeof fetchImpl !== 'function') throw new Error('this Node runtime has no fetch implementation for the download')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetchImpl(url, {
      signal: controller.signal,
      headers: { 'user-agent': 'dsh-sculta/0.1 (managed temporary engine)' },
      redirect: 'follow',
    })
    if (!response || !response.ok) {
      throw new Error('download failed with HTTP ' + (response ? response.status : 'no response') + ' for ' + url)
    }
    const declared = Number(response.headers.get('content-length'))
    if (Number.isFinite(declared) && declared > maxBytes) throw new Error('download is larger than the ' + maxBytes + '-byte ceiling')
    if (!response.body || typeof response.body.getReader !== 'function') {
      const buffer = Buffer.from(await response.arrayBuffer())
      if (buffer.length > maxBytes) throw new Error('download is larger than the ' + maxBytes + '-byte ceiling')
      return buffer
    }
    const reader = response.body.getReader()
    const chunks = []
    let total = 0
    for (;;) {
      const step = await reader.read()
      if (step.done) break
      const chunk = Buffer.from(step.value)
      total += chunk.length
      if (total > maxBytes) {
        try {
          await reader.cancel()
        } catch {
          // the size error is the useful one
        }
        throw new Error('download is larger than the ' + maxBytes + '-byte ceiling')
      }
      chunks.push(chunk)
    }
    return Buffer.concat(chunks, total)
  } catch (error) {
    if (error && error.name === 'AbortError') throw new Error('download timed out after ' + timeoutMs + ' ms for ' + url)
    throw error
  } finally {
    clearTimeout(timer)
  }
}

function inside(root, target) {
  const relative = path.relative(root, target)
  return relative === '' || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative))
}

function refuseUnownedInstallDir(dir, enginesRoot) {
  if (!inside(enginesRoot, dir)) throw new Error('refusing to remove a directory outside the managed engine root')
  try {
    if (lstatSync(dir).isSymbolicLink()) throw new Error('refusing to remove a symlinked managed install directory')
  } catch (error) {
    if (error && /refusing/.test(error.message)) throw error
  }
}

/**
 * Download, verify and install the official native CLI into OS temp storage.
 *
 * Checksum verification uses the release's own .sha256 asset, with the
 * default v0.5.1 digests pinned in this file as an additional comparison.
 * It is integrity checking against the release, not a separate signature.
 */
export async function installManagedEngine({
  version = DEFAULT_VERSION,
  platform = process.platform,
  arch = process.arch,
  tmpdir = os.tmpdir(),
  env = process.env,
  fetchImpl = globalThis.fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  downloadTimeoutMs = 120_000,
  now = Date.now,
  probe,
} = {}) {
  const normalized = normalizeVersion(version)
  const asset = releaseAsset(platform, arch)
  if (!asset) {
    throw new Error('No official Sculta native build is published for ' + platform + '/' + arch + '. Use an installed npm/WASM CLI or set DSH_SCULTA_BIN.')
  }
  const root = managedRoot(tmpdir)
  let rootStats
  try {
    rootStats = lstatSync(root)
  } catch {
    rootStats = null
  }
  if (rootStats && (rootStats.isSymbolicLink() || !rootStats.isDirectory())) {
    throw new Error('refusing to use the managed engine root because it is not a real directory: ' + root)
  }
  const enginesRoot = managedEnginesRoot(tmpdir)
  const target = path.join(enginesRoot, normalized + '-' + platform + '-' + arch)
  const markerPath = path.join(target, INSTALL_MARKER)

  if (existsSync(target)) {
    const oldMarker = readInstallMarker(target)
    const old = managedCandidate(target, oldMarker, platform)
    if (old && oldMarker && oldMarker.version === normalized) {
      const checked = probe ? await probe(old) : await probeEngine(old, { env, timeoutMs: Math.min(timeoutMs, 30_000) })
      if (checked && checked.version === normalized.slice(1)) {
        return {
          status: 'already-installed',
          reused: true,
          path: old.path,
          installDir: target,
          version: normalized,
          platform,
          arch,
          asset: asset.name,
          checksum: oldMarker.checksum ?? '',
          verification: oldMarker.checksumSource ?? 'release SHA-256 checked',
        }
      }
    }
  }

  const baseUrl = 'https://github.com/' + RELEASE_REPOSITORY + '/releases/download/' + normalized + '/' + asset.name
  const archive = await downloadBytes(fetchImpl, baseUrl, { maxBytes: MAX_DOWNLOAD_BYTES, timeoutMs: downloadTimeoutMs })
  // Official checksum assets drop the archive extension:
  // sculta-windows-x86_64.zip -> sculta-windows-x86_64.sha256.
  const checksumUrl = baseUrl.replace(/\.(?:zip|tar\.gz)$/, '') + '.sha256'
  const checksumText = (await downloadBytes(fetchImpl, checksumUrl, { maxBytes: 64 * 1024, timeoutMs: downloadTimeoutMs })).toString('utf8')
  const expected = parseChecksumFile(checksumText, asset.name)
  const pinned = PINNED_CHECKSUMS[normalized]?.[asset.name]
  if (pinned && pinned !== expected) {
    throw new Error('the release checksum for ' + asset.name + ' differs from the digest pinned for ' + normalized + '; nothing was installed')
  }
  const actual = sha256Hex(archive)
  if (actual !== expected) {
    throw new Error('SHA-256 verification failed for ' + asset.name + ': expected ' + expected + ', received ' + actual + '; nothing was installed')
  }
  const extracted = extractScultaExecutable(archive, asset.name)

  mkdirSync(root, { recursive: true })
  const rootMarkerPath = path.join(root, MANAGED_ROOT_MARKER)
  if (!existsSync(rootMarkerPath)) {
    writeFileSync(rootMarkerPath, JSON.stringify({ schema: 'dsh-sculta-managed-root-1', manager: 'dsh-sculta' }, null, 2) + '\n', 'utf8')
  }
  mkdirSync(enginesRoot, { recursive: true })
  const staging = path.join(enginesRoot, '.staging-' + randomUUID())
  mkdirSync(staging, { recursive: false })
  let installed = false
  try {
    const binaryPath = path.join(staging, extracted.name)
    writeFileSync(binaryPath, extracted.data)
    if (platform !== 'win32') chmodSync(binaryPath, 0o755)
    const marker = {
      schema: 'dsh-sculta-install-1',
      version: normalized,
      platform,
      arch,
      asset: asset.name,
      binary: extracted.name,
      checksum: actual,
      checksumSource: pinned ? 'release .sha256 and the digest pinned for ' + normalized : 'release .sha256',
      installedAt: new Date(typeof now === 'function' ? now() : Date.now()).toISOString(),
    }
    writeFileSync(path.join(staging, INSTALL_MARKER), JSON.stringify(marker, null, 2) + '\n', 'utf8')
    const candidate = {
      command: binaryPath,
      argsPrefix: [],
      path: binaryPath,
      source: 'managed-temp',
      surface: 'native',
      version: normalized,
      managed: true,
      installDir: staging,
    }
    const checked = probe ? await probe(candidate) : await probeEngine(candidate, { env, timeoutMs: Math.min(timeoutMs, 30_000) })
    if (!checked || checked.version !== normalized.slice(1)) {
      throw new Error('the downloaded Sculta executable did not answer `--version` with ' + normalized.slice(1) + '; nothing was installed')
    }
    if (existsSync(target)) {
      refuseUnownedInstallDir(target, enginesRoot)
      rmSync(target, { recursive: true, force: true })
    }
    renameSync(staging, target)
    installed = true
    return {
      status: 'installed',
      reused: false,
      path: path.join(target, extracted.name),
      installDir: target,
      version: normalized,
      platform,
      arch,
      asset: asset.name,
      checksum: actual,
      bytes: archive.length,
      verification: 'release .sha256 checked' + (pinned ? ' and matched the digest pinned in dsh-sculta' : ''),
    }
  } finally {
    if (!installed) {
      try {
        rmSync(staging, { recursive: true, force: true })
      } catch {
        // best effort on a failure path
      }
    }
  }
}

/**
 * Delete every plugin-managed engine download. This never touches a system
 * installation or an explicit DSH_SCULTA_BIN target.
 */
export function removeManagedEngines({ tmpdir = os.tmpdir() } = {}) {
  const root = managedRoot(tmpdir)
  let stats
  try {
    stats = lstatSync(root)
  } catch {
    return { removed: false, path: root, reason: 'nothing was installed in the managed temporary folder' }
  }
  if (stats.isSymbolicLink() || !stats.isDirectory()) {
    throw new Error('refusing to remove the managed engine root because it is not a real directory: ' + root)
  }
  let marker
  try {
    marker = JSON.parse(readFileSync(path.join(root, MANAGED_ROOT_MARKER), 'utf8'))
  } catch {
    marker = null
  }
  if (!marker || marker.schema !== 'dsh-sculta-managed-root-1' || marker.manager !== 'dsh-sculta') {
    throw new Error('refusing to remove ' + root + ': it has no dsh-sculta ownership marker')
  }
  rmSync(root, { recursive: true, force: true })
  if (existsSync(root)) throw new Error('could not fully remove ' + root + '; close programs using the engine and retry')
  return { removed: true, path: root }
}

/** Used by the package check to prove an install path is inside its own temp root. */
export function managedPathInfo(tmpdir = os.tmpdir()) {
  const root = managedRoot(tmpdir)
  let canonical = root
  try {
    canonical = realpathSync(root)
  } catch {
    canonical = root
  }
  return { root, engines: managedEnginesRoot(tmpdir), canonical }
}
