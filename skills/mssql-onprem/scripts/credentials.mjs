import { existsSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { checkDpapi, createDpapi, saveDpapi } from './dpapi.mjs'
import { ClientError, checkPrivate, hostPlatform, keyring, prepareDirectory, profiles, service } from './runtime.mjs'

const validName = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,63}$/

export function checkName(name) {
  if (typeof name !== 'string' || !validName.test(name)) throw new ClientError('INVALID_PROFILE: use a short alias such as dev or team-dev.')
}

export function validate(profile) {
  for (const key of ['host', 'database', 'username', 'password']) {
    const value = profile?.[key]
    if (typeof value !== 'string' || !value || /[\r\n\0]/.test(value)) {
      throw new ClientError('INVALID_PROFILE: check ' + key + '.')
    }
  }
  if (!/^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(profile.host) ||
      !Number.isInteger(profile.port) || profile.port < 1 || profile.port > 65535 ||
      !profile.database.trim() || !profile.username.trim() ||
      typeof profile.trust_server_certificate !== 'boolean') {
    throw new ClientError('INVALID_PROFILE: check hostname, port, SQL login, database and certificate settings.')
  }
  return profile
}

export function backend(session, platform = hostPlatform) {
  if (platform === 'wsl') return session ? 'keyutils' : 'wsl-dpapi'
  if (platform === 'linux') return session ? 'keyutils' : 'secret-service'
  if (session) throw new ClientError('INVALID_OPTION: --session is only available on Linux and WSL.')
  if (platform === 'win32' || platform === 'darwin') return platform
  throw new ClientError('UNSUPPORTED_PLATFORM: use Windows, macOS or Linux.')
}

function keyringCall(operation) {
  try {
    return operation()
  } catch (error) {
    // Native errors can contain the credential, platform details or account name.
    if (error.code === 'NoStorageAccess') {
      throw new ClientError('LOCKED: unlock the OS credential store or check session access. See README.md.')
    }
    if (error.code === 'PlatformFailure' && process.platform === 'linux') {
      throw new ClientError('KEYRING_ERROR: check the user D-Bus session and Secret Service. See references/troubleshooting.md.')
    }
    if (error.code === 'TooLong') throw new ClientError('INVALID_PROFILE: profile exceeds the OS credential size limit.')
    throw new ClientError('KEYRING_ERROR: check access to the selected OS credential store. See README.md.')
  }
}

function missing() {
  return new ClientError('NOT_CONFIGURED: run init in your own terminal. See README.md.')
}

export class Vault {
  constructor(Entry, directory = profiles, { platform = hostPlatform, dpapi = createDpapi() } = {}) {
    this.Entry = Entry
    this.directory = directory
    this.platform = platform
    this.dpapi = dpapi
  }

  // Listing aliases never opens a credential store.
  list() {
    if (!existsSync(this.directory)) return []
    checkPrivate(this.directory)
    return readdirSync(this.directory)
      .map(file => /^profile-(.+)\.store$/.exec(file)?.[1])
      .filter(name => name && validName.test(name)).sort()
  }

  path(name) {
    checkName(name)
    return join(this.directory, 'profile-' + name + '.store')
  }

  nativeEntry(name, store) {
    // Existing WSL markers keep using their original Linux provider.
    const platform = this.platform === 'wsl' ? 'linux' : this.platform
    if (store !== backend(store === 'keyutils', platform)) throw new ClientError('INVALID_PROFILE: incompatible keyring backend.')
    const options = platform === 'linux' ? { linux: { store } } : undefined
    const Entry = this.Entry ?? keyring()
    return keyringCall(() => new Entry(service, name, options))
  }

  preflight(name, session) {
    checkName(name)
    const store = backend(session, this.platform)
    if (this.list().includes(name)) throw new ClientError('ALREADY_EXISTS: use edit to change an existing profile.')
    if (store === 'wsl-dpapi') checkDpapi(this.directory, this.dpapi)
    else this.nativeEntry(name, store)
    return store
  }

  existing(name) {
    const marker = this.path(name)
    if (!this.list().includes(name)) throw missing()
    checkPrivate(dirname(this.directory))
    checkPrivate(marker, false)
    const [store, blob, ...extra] = readFileSync(marker, 'utf8').trim().split(/\r?\n/)
    if (extra.length || (store !== 'wsl-dpapi' && blob !== undefined)) throw new ClientError('INVALID_PROFILE: malformed store file.')
    if (store === 'wsl-dpapi') {
      if (this.platform !== 'wsl' || !blob) throw new ClientError('INVALID_PROFILE: expected a WSL DPAPI profile.')
      return { blob }
    }
    return { entry: this.nativeEntry(name, store) }
  }

  load(name) {
    const { entry, blob } = this.existing(name)
    const raw = blob ? this.dpapi.unprotect(blob) : keyringCall(() => entry.getPassword())
    if (raw === null) {
      throw new ClientError('NOT_CONFIGURED: keyring entry missing or session expired. Confirm the store, then remove the stale alias and register again.')
    }
    let profile
    try {
      profile = JSON.parse(raw)
    } catch {
      throw new ClientError('INVALID_PROFILE: keyring entry is not valid JSON.')
    }
    if (profile?.alias !== name) throw new ClientError('INVALID_PROFILE: keyring alias mismatch.')
    return validate(profile)
  }

  add(name, profile, session = false) {
    const marker = this.path(name)
    const store = backend(session, this.platform)
    validate(profile)
    prepareDirectory(dirname(this.directory))
    prepareDirectory(this.directory)
    if (existsSync(marker)) throw new ClientError('ALREADY_EXISTS: use edit to change an existing profile.')
    const raw = JSON.stringify({ ...profile, alias: name })
    if (store === 'wsl-dpapi') return saveDpapi(marker, this.dpapi.protect(raw))
    const entry = this.nativeEntry(name, store)
    if (keyringCall(() => entry.getPassword()) !== null) {
      throw new ClientError('ALREADY_EXISTS: a keyring entry already exists for this alias. Check the OS credential store.')
    }
    writeFileSync(marker, store + '\n', { mode: 0o600, flag: 'wx' })
    try {
      keyringCall(() => entry.setPassword(raw))
    } catch (error) {
      unlinkSync(marker)
      throw error
    }
  }

  edit(name, profile) {
    validate(profile)
    const { entry, blob } = this.existing(name)
    const raw = JSON.stringify({ ...profile, alias: name })
    if (blob) return saveDpapi(this.path(name), this.dpapi.protect(raw), true)
    if (keyringCall(() => entry.getPassword()) === null) throw missing()
    keyringCall(() => entry.setPassword(raw))
  }

  remove(name) {
    const { entry } = this.existing(name)
    if (entry) keyringCall(() => entry.deletePassword())
    unlinkSync(this.path(name))
  }
}
