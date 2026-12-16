import { createHash } from 'node:crypto'
import { lstatSync, mkdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir, release } from 'node:os'
import { join } from 'node:path'

// Agent sessions may lack WSL's environment variables even on the WSL kernel.
export function detectPlatform(platform, kernel, env) {
  if (platform === 'linux' && (/microsoft|wsl/i.test(kernel) || env.WSL_INTEROP || env.WSL_DISTRO_NAME)) return 'wsl'
  return platform
}

export const hostPlatform = detectPlatform(process.platform, release(), process.env)

// Keep both native libraries and per-user state outside the skill's content hash.
export const root = join(homedir(), '.config', 'ai-skills', 'mssql-onprem')
export const service = 'agent-skills.mssql-onprem.v1'
const lock = readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8')
const id = createHash('sha256').update(lock.replaceAll('\r\n', '\n')).digest('hex').slice(0, 16)
export const runtime = join(root, 'node-' + process.platform + '-' + process.arch + '-' + id)
export const profiles = join(root, 'keyring')

export class ClientError extends Error {}

export function checkPrivate(path, directory = true) {
  const info = lstatSync(path)
  const privateMode = process.platform === 'win32' ||
    (info.uid === process.getuid() && (info.mode & 0o077) === 0)
  if (!privateMode || !(directory ? info.isDirectory() : info.isFile())) {
    throw new ClientError('UNSAFE_PATH: check ownership, permissions and symbolic links in ~/.config/ai-skills/mssql-onprem.')
  }
}

export function prepareDirectory(path) {
  mkdirSync(path, { mode: 0o700, recursive: true })
  checkPrivate(path)
}

export function keyring() {
  try {
    checkPrivate(root)
    checkPrivate(runtime)
    const require = createRequire(import.meta.url)
    const { Entry } = require(join(runtime, 'node_modules', '@napi-rs', 'keyring'))
    if (typeof Entry === 'function') return Entry
  } catch (error) {
    if (error instanceof ClientError) throw error
  }
  const setup = hostPlatform === 'wsl' ? 'npm run setup -- --keyring' : 'npm run setup'
  throw new ClientError('MISSING_DEPENDENCY: run ' + setup + ' in the mssql-onprem directory.')
}
