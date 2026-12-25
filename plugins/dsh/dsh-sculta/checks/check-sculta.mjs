// check-sculta.mjs - the package's own contract, driven directly.
//
// The pure half needs no Sculta and no network: tool schemas, path policy,
// archive readers, engine discovery and the managed installer against a fake
// transport. When a real Sculta engine is already available, the live half
// evaluates the examples, renders a PNG, exports GLB and (on native) converts
// and inspects. The live half never downloads an engine; sculta_engine is the
// only operation that does that, and a person decides to call it.
//
// Run: node checks/check-sculta.mjs

import { createHash, randomUUID } from 'node:crypto'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateRawSync, gzipSync } from 'node:zlib'

import { extractScultaExecutable, readZipEntries } from '../lib/archive.js'
import {
  DEFAULT_VERSION,
  PINNED_CHECKSUMS,
  childEnvironment,
  installManagedEngine,
  listManagedEngines,
  managedRoot,
  normalizeVersion,
  parseChecksumFile,
  parseScultaVersion,
  releaseAsset,
  removeManagedEngines,
  resolveEngine,
} from '../lib/engine.js'
import { scopeDirectoryPath, scopeInputPath, scopeOutputPath } from '../lib/paths.js'
import { buildTools } from '../lib/tools.js'
import { CAPABILITIES, PLUGIN_VERSION, SKILL_FILES, createDeps } from '../lib/index.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const packageRoot = path.join(here, '..')
const pkg = JSON.parse(readFileSync(path.join(packageRoot, 'package.json'), 'utf8'))

let checks = 0
let failures = 0
const check = (label, actual, expected) => {
  checks += 1
  const ok = expected === undefined ? Boolean(actual) : actual === expected
  if (!ok) failures += 1
  console.log((ok ? 'ok   ' : 'FAIL ') + label.padEnd(68) + (expected === undefined ? '' : ' ' + JSON.stringify(actual)))
  return ok
}

function section(title) {
  console.log('\n# ' + title)
}

function makeZip(name, data, method = 8) {
  const compressed = method === 8 ? deflateRawSync(data) : Buffer.from(data)
  const fileName = Buffer.from(name, 'utf8')
  const local = Buffer.alloc(30)
  local.writeUInt32LE(0x04034b50, 0)
  local.writeUInt16LE(20, 4)
  local.writeUInt16LE(method, 8)
  local.writeUInt32LE(compressed.length, 18)
  local.writeUInt32LE(data.length, 22)
  local.writeUInt16LE(fileName.length, 26)
  const central = Buffer.alloc(46)
  central.writeUInt32LE(0x02014b50, 0)
  central.writeUInt16LE(20, 4)
  central.writeUInt16LE(20, 6)
  central.writeUInt16LE(method, 10)
  central.writeUInt32LE(compressed.length, 20)
  central.writeUInt32LE(data.length, 24)
  central.writeUInt16LE(fileName.length, 28)
  central.writeUInt32LE(0, 42)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(1, 8)
  end.writeUInt16LE(1, 10)
  end.writeUInt32LE(central.length + fileName.length, 12)
  end.writeUInt32LE(local.length + fileName.length + compressed.length, 16)
  return Buffer.concat([local, fileName, compressed, central, fileName, end])
}

function makeTarGz(name, data) {
  const header = Buffer.alloc(512)
  header.write(name, 0, 'utf8')
  header.write('0000644\0', 100, 'ascii')
  header.write('0000000\0', 108, 'ascii')
  header.write('0000000\0', 116, 'ascii')
  header.write(data.length.toString(8).padStart(11, '0') + '\0', 124, 'ascii')
  header.write('00000000000\0', 136, 'ascii')
  header.write('        ', 148, 'ascii')
  header[156] = '0'.charCodeAt(0)
  header.write('ustar\0', 257, 'ascii')
  header.write('00', 263, 'ascii')
  const body = Buffer.alloc(Math.ceil(data.length / 512) * 512)
  data.copy(body)
  return gzipSync(Buffer.concat([header, body, Buffer.alloc(1024)]))
}

const fakePng = (width = 64, height = 48) => {
  const png = Buffer.alloc(24)
  Buffer.from('89504e470d0a1a0a', 'hex').copy(png, 0)
  png.writeUInt32BE(13, 8)
  png.write('IHDR', 12, 'ascii')
  png.writeUInt32BE(width, 16)
  png.writeUInt32BE(height, 20)
  return png
}

const fakeGlb = () => {
  const glb = Buffer.alloc(12)
  glb.write('glTF', 0, 'ascii')
  glb.writeUInt32LE(2, 4)
  glb.writeUInt32LE(12, 8)
  return glb
}

const fakeEngine = String.raw`
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'
const argv = process.argv.slice(2)
const command = argv[0]
const out = () => {
  const at = argv.indexOf('--out') >= 0 ? argv.indexOf('--out') : argv.indexOf('-o')
  return at >= 0 ? argv[at + 1] : ''
}
const input = () => {
  if (argv.includes('--')) return argv[argv.indexOf('--') + 1]
  return argv[argv.length - 1]
}
const png = () => {
  const b = Buffer.alloc(24)
  Buffer.from('89504e470d0a1a0a', 'hex').copy(b, 0)
  b.writeUInt32BE(13, 8)
  b.write('IHDR', 12, 'ascii')
  b.writeUInt32BE(64, 16)
  b.writeUInt32BE(48, 20)
  return b
}
const glb = () => {
  const b = Buffer.alloc(12)
  b.write('glTF', 0, 'ascii')
  b.writeUInt32LE(2, 4)
  b.writeUInt32LE(12, 8)
  return b
}
if (command === '--version') {
  console.log('sculta 0.5.1')
  process.exit(0)
}
if (command === 'spec') {
  console.log('# Fake Sculta spec\nunit mm, Z-up, box(...)')
  process.exit(0)
}
if (command === 'eval' || command === 'render' || command === 'draw') {
  const file = input()
  const target = out()
  const wantsJson = argv.includes('--json')
  if (file && path.basename(file) === 'bad.sculta') {
    if (wantsJson) console.log(JSON.stringify({ ok: false, text: 'ERR: non-manifold test fixture', parts: {} }))
    process.exit(3)
  }
  if (file && path.basename(file) === 'syntax.sculta') {
    console.error('ERR: test syntax failure')
    process.exit(1)
  }
  if (target) {
    mkdirSync(path.dirname(target), { recursive: true })
    if (target.endsWith('.png')) writeFileSync(target, png())
    else if (target.endsWith('.svg')) writeFileSync(target, '<svg xmlns="http://www.w3.org/2000/svg"></svg>\n')
    else if (target.endsWith('.glb')) writeFileSync(target, glb())
    else writeFileSync(target, 'fake exported model\n')
  }
  if (wantsJson) {
    console.log(JSON.stringify({
      ok: true,
      text: 'OK [0.1ms] parts=1 unit=mm\n- model: WT=ok NM=0 B=0',
      parts: { model: { watertight: true, non_manifold_edges: 0, boundary_edges: 0, volume: 42, size: [1, 2, 3] } },
      warnings: [],
      diff: '+model (vol=42)',
      lint: { clean: true, contacts: [], findings: [] },
    }))
  } else {
    console.log('OK fake render')
  }
  process.exit(0)
}
if (command === 'inspect') {
  console.log(JSON.stringify({ ok: true, text: 'OK fake inspect', invariants: { watertight: true, volume: 42 }, features: { planes: [] }, unit: 'm' }))
  process.exit(0)
}
if (command === 'convert') {
  const target = out()
  mkdirSync(path.dirname(target), { recursive: true })
  if (target.endsWith('.png')) writeFileSync(target, png())
  else if (target.endsWith('.glb')) writeFileSync(target, glb())
  else if (target.endsWith('.svg')) writeFileSync(target, '<svg></svg>\n')
  else writeFileSync(target, 'fake conversion output\n')
  console.log(JSON.stringify({ ok: true, input_format: 'glb', output_format: path.extname(target).slice(1), parts: 1, watertight: true, warnings: [] }))
  process.exit(0)
}
console.error('fake sculta: unsupported command ' + command)
process.exit(2)
`

const root = mkdtempSync(path.join(tmpdir(), 'dsh-sculta-check-'))
let fake = ''
let workspace = ''
try {
  section('the row and its manifest')
  check('the package names the row', pkg.name, 'dsh-sculta')
  check('the marker matches package.json', PLUGIN_VERSION, pkg.version)
  check('the bundle points at its patch', pkg.dsh.bundle.patch, './cordis.patch.yml')
  check('no npm dependency is declared', Object.keys(pkg.dependencies ?? {}).length, 0)
  check('host-only: no browser half is declared', pkg.dsh.client === undefined && pkg.exports['./client'] === undefined, true)
  check('the patch inserts one sculta row', /id:\s*sculta\b/.test(readFileSync(path.join(packageRoot, 'cordis.patch.yml'), 'utf8')), true)
  check('the manifest lists the skill folders', Array.isArray(pkg.files) && pkg.files.includes('skills') && pkg.files.includes('examples'), true)
  check('CAPABILITIES names the same eight tools', CAPABILITIES.tools.join(','), 'sculta_status,sculta_engine,sculta_spec,sculta_eval,sculta_render,sculta_export,sculta_inspect,sculta_convert')

  section('the tools are a closed, described surface')
  fake = path.join(root, 'fake-sculta.mjs')
  writeFileSync(fake, fakeEngine, 'utf8')
  workspace = path.join(root, 'workspace')
  mkdirSync(workspace, { recursive: true })
  const deps = createDeps({ logger: {}, get: () => undefined }, {
    env: { ...process.env, DSH_SCULTA_BIN: fake },
    platform: process.platform,
    arch: process.arch,
    tmpdir: path.join(root, 'tmp'),
    fetch: async () => { throw new Error('the check must not download') },
  })
  const tools = buildTools(deps)
  check('eight tools are built', tools.length, 8)
  check('their names are the documented surface', tools.map((tool) => tool.name).join(','), CAPABILITIES.tools.join(','))
  for (const tool of tools) {
    check(tool.name + ': closed schema', Boolean(tool.parameters && tool.parameters.type === 'object' && tool.parameters.additionalProperties === false))
    check(tool.name + ': answers text and a view', Boolean(tool.output && tool.output.schema && tool.output.schema.required.join(',') === 'text,view'))
    check(tool.name + ': describes itself', typeof tool.description === 'string' && tool.description.length > 80)
    check(tool.name + ': has the complete tool shape', Boolean(typeof tool.execute === 'function' && typeof tool.presentCall === 'function' && typeof tool.presentResult === 'function'))
  }
  const byName = Object.fromEntries(tools.map((tool) => [tool.name, tool]))
  const exec = { agent: { session: { id: 'check', header: { cwd: workspace } } } }

  section('engine discovery and metadata')
  check('normalizeVersion adds the release prefix', normalizeVersion('0.5.1'), 'v0.5.1')
  check('normalizeVersion keeps v0.5.1', normalizeVersion('v0.5.1'), 'v0.5.1')
  let badVersion = false
  try { normalizeVersion('latest') } catch { badVersion = true }
  check('latest is not an unchecked URL component', badVersion, true)
  check('Windows x64 gets the official zip', releaseAsset('win32', 'x64').name, 'sculta-windows-x86_64.zip')
  check('macOS arm64 gets the official tar.gz', releaseAsset('darwin', 'arm64').name, 'sculta-macos-aarch64.tar.gz')
  check('Linux x64 gets the static musl archive', releaseAsset('linux', 'x64').name, 'sculta-linux-x86_64-musl.tar.gz')
  check('an unsupported platform has no guessed asset', releaseAsset('freebsd', 'x64'), null)
  check('the default release has pinned checksums', Object.keys(PINNED_CHECKSUMS[DEFAULT_VERSION] ?? {}).length, 5)
  check('parseChecksumFile picks the named asset', parseChecksumFile('aa  other.zip\n' + 'b'.repeat(64) + '  sculta-windows-x86_64.zip\n', 'sculta-windows-x86_64.zip'), 'b'.repeat(64))
  let badChecksum = false
  try { parseChecksumFile('aa  other.zip\n', 'sculta-windows-x86_64.zip') } catch { badChecksum = true }
  check('parseChecksumFile refuses a missing entry', badChecksum, true)
  check('parseScultaVersion reads the official version line', parseScultaVersion('sculta 0.5.1'), '0.5.1')
  const safeEnv = childEnvironment({ PATH: '/bin', DEEPSEEK_API_KEY: 'secret', HOME: '/home/a' }, 'linux')
  check('the child environment carries PATH but no API key', safeEnv.PATH === '/bin' && safeEnv.HOME === '/home/a' && safeEnv.DEEPSEEK_API_KEY === undefined, true)
  const picked = resolveEngine({ env: { ...process.env, DSH_SCULTA_BIN: fake }, platform: process.platform, arch: process.arch, tmpdir: path.join(root, 'tmp') })
  check('DSH_SCULTA_BIN selects the fake CLI', picked && picked.path === fake && picked.surface === 'npm-wasm', true)

  section('archive readers extract only the named executable')
  const zipFixture = makeZip('sculta.exe', Buffer.from('zip sculta bytes'), 8)
  check('the ZIP reader inflates the wanted entry', extractScultaExecutable(zipFixture, 'sculta-windows-x86_64.zip').data.toString(), 'zip sculta bytes')
  const tarFixture = makeTarGz('sculta', Buffer.from('tar sculta bytes'))
  check('the tar.gz reader extracts sculta', extractScultaExecutable(tarFixture, 'sculta-linux-x86_64-musl.tar.gz').data.toString(), 'tar sculta bytes')
  let zipTraversal = false
  try { readZipEntries(makeZip('../sculta.exe', Buffer.from('bad')), ['sculta.exe']) } catch { zipTraversal = true }
  check('a traversal entry is refused', zipTraversal, true)
  let missingEntry = false
  try { extractScultaExecutable(makeZip('other.txt', Buffer.from('x')), 'sculta-windows-x86_64.zip') } catch { missingEntry = true }
  check('an archive without sculta is refused', missingEntry, true)

  section('workspace path policy')
  const inside = path.join(workspace, 'model.sculta')
  writeFileSync(inside, 'model = box(1, 1, 1)\n', 'utf8')
  const outsideDir = path.join(root, 'outside')
  mkdirSync(outsideDir, { recursive: true })
  const outside = path.join(outsideDir, 'other.sculta')
  writeFileSync(outside, 'model = box(1, 1, 1)\n', 'utf8')
  check('an existing input inside the workspace is accepted', scopeInputPath('model.sculta', { workspace }).path, inside)
  let escaped = false
  try { scopeInputPath(outside, { workspace }) } catch { escaped = true }
  check('an input outside the workspace is refused', escaped, true)
  let allowed = ''
  try { allowed = scopeInputPath(outside, { workspace, allowRoot: outsideDir }).path } catch { allowed = '' }
  check('an allowRoot admits its own file for this call', allowed, outside)
  const projected = scopeOutputPath('out/preview.png', { workspace })
  check('a new output inside the workspace is mapped below its real ancestor', projected.path.startsWith(workspace) && projected.existed === false, true)
  let outEscaped = false
  try { scopeOutputPath(path.join(outsideDir, 'escape.png'), { workspace }) } catch { outEscaped = true }
  check('an output outside the workspace is refused', outEscaped, true)
  check('an allowed import directory resolves', scopeDirectoryPath('.', { workspace }).path, workspace)
  let fileAsDir = false
  try { scopeDirectoryPath('model.sculta', { workspace }) } catch { fileAsDir = true }
  check('a file is refused as an import directory', fileAsDir, true)

  section('the managed installer with a fake transport')
  const installTmp = path.join(root, 'install-tmp')
  mkdirSync(installTmp, { recursive: true })
  const archiveData = process.platform === 'win32'
    ? makeZip('sculta.exe', Buffer.from('fake sculta binary'))
    : makeTarGz('sculta', Buffer.from('fake sculta binary'))
  const digest = createHash('sha256').update(archiveData).digest('hex')
  const asset = releaseAsset(process.platform, process.arch).name
  const requested = []
  const fetchFake = async (url) => {
    requested.push(url)
    if (url.endsWith('.sha256')) return new Response(digest + '  ' + asset + '\n', { status: 200, headers: { 'content-type': 'text/plain' } })
    return new Response(archiveData, { status: 200, headers: { 'content-type': 'application/octet-stream' } })
  }
  let installed
  let installError = ''
  try {
    installed = await installManagedEngine({
      version: 'v9.9.9',
      platform: process.platform,
      arch: process.arch,
      tmpdir: installTmp,
      fetchImpl: fetchFake,
      probe: async () => ({ ok: true, version: '9.9.9' }),
    })
  } catch (error) {
    installError = String(error && error.message ? error.message : error)
  }
  check('a verified synthetic fixture reaches the installed state', installed && installed.status === 'installed', true)
  check('the install failure message is empty on the success fixture', installError, '')
  check('the installed copy is discoverable in the managed temp root', listManagedEngines({ tmpdir: installTmp }).length, 1)
  check('the installed binary and marker exist', installed && existsSync(installed.path) && existsSync(path.join(installed.installDir, '.dsh-sculta-install.json')), true)
  check('the transport fetched the archive and its .sha256', requested.length === 2 && requested.some((url) => url.endsWith('.sha256')), true)
  const checksumUrl = requested.find((url) => url.endsWith('.sha256'))
  check('the checksum URL is the official extensionless asset name', checksumUrl === requested.find((url) => !url.endsWith('.sha256')).replace(/\.(?:zip|tar\.gz)$/, '') + '.sha256', true)
  let reuseFetched = 0
  const reused = await installManagedEngine({
    version: 'v9.9.9',
    platform: process.platform,
    arch: process.arch,
    tmpdir: installTmp,
    fetchImpl: async () => { reuseFetched += 1; throw new Error('reuse must not download') },
    probe: async () => ({ ok: true, version: '9.9.9' }),
  })
  check('a healthy install with the requested version is reused without network', reused.status === 'already-installed' && reuseFetched === 0, true)
  const disposable = removeManagedEngines({ tmpdir: installTmp })
  check('removing the owned temp root erases the installed copy', disposable.removed === true && !existsSync(managedRoot(installTmp)), true)

  const otherArchive = Buffer.from(archiveData)
  const wrongFetch = async (url) => {
    if (url.endsWith('.sha256')) return new Response('0'.repeat(64) + '  ' + asset + '\n', { status: 200 })
    return new Response(otherArchive, { status: 200 })
  }
  let mismatchRefused = false
  try {
    await installManagedEngine({
      version: 'v9.9.8',
      platform: process.platform,
      arch: process.arch,
      tmpdir: installTmp,
      fetchImpl: wrongFetch,
      probe: async () => ({ ok: true, version: '9.9.8' }),
    })
  } catch {
    mismatchRefused = true
  }
  check('a mismatched SHA-256 publishes nothing', mismatchRefused && listManagedEngines({ tmpdir: installTmp }).length === 0, true)

  section('removal only touches the owned temporary folder')
  const unownedTmp = path.join(root, 'unowned-tmp')
  const unowned = managedRoot(unownedTmp)
  mkdirSync(unowned, { recursive: true })
  writeFileSync(path.join(unowned, 'keep.txt'), 'keep', 'utf8')
  let refusedUnowned = false
  try { removeManagedEngines({ tmpdir: unownedTmp }) } catch { refusedUnowned = true }
  check('an unowned folder with the same name is refused', refusedUnowned && existsSync(path.join(unowned, 'keep.txt')), true)
  check('removing when nothing is installed is a no-op', removeManagedEngines({ tmpdir: path.join(root, 'no-such-tmp') }).removed, false)

  section('the tools drive the fake CLI')
  const status = await byName.sculta_status.execute({})
  check('sculta_status finds the fake engine and version', status.view.ok === true && status.view.engine.version === '0.5.1', true)
  const noConfirm = await byName.sculta_engine.execute({ action: 'install' })
  check('sculta_engine install refuses without the confirmation word', noConfirm.view.ok === false && /confirm/.test(noConfirm.text), true)
  const noRemoveConfirm = await byName.sculta_engine.execute({ action: 'remove', confirm: 'install' })
  check('sculta_engine remove refuses a mismatched confirmation word', noRemoveConfirm.view.ok === false, true)
  const spec = await byName.sculta_spec.execute({ topic: 'limits' })
  check('sculta_spec returns the installed reference', spec.view.ok === true && /Fake Sculta spec/.test(spec.text), true)
  const evaluated = await byName.sculta_eval.execute({ file: 'model.sculta', critique: true }, exec)
  check('sculta_eval returns the observation', evaluated.view.ok === true && evaluated.view.observation.parts.model.watertight === true, true)
  writeFileSync(path.join(workspace, 'bad.sculta'), 'bad = box(1,1,1)\n', 'utf8')
  const strictFailed = await byName.sculta_eval.execute({ file: 'bad.sculta' }, exec)
  check('a strict failure is reported, not hidden', strictFailed.view.ok === false && strictFailed.view.exitCode === 3, true)
  writeFileSync(path.join(workspace, 'syntax.sculta'), 'nope\n', 'utf8')
  const syntaxFailed = await byName.sculta_eval.execute({ file: 'syntax.sculta' }, exec)
  check('a syntax failure includes the engine message', syntaxFailed.view.ok === false && /syntax failure/.test(syntaxFailed.text), true)
  const rendered = await byName.sculta_render.execute({ file: 'model.sculta', out: 'out/preview.png', size: 64 }, exec)
  check('sculta_render writes and measures the PNG', rendered.view.ok === true && rendered.view.width === 64 && rendered.view.height === 48 && existsSync(path.join(workspace, 'out', 'preview.png')), true)
  const renderAgain = await byName.sculta_render.execute({ file: 'model.sculta', out: 'out/preview.png' }, exec)
  check('sculta_render refuses to overwrite by default', renderAgain.view.ok === false && /overwrite/.test(renderAgain.text), true)
  const renderedAgain = await byName.sculta_render.execute({ file: 'model.sculta', out: 'out/preview.png', overwrite: true }, exec)
  check('sculta_render replaces only with overwrite true', renderedAgain.view.ok === true, true)
  const blueprint = await byName.sculta_render.execute({ file: 'model.sculta', out: 'out/blueprint.svg', kind: 'blueprint' }, exec)
  check('sculta_render can produce the SVG blueprint', blueprint.view.ok === true && blueprint.view.kind === 'blueprint', true)
  const exported = await byName.sculta_export.execute({ file: 'model.sculta', out: 'out/model.glb' }, exec)
  check('sculta_export writes a GLB and validates its header', exported.view.ok === true && exported.view.bytes === 12 && exported.view.format === 'glb', true)
  const badExport = await byName.sculta_export.execute({ file: 'bad.sculta', out: 'out/bad.glb' }, exec)
  check('a failed export publishes no file', badExport.view.ok === false && !existsSync(path.join(workspace, 'out', 'bad.glb')), true)
  const wasmInspect = await byName.sculta_inspect.execute({ file: 'out/model.glb' }, exec)
  check('a WASM CLI is refused for native-only inspect, explicitly', wasmInspect.view.ok === false && /native Sculta CLI/.test(wasmInspect.text), true)
  const wasmConvert = await byName.sculta_convert.execute({ input: 'out/model.glb', out: 'out/convert.png' }, exec)
  check('a WASM CLI is refused for native-only convert, explicitly', wasmConvert.view.ok === false && /native Sculta CLI/.test(wasmConvert.text), true)
  const escapedTool = await byName.sculta_eval.execute({ file: outside }, exec)
  check('the tool refuses a source outside the session workspace', escapedTool.view.ok === false && /outside/.test(escapedTool.text), true)

  section('skills and examples')
  check('four skills are declared', SKILL_FILES.length, 4)
  for (const entry of SKILL_FILES) {
    const file = path.join(packageRoot, 'skills', entry.name, 'SKILL.md')
    check('skill ' + entry.name + ' exists', existsSync(file), true)
    if (existsSync(file)) {
      const text = readFileSync(file, 'utf8')
      check('skill ' + entry.name + ' names its own frontmatter', text.startsWith('---\n') && text.includes('name: ' + entry.name + '\n'), true)
      check('skill ' + entry.name + ' names the tool surface', /sculta_(status|eval|render|export|inspect|convert|engine)/.test(text), true)
    }
  }
  check('the bracket example exists', existsSync(path.join(packageRoot, 'examples', 'bracket.sculta')), true)
  check('the multi-part example exists', existsSync(path.join(packageRoot, 'examples', 'desk-lamp.sculta')), true)

  section('the live Sculta engine (skipped loudly when absent)')
  const liveEnv = { ...process.env }
  delete liveEnv.DSH_SCULTA_BIN
  const live = resolveEngine({ env: liveEnv, platform: process.platform, arch: process.arch, tmpdir: tmpdir() })
  if (!live) {
    console.log('skip the live Sculta round: no engine on PATH, in DSH_SCULTA_BIN, in the standard folder, or in the managed temp folder')
    console.log('     the pure checks above are the contract; sculta_engine install is an explicit user action and is not run by this check')
  } else {
    const liveDeps = createDeps({ logger: {}, get: () => undefined }, { env: liveEnv, platform: process.platform, arch: process.arch, tmpdir: tmpdir() })
    const liveTools = Object.fromEntries(buildTools(liveDeps).map((tool) => [tool.name, tool]))
    const liveWs = path.join(root, 'live-workspace')
    mkdirSync(path.join(liveWs, 'out'), { recursive: true })
    copyFileSync(path.join(packageRoot, 'examples', 'bracket.sculta'), path.join(liveWs, 'bracket.sculta'))
    copyFileSync(path.join(packageRoot, 'examples', 'desk-lamp.sculta'), path.join(liveWs, 'lamp.sculta'))
    const liveExec = { agent: { session: { id: 'live', header: { cwd: liveWs } } } }
    const liveStatus = await liveTools.sculta_status.execute({})
    check('the live engine answers its version', liveStatus.view.ok === true && /^\d+\.\d+\.\d+/.test(liveStatus.view.engine.version), true)
    const liveEval = await liveTools.sculta_eval.execute({ file: 'bracket.sculta', critique: true }, liveExec)
    check('the bracket example passes strict evaluation', liveEval.view.ok === true && liveEval.view.observation.parts.bracket.watertight === true, true)
    const liveFenced = await liveTools.sculta_eval.execute({ file: 'bracket.sculta', fsRoot: '.' }, liveExec)
    check('an explicit fsRoot import directory is accepted by the live CLI', liveFenced.view.ok === true, true)
    const liveLamp = await liveTools.sculta_eval.execute({ file: 'lamp.sculta', critique: true }, liveExec)
    check('the multi-part example passes strict evaluation', liveLamp.view.ok === true && Object.keys(liveLamp.view.observation.parts).length === 3, true)
    const liveSpec = await liveTools.sculta_spec.execute({ topic: 'limits' })
    check('the installed spec answers', liveSpec.view.ok === true && liveSpec.text.length > 20, true)
    const liveRender = await liveTools.sculta_render.execute({ file: 'bracket.sculta', out: 'out/bracket.png', view: 'iso', size: 256 }, liveExec)
    check('the live engine writes a real PNG preview', liveRender.view.ok === true && liveRender.view.width === 256 && liveRender.view.height === 256, true)
    const liveExport = await liveTools.sculta_export.execute({ file: 'bracket.sculta', out: 'out/bracket.glb' }, liveExec)
    check('the live engine exports a valid GLB', liveExport.view.ok === true && liveExport.view.bytes > 100, true)
    if (live.surface === 'native') {
      const liveInspect = await liveTools.sculta_inspect.execute({ file: 'out/bracket.glb' }, liveExec)
      check('native inspect reads the exported GLB', liveInspect.view.ok === true && liveInspect.view.observation.ok === true, true)
      const liveConvert = await liveTools.sculta_convert.execute({ input: 'out/bracket.glb', out: 'out/bracket-converted.stl' }, liveExec)
      check('native convert writes an STL', liveConvert.view.ok === true && liveConvert.view.format === 'stl' && existsSync(path.join(liveWs, 'out', 'bracket-converted.stl')), true)
      const source = readFileSync(path.join(packageRoot, 'skills', 'sculta-modeling', 'SKILL.md'), 'utf8')
      const block = /```sculta\n([\s\S]*?)```/.exec(source)
      check('the modeling skill contains a sculta example', Boolean(block && block[1].length > 20), true)
      if (block) {
        writeFileSync(path.join(liveWs, 'skill-example.sculta'), block[1], 'utf8')
        const skillEval = await liveTools.sculta_eval.execute({ file: 'skill-example.sculta' }, liveExec)
        check('the skill example evaluates on the live engine', skillEval.view.ok === true, true)
      }
    } else {
      console.log('skip native-only live inspect/convert: the discovered engine is the npm/WASM CLI')
    }
  }
} finally {
  try {
    rmSync(root, { recursive: true, force: true })
  } catch {
    // the temp check folder is disposable
  }
}

console.log('')
if (failures > 0) {
  console.log(failures + ' check(s) FAILED of ' + checks)
  process.exit(1)
}
console.log('all ' + checks + ' checks passed')
