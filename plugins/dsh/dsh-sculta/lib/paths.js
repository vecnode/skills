/**
 * Workspace path policy. Inputs must exist and resolve inside the session
 * workspace (or an allowRoot authorised for the call). Outputs may be new, but
 * their nearest existing ancestor must resolve inside that same set.
 */

import { existsSync, mkdirSync, realpathSync, statSync } from 'node:fs'
import path from 'node:path'

function inside(root, target) {
  const relative = path.relative(root, target)
  return relative === '' || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative))
}

function rootSet(workspace, allowRoot) {
  if (typeof workspace !== 'string' || workspace.trim() === '' || !path.isAbsolute(workspace)) {
    throw new Error('The session has no absolute workspace path; Sculta file tools cannot resolve files.')
  }
  const workspaceReal = realpathSync(workspace)
  if (!statSync(workspaceReal).isDirectory()) throw new Error('The session workspace is not a directory.')
  const roots = [workspaceReal]
  if (typeof allowRoot === 'string' && allowRoot.trim() !== '') {
    const allowed = path.isAbsolute(allowRoot) ? allowRoot : path.resolve(workspace, allowRoot)
    const allowedReal = realpathSync(allowed)
    if (!statSync(allowedReal).isDirectory()) throw new Error('allowRoot must name a directory: ' + allowRoot)
    roots.push(allowedReal)
  }
  return { workspaceReal, roots }
}

function assertAllowed(roots, target, label) {
  if (!roots.some((root) => inside(root, target))) {
    throw new Error(label + ' resolves outside this session workspace (or the allowRoot for this call). Use a path inside the workspace, or pass allowRoot for this call.')
  }
}

/** Resolve an existing input file and prove it is inside an allowed root. */
export function scopeInputPath(input, { workspace, allowRoot } = {}) {
  if (typeof input !== 'string' || input.trim() === '') throw new Error('a file path is required')
  const { workspaceReal, roots } = rootSet(workspace, allowRoot)
  const lexical = path.isAbsolute(input) ? path.normalize(input) : path.resolve(workspaceReal, input)
  if (!existsSync(lexical)) throw new Error('file does not exist: ' + input)
  const real = realpathSync(lexical)
  assertAllowed(roots, real, 'input')
  if (!statSync(real).isFile()) throw new Error('input is not a file: ' + input)
  return { path: real, lexical, workspace: workspaceReal, roots }
}

/** Resolve an existing directory for Sculta's `--fs-root` import fence. */
export function scopeDirectoryPath(input, { workspace, allowRoot } = {}) {
  if (typeof input !== 'string' || input.trim() === '') throw new Error('a directory path is required')
  const { workspaceReal, roots } = rootSet(workspace, allowRoot)
  const lexical = path.isAbsolute(input) ? path.normalize(input) : path.resolve(workspaceReal, input)
  if (!existsSync(lexical)) throw new Error('directory does not exist: ' + input)
  const real = realpathSync(lexical)
  assertAllowed(roots, real, 'import directory')
  if (!statSync(real).isDirectory()) throw new Error('import root is not a directory: ' + input)
  return { path: real, lexical, workspace: workspaceReal, roots }
}

/**
 * Resolve a destination that may not exist yet. Parent directories are not
 * created here; call `ensureParent` after the path is accepted.
 */
export function scopeOutputPath(input, { workspace, allowRoot } = {}) {
  if (typeof input !== 'string' || input.trim() === '') throw new Error('an output path is required')
  const { workspaceReal, roots } = rootSet(workspace, allowRoot)
  const lexical = path.isAbsolute(input) ? path.normalize(input) : path.resolve(workspaceReal, input)
  if (existsSync(lexical)) {
    const real = realpathSync(lexical)
    assertAllowed(roots, real, 'output')
    if (!statSync(real).isFile()) throw new Error('output already exists and is not a file: ' + input)
    return { path: real, lexical, existed: true, workspace: workspaceReal, roots }
  }
  let cursor = path.dirname(lexical)
  const tail = [path.basename(lexical)]
  while (!existsSync(cursor)) {
    const parent = path.dirname(cursor)
    if (parent === cursor) throw new Error('could not find an existing parent for output: ' + input)
    tail.unshift(path.basename(cursor))
    cursor = parent
  }
  const realAncestor = realpathSync(cursor)
  if (!statSync(realAncestor).isDirectory()) throw new Error('an output parent is not a directory: ' + cursor)
  const projected = path.join(realAncestor, ...tail)
  assertAllowed(roots, projected, 'output')
  return { path: projected, lexical, existed: false, workspace: workspaceReal, roots }
}

/** Create accepted parent folders and re-check the real parent after creation. */
export function ensureParent(scoped) {
  const parent = path.dirname(scoped.path)
  mkdirSync(parent, { recursive: true })
  const realParent = realpathSync(parent)
  assertAllowed(scoped.roots, realParent, 'output parent')
  return scoped.path
}

export function relativeToWorkspace(file, workspace) {
  const relative = path.relative(workspace, file)
  return relative === '' || relative.startsWith('..') || path.isAbsolute(relative) ? file : relative
}
