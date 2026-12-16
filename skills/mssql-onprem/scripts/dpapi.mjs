import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { closeSync, linkSync, openSync, readFileSync, renameSync, rmSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { ClientError, prepareDirectory, service } from './runtime.mjs'

// Never resolve a credential helper from PATH or the calling project's directory.
const powershell = '/mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe'
const unavailable = 'DPAPI_UNAVAILABLE: check WSL interop, Windows PowerShell and the signed-in Windows account. See references/troubleshooting.md.'
const invalid = 'DPAPI_ERROR: cannot decrypt this profile. Check the original Windows account and PC. See references/troubleshooting.md.'

function decode(value) {
  const bytes = Buffer.from(value, 'base64')
  if (!bytes.length || bytes.toString('base64') !== value) throw new ClientError(invalid)
  return bytes
}

export function createDpapi(run = spawnSync) {
  // Only the fixed operation name enters the script. Pipe UTF-8 data as Base64
  // to avoid Windows console encoding and command-line length limitations.
  function transform(method, bytes) {
    const script = [
      "$ErrorActionPreference = 'Stop'",
      'Add-Type -AssemblyName System.Security',
      '$inputBytes = [Convert]::FromBase64String([Console]::In.ReadToEnd())',
      `$scope = [Text.Encoding]::UTF8.GetBytes('${service}')`,
      "try { $result = [Security.Cryptography.ProtectedData]::" + method + "($inputBytes, $scope, 'CurrentUser') } catch { exit 2 }",
      '[Console]::Out.Write([Convert]::ToBase64String($result))',
    ].join('; ')
    const result = run(powershell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script], {
      cwd: dirname(powershell), shell: false, timeout: 15000, encoding: 'utf8',
      input: bytes.toString('base64'), windowsHide: true,
    })
    // Neither stderr nor the raw child exception is safe to print.
    if (result.status === 2 && method === 'Unprotect') throw new ClientError(invalid)
    if (result.error || result.status !== 0 || !result.stdout) throw new ClientError(unavailable)
    return decode(result.stdout.trim())
  }
  return {
    protect: text => transform('Protect', Buffer.from(text, 'utf8')).toString('base64'),
    unprotect: blob => transform('Unprotect', decode(blob)).toString('utf8'),
  }
}

// One private file pins the backend and holds only a DPAPI blob. Publish it
// atomically, without clobbering a concurrently registered alias on init.
export function saveDpapi(path, ciphertext, replace = false) {
  const temp = path + '.' + randomUUID()
  const fd = openSync(temp, 'wx', 0o600)
  try {
    try {
      writeFileSync(fd, 'wsl-dpapi\n' + ciphertext + '\n')
    } finally {
      closeSync(fd)
    }
    if (replace) return renameSync(temp, path)
    linkSync(temp, path)
  } catch (error) {
    if (error.code === 'EEXIST') throw new ClientError('ALREADY_EXISTS: use edit to change an existing profile.')
    throw error
  } finally {
    rmSync(temp, { force: true })
  }
}

export function checkDpapi(directory, dpapi = createDpapi()) {
  prepareDirectory(dirname(directory))
  prepareDirectory(directory)
  const sample = randomUUID()
  const path = join(directory, '.probe-' + sample)
  saveDpapi(path, dpapi.protect(sample))
  try {
    const [, blob] = readFileSync(path, 'utf8').split('\n')
    if (dpapi.unprotect(blob) !== sample) throw new ClientError(unavailable)
  } finally {
    unlinkSync(path)
  }
}
