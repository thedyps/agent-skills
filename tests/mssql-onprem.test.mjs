import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { batch, sqlcmdArgs, sqlcmdEnv } from '../skills/mssql-onprem/scripts/connection.mjs'
import { backend, validate, Vault } from '../skills/mssql-onprem/scripts/credentials.mjs'
import { createDpapi, saveDpapi } from '../skills/mssql-onprem/scripts/dpapi.mjs'
import { detectPlatform, hostPlatform } from '../skills/mssql-onprem/scripts/runtime.mjs'

const skill = fileURLToPath(new URL('../skills/mssql-onprem/', import.meta.url))
const profile = {
  host: 'db.example.invalid', port: 1433, database: '테스트 DB', username: 'reader',
  password: 'dummy-only', trust_server_certificate: false,
}

function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), 'mssql-onprem-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

function fixture(t) {
  const values = new Map()
  class Entry {
    constructor(service, name, opts) {
      assert.equal(opts?.linux?.store, process.platform === 'linux' ? 'secret-service' : undefined)
      this.key = service + '/' + name
    }
    getPassword() { return values.get(this.key) ?? null }
    setPassword(value) { values.set(this.key, value) }
    deletePassword() { return values.delete(this.key) }
  }
  const directory = join(temp(t), 'keyring')
  return { vault: new Vault(Entry, directory, { platform: process.platform }), values, Entry, directory }
}

test('WSL detection works in agent sessions without WSL environment variables', () => {
  assert.equal(detectPlatform('linux', '6.18.64.2-microsoft-standard-WSL2', {}), 'wsl')
  assert.equal(detectPlatform('linux', '4.4.0-19041-Microsoft', {}), 'wsl')
  assert.equal(detectPlatform('linux', 'custom', { WSL_INTEROP: '/run/WSL/42_interop' }), 'wsl')
  assert.equal(detectPlatform('linux', 'custom', { WSL_DISTRO_NAME: 'Fedora' }), 'wsl')
  assert.equal(detectPlatform('linux', '6.18.1.fc44', {}), 'linux')
  assert.equal(detectPlatform('win32', 'Windows', { WSL_DISTRO_NAME: 'Fedora' }), 'win32')
})

test('Windows, macOS, Linux and WSL select distinct stores without silent fallback', () => {
  assert.equal(backend(false, 'win32'), 'win32')
  assert.equal(backend(false, 'darwin'), 'darwin')
  assert.equal(backend(false, 'linux'), 'secret-service')
  assert.equal(backend(true, 'linux'), 'keyutils')
  assert.equal(backend(false, 'wsl'), 'wsl-dpapi')
  assert.equal(backend(true, 'wsl'), 'keyutils')
  for (const platform of ['win32', 'darwin']) assert.throws(() => backend(true, platform), /INVALID_OPTION/)
})

test('only alias and store are on disk, profiles survive a new CLI instance', t => {
  const { vault, values, directory, Entry } = fixture(t)
  vault.add('dev', profile)
  vault.add('demo', profile)
  assert.throws(() => vault.add('dev', profile), /ALREADY_EXISTS/)
  assert.deepEqual(vault.list(), ['demo', 'dev'])
  for (const name of readdirSync(directory)) {
    assert.equal(readFileSync(join(directory, name), 'utf8').trim(), backend(false, process.platform))
  }
  assert.deepEqual(new Vault(Entry, directory).load('dev'), { ...profile, alias: 'dev' })
  vault.edit('dev', { ...profile, password: 'updated' })
  assert.equal(vault.load('dev').password, 'updated')
  assert.equal(vault.load('demo').password, profile.password)
  vault.remove('dev')
  assert.throws(() => vault.load('dev'), /NOT_CONFIGURED/)
  assert.equal(values.size, 1)
})

test('invalid aliases, ports, hosts and multi-line values cannot become profiles', t => {
  const { vault } = fixture(t)
  for (const alias of ['../dev', 'a/b', '', '-S', 'a'.repeat(65)]) {
    assert.throws(() => vault.add(alias, profile), /INVALID_PROFILE/)
  }
  for (const bad of [{ port: 0 }, { port: 65536 }, { port: 12.5 }, { host: 'host,12' },
    { username: 'abc\n' }, { password: '' }, { trust_server_certificate: 'yes' }]) {
    assert.throws(() => validate({ ...profile, ...bad }), /INVALID_PROFILE/)
  }
})

test('failed writes leave no marker and raw errors never expose credentials', t => {
  const { vault, Entry } = fixture(t)
  Entry.prototype.setPassword = () => { throw Object.assign(new Error(profile.password), { code: 'NoStorageAccess' }) }
  assert.throws(() => vault.add('dev', profile), error =>
    error.message.startsWith('LOCKED') && !error.message.includes(profile.password))
  assert.deepEqual(vault.list(), [])
})

test('invalid, mismatched or expired entries fail closed', t => {
  const { vault, values } = fixture(t)
  vault.add('dev', profile)
  const key = [...values.keys()][0]
  values.set(key, '{broken')
  assert.throws(() => vault.load('dev'), /INVALID_PROFILE/)
  values.set(key, JSON.stringify({ ...profile, alias: 'demo' }))
  assert.throws(() => vault.load('dev'), /alias mismatch/)
  values.clear()
  assert.throws(() => vault.load('dev'), /NOT_CONFIGURED/)
  vault.remove('dev')
  assert.deepEqual(vault.list(), [])
})

test('unsafe marker permissions are rejected', { skip: process.platform === 'win32' }, t => {
  const { vault } = fixture(t)
  vault.add('dev', profile)
  chmodSync(vault.path('dev'), 0o644)
  assert.throws(() => vault.load('dev'), /UNSAFE_PATH/)
})

test('Unicode parameters are quoted in the first batch and GO stays with sqlcmd', () => {
  const sql = '\uFEFFSELECT @term\r\nGO\r\nSELECT 2'
  assert.equal(batch(sql, ["term=회원 O'Reilly=1"]),
    "DECLARE @term nvarchar(max) = N'회원 O''Reilly=1';\nSELECT @term\r\nGO\r\nSELECT 2\nGO\n")
})

test('empty SQL, sqlcmd commands and invalid parameters are rejected', () => {
  for (const sql of [' ', '\0', ':connect x', '\uFEFF:r C:\\a', 'SELECT 1\r\n  !! whoami', ' :setvar a b']) {
    assert.throws(() => batch(sql), /INVALID_SQL/)
  }
  for (const param of ['1=bad', 'missing', 'term=a\nGO', 'x=\0', 'a b=c']) {
    assert.throws(() => batch('SELECT 1', [param]), /INVALID_PARAM/)
  }
})

test('ODBC arguments preserve encryption and limit trust and full output to explicit requests', () => {
  const args = sqlcmdArgs(profile, {}, 'darwin')
  assert.deepEqual(args, ['-S', 'tcp:db.example.invalid,1433', '-N', '-d', '테스트 DB',
    '-U', 'reader', '-b', '-x', '-r1', '-w', '65535', '-W'])
  const win = sqlcmdArgs({ ...profile, trust_server_certificate: true }, { database: 'SampleApp', full: true }, 'win32')
  assert.deepEqual(win.slice(3, 8), ['-C', '-f', '65001', '-d', 'SampleApp'])
  assert.deepEqual(win.slice(-2), ['-y', '0'])
  assert.ok(!win.includes('-W') && !win.includes('-P') && !win.includes(profile.password))
  assert.throws(() => sqlcmdArgs(profile, { database: 'bad\nname' }), /INVALID_DATABASE/)
})

test('password is scoped to the SQL child and inherited startup options are removed', () => {
  const env = { Path: 'tools', sqlcmdIni: 'x', SQLCMDPASSWORD: 'old', OSQLPASSWORD: 'old' }
  assert.deepEqual(sqlcmdEnv(undefined, env), { Path: 'tools' })
  assert.deepEqual(sqlcmdEnv(profile.password, env), { Path: 'tools', SQLCMDPASSWORD: profile.password })
  assert.equal(env.SQLCMDPASSWORD, 'old')
})

test('CLI lists only its own profiles and preserves files in the previous directory', t => {
  const home = temp(t)
  const base = join(home, '.config', 'ai-skills')
  const previous = join(base, 'mssql')
  const current = join(base, 'mssql-onprem', 'keyring')
  mkdirSync(join(previous, 'keyring'), { recursive: true, mode: 0o700 })
  mkdirSync(current, { recursive: true, mode: 0o700 })
  const oldFiles = [join(previous, 'dev.json.gpg'), join(previous, 'keyring', 'profile-demo.store')]
  for (const file of oldFiles) writeFileSync(file, 'unchanged', { mode: 0o600 })
  writeFileSync(join(current, 'profile-dev.store'), 'secret-service\n', { mode: 0o600 })
  const result = spawnSync(process.execPath, ['scripts/mssql.mjs', 'list'], {
    cwd: skill, encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home },
  })
  assert.equal(result.status, 0, result.stderr)
  assert.equal(result.stdout.trim(), 'dev')
  for (const file of oldFiles) assert.equal(readFileSync(file, 'utf8'), 'unchanged')
})

test('CLI rejects ambiguous input and noninteractive credential operations before accessing the OS store', t => {
  const home = temp(t)
  const run = (...args) => spawnSync(process.execPath, ['scripts/mssql.mjs', ...args], {
    cwd: skill, encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home },
  })
  for (const verb of ['add', 'init', 'edit', 'remove', 'unlock']) {
    assert.match(run(verb, 'dev').stderr, /TERMINAL_REQUIRED/)
  }
  assert.equal(run('list').stdout, '')
  assert.match(run('query', 'dev', '-i', 'file.sql', 'SELECT 1').stderr, /query PROFILE/)
  assert.match(run('query', 'dev', '-d', 'db', '-d', 'other').stderr, /duplicate option/)
  assert.match(run('status').stderr, hostPlatform === 'wsl' ? /NOT_CONFIGURED|MISSING_DEPENDENCY: .*sqlcmd/ : /MISSING_DEPENDENCY/)
})

function wslFixture(t) {
  const directory = join(temp(t), 'keyring')
  const values = new Map()
  const dpapi = createDpapi((file, args, options) => {
    assert.match(file, /^\/mnt\/c\/Windows\/System32\/.+\/powershell\.exe$/)
    assert.equal(options.shell, false)
    assert.ok(args.includes('-NoProfile') && args.includes('-NonInteractive'))
    const script = args.at(-1)
    assert.match(script, /'CurrentUser'/)
    assert.ok(!script.includes(profile.password) && !script.includes(options.input))
    if (script.includes('::Protect(')) {
      const blob = Buffer.from('opaque-' + values.size).toString('base64')
      values.set(blob, options.input)
      return { status: 0, stdout: blob }
    }
    assert.match(script, /::Unprotect\(/)
    return values.has(options.input) ? { status: 0, stdout: values.get(options.input) } : { status: 2 }
  })
  const open = () => new Vault(undefined, directory, { platform: 'wsl', dpapi })
  return { directory, open, dpapi }
}

test('WSL preflight, add, reopen, edit and remove work without the native module', t => {
  const { open, directory } = wslFixture(t)
  const vault = open()
  assert.equal(vault.preflight('dev'), 'wsl-dpapi')
  assert.deepEqual(readdirSync(directory), [])
  vault.add('dev', profile)
  assert.deepEqual(readdirSync(directory), ['profile-dev.store'])
  assert.match(readFileSync(vault.path('dev'), 'utf8'), /^wsl-dpapi\n[A-Za-z0-9+/=]+\n$/)
  if (process.platform !== 'win32') {
    assert.equal(statSync(directory).mode & 0o777, 0o700)
    assert.equal(statSync(vault.path('dev')).mode & 0o777, 0o600)
  }
  assert.throws(() => vault.preflight('dev'), /ALREADY_EXISTS/)
  assert.throws(() => saveDpapi(vault.path('dev'), 'collision'), /ALREADY_EXISTS/)
  assert.deepEqual(open().load('dev'), { ...profile, alias: 'dev' })
  vault.edit('dev', { ...profile, password: '수정한 암호!' })
  assert.equal(open().load('dev').password, '수정한 암호!')
  vault.remove('dev')
  assert.deepEqual(readdirSync(directory), [])
})

test('WSL errors never expose input or fall back, and failed updates preserve the previous file', t => {
  const { open, directory, dpapi } = wslFixture(t)
  const vault = open()
  const failure = createDpapi(() => ({ status: 1, stderr: profile.password, stdout: profile.password }))
  const broken = new Vault(undefined, directory, { platform: 'wsl', dpapi: failure })
  assert.throws(() => broken.preflight('dev'), /DPAPI_UNAVAILABLE/)
  assert.throws(() => broken.add('dev', profile), error =>
    error.message.startsWith('DPAPI_UNAVAILABLE') && !error.message.includes(profile.password))
  const mismatch = new Vault(undefined, directory, { platform: 'wsl', dpapi: { ...dpapi, unprotect: () => 'bad' } })
  assert.throws(() => mismatch.preflight('dev'), /DPAPI_UNAVAILABLE/)
  assert.deepEqual(readdirSync(directory), [])
  vault.add('dev', profile)
  assert.throws(() => broken.edit('dev', { ...profile, password: 'new' }), /DPAPI_UNAVAILABLE/)
  assert.equal(vault.load('dev').password, profile.password)
  const linux = new Vault(undefined, directory, { platform: 'linux' })
  assert.throws(() => linux.load('dev'), /INVALID_PROFILE/)
  for (const blob of ['!!!!', 'dGFtcGVy', dpapi.protect(JSON.stringify({ ...profile, alias: 'other' }))]) {
    saveDpapi(vault.path('dev'), blob, true)
    assert.throws(() => vault.load('dev'), /DPAPI_ERROR|alias mismatch/)
  }
})

test('WSL honors existing Secret Service and kernel keyring markers without touching DPAPI', t => {
  const directory = join(temp(t), 'keyring')
  const selected = []
  const values = new Map()
  class Entry {
    constructor(service, alias, options) {
      this.alias = alias
      selected.push(options.linux.store)
    }
    getPassword() { return values.get(this.alias) ?? null }
    setPassword(value) { values.set(this.alias, value) }
    deletePassword() { values.delete(this.alias) }
  }
  const vault = new Vault(Entry, directory, { platform: 'wsl', dpapi: {} })
  const legacy = new Vault(Entry, directory, { platform: 'linux' })
  legacy.add('old', profile)
  vault.add('temporary', profile, true)
  assert.equal(vault.load('old').alias, 'old')
  vault.edit('old', profile)
  assert.equal(vault.load('temporary').alias, 'temporary')
  vault.remove('temporary')
  assert.deepEqual(selected, ['secret-service', 'keyutils', 'secret-service', 'secret-service', 'keyutils', 'keyutils'])
  assert.equal(readFileSync(vault.path('old'), 'utf8'), 'secret-service\n')
})

test('WSL integration with real Windows DPAPI across processes', {
  skip: hostPlatform !== 'wsl' || process.env.MSSQL_TEST_WSL_DPAPI !== '1',
}, t => {
  const home = temp(t)
  const directory = join(home, '.config', 'ai-skills', 'mssql-onprem', 'keyring')
  const vault = new Vault(undefined, directory)
  const run = (...args) => spawnSync(process.execPath, ['scripts/mssql.mjs', ...args], {
    cwd: skill, encoding: 'utf8', env: { ...process.env, HOME: home },
  })
  assert.equal(vault.preflight('dev'), 'wsl-dpapi')
  vault.add('dev', { ...profile, password: "한글 ' $(); 🙂" })
  assert.equal(vault.load('dev').password, "한글 ' $(); 🙂")
  const status = run('status', 'dev')
  assert.equal(status.status, 0, status.stderr)
  assert.equal(status.stdout.trim(), 'READY dev')
  vault.remove('dev')
  assert.equal(run('list').stdout, '')
})
