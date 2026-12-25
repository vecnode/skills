/**
 * The two archive shapes the official Sculta release uses, read without a
 * dependency and without extracting untrusted paths: a Windows ZIP and the
 * macOS/Linux .tar.gz carrying `sculta` at the archive root.
 *
 * Only the one executable this row needs is returned. Entry names are never
 * used as output paths.
 */

import { gunzipSync, inflateRawSync } from 'node:zlib'

const MAX_UNCOMPRESSED = 64 * 1024 * 1024

function need(buffer, start, length, what) {
  if (!Number.isInteger(start) || !Number.isInteger(length) || start < 0 || length < 0 || start + length > buffer.length) {
    throw new Error('truncated archive while reading ' + what)
  }
}

function normalizedEntryName(name) {
  let value = String(name).replaceAll('\\', '/')
  while (value.startsWith('./')) value = value.slice(2)
  if (value === '' || value.startsWith('/') || /^[A-Za-z]:/.test(value)) {
    throw new Error('archive entry has an absolute path: ' + name)
  }
  const parts = value.split('/')
  if (parts.some((part) => part === '..')) throw new Error('archive entry escapes its root: ' + name)
  return value
}

/**
 * Read the central directory of a non-ZIP64 archive and return the named
 * regular files as Buffers. Deflate and Store are the only methods accepted.
 */
export function readZipEntries(buffer, wanted) {
  const wantedSet = new Set(wanted)
  const min = 22
  if (buffer.length < min) throw new Error('not a ZIP archive: too short')

  let eocd = -1
  const lowest = Math.max(0, buffer.length - 22 - 0xffff)
  for (let at = buffer.length - 22; at >= lowest; at -= 1) {
    if (buffer.readUInt32LE(at) === 0x06054b50) {
      eocd = at
      break
    }
  }
  if (eocd < 0) throw new Error('not a ZIP archive: end record not found')

  const total = buffer.readUInt16LE(eocd + 10)
  const directorySize = buffer.readUInt32LE(eocd + 12)
  const directoryStart = buffer.readUInt32LE(eocd + 16)
  if (total === 0xffff || directorySize === 0xffffffff || directoryStart === 0xffffffff) {
    throw new Error('ZIP64 archives are not supported by the managed Sculta installer')
  }
  need(buffer, directoryStart, directorySize, 'ZIP central directory')

  const found = new Map()
  let at = directoryStart
  const directoryEnd = directoryStart + directorySize
  for (let index = 0; index < total; index += 1) {
    need(buffer, at, 46, 'ZIP central file header')
    if (buffer.readUInt32LE(at) !== 0x02014b50) throw new Error('invalid ZIP central file header')
    const method = buffer.readUInt16LE(at + 10)
    const compressedSize = buffer.readUInt32LE(at + 20)
    const uncompressedSize = buffer.readUInt32LE(at + 24)
    const nameLength = buffer.readUInt16LE(at + 28)
    const extraLength = buffer.readUInt16LE(at + 30)
    const commentLength = buffer.readUInt16LE(at + 32)
    const localStart = buffer.readUInt32LE(at + 42)
    need(buffer, at + 46, nameLength, 'ZIP entry name')
    const name = normalizedEntryName(buffer.subarray(at + 46, at + 46 + nameLength).toString('utf8'))
    at += 46 + nameLength + extraLength + commentLength
    if (at > directoryEnd) throw new Error('ZIP central directory overran its declared size')
    if (!wantedSet.has(name)) continue
    if (compressedSize === 0xffffffff || uncompressedSize === 0xffffffff || localStart === 0xffffffff) {
      throw new Error('ZIP64 entry is not supported: ' + name)
    }
    if (uncompressedSize > MAX_UNCOMPRESSED) throw new Error('archive entry is too large: ' + name)
    need(buffer, localStart, 30, 'ZIP local file header')
    if (buffer.readUInt32LE(localStart) !== 0x04034b50) throw new Error('invalid ZIP local file header')
    const localNameLength = buffer.readUInt16LE(localStart + 26)
    const localExtraLength = buffer.readUInt16LE(localStart + 28)
    const dataStart = localStart + 30 + localNameLength + localExtraLength
    need(buffer, dataStart, compressedSize, 'ZIP compressed data')
    const compressed = buffer.subarray(dataStart, dataStart + compressedSize)
    let data
    if (method === 0) data = Buffer.from(compressed)
    else if (method === 8) {
      try {
        data = inflateRawSync(compressed, { maxOutputLength: MAX_UNCOMPRESSED })
      } catch (error) {
        throw new Error('could not inflate ZIP entry ' + name + ': ' + (error && error.message ? error.message : String(error)))
      }
    } else throw new Error('unsupported ZIP compression method ' + method + ' for ' + name)
    if (data.length !== uncompressedSize) throw new Error('ZIP entry size does not match its header: ' + name)
    found.set(name, data)
  }
  return found
}

function cString(block, start, length) {
  const slice = block.subarray(start, start + length)
  const zero = slice.indexOf(0)
  return (zero === -1 ? slice : slice.subarray(0, zero)).toString('utf8')
}

/** Read the wanted regular files from an uncompressed POSIX tar stream. */
export function readTarEntries(tar, wanted) {
  const wantedSet = new Set(wanted)
  const found = new Map()
  let at = 0
  let longName = null
  while (at + 512 <= tar.length) {
    const header = tar.subarray(at, at + 512)
    if (header.every((byte) => byte === 0)) break
    const nameField = cString(header, 0, 100)
    const prefix = cString(header, 345, 155)
    const baseName = prefix === '' ? nameField : prefix + '/' + nameField
    const sizeField = cString(header, 124, 12).trim()
    if (!/^[0-7]+$/.test(sizeField)) throw new Error('tar entry has no octal size: ' + baseName)
    const size = parseInt(sizeField, 8)
    if (!Number.isSafeInteger(size) || size < 0 || size > MAX_UNCOMPRESSED) throw new Error('tar entry has an invalid size: ' + baseName)
    const type = String.fromCharCode(header[156] || 48)
    at += 512
    need(tar, at, size, 'tar entry data')
    const data = tar.subarray(at, at + size)
    at += Math.ceil(size / 512) * 512
    if (type === 'L') {
      longName = data.toString('utf8').replace(/\0+$/, '')
      continue
    }
    const effective = longName === null ? baseName : longName
    longName = null
    const normalized = normalizedEntryName(effective)
    if ((type === '0' || type === '\0') && wantedSet.has(normalized)) found.set(normalized, Buffer.from(data))
  }
  return found
}

/**
 * Return the executable bytes from a Sculta release archive.
 *
 * @param archive - the whole archive Buffer.
 * @param archiveName - the official asset name, which determines the format.
 * @returns `{ name, data }` where name is `sculta.exe` or `sculta`.
 */
export function extractScultaExecutable(archive, archiveName) {
  const windows = String(archiveName).endsWith('.zip')
  const binaryName = windows ? 'sculta.exe' : 'sculta'
  let files
  if (windows) {
    files = readZipEntries(archive, [binaryName])
  } else {
    let tar
    try {
      tar = gunzipSync(archive, { maxOutputLength: MAX_UNCOMPRESSED })
    } catch (error) {
      throw new Error('could not decompress the official Sculta archive: ' + (error && error.message ? error.message : String(error)))
    }
    files = readTarEntries(tar, [binaryName])
  }
  const data = files.get(binaryName)
  if (!data || data.length === 0) throw new Error('the archive does not contain the expected Sculta executable (' + binaryName + ')')
  return { name: binaryName, data }
}
