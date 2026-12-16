import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { parseArgs } from 'node:util'
import { batch, execute, findSqlcmd } from './connection.mjs'
import { checkName, Vault } from './credentials.mjs'
import { ClientError, hostPlatform, keyring } from './runtime.mjs'

const help = [
  'node scripts/mssql.mjs <command>',
  '  list | status [PROFILE]',
  '  init [PROFILE] [--session] | add PROFILE [--session]    (--session is Linux/WSL only)',
  '  edit PROFILE | remove PROFILE | unlock PROFILE',
  '  test PROFILE [-d DB]',
  '  query PROFILE [-d DB] [SQL | -i FILE] [--param NAME=VALUE ...] [--full]',
  'Without SQL or a file, query reads UTF-8 stdin. Run npm run setup once before registration.',
  'WSL uses Windows DPAPI by default. For legacy Linux stores or --session on WSL, run npm run setup -- --keyring.',
].join('\n')

function parse(command, args) {
  const options = {}
  if (command === 'init' || command === 'add') options.session = { type: 'boolean' }
  if (command === 'test' || command === 'query') options.database = { type: 'string', short: 'd' }
  if (command === 'query') {
    options.file = { type: 'string', short: 'i' }
    options.param = { type: 'string', multiple: true }
    options.full = { type: 'boolean' }
  }
  let result
  try {
    result = parseArgs({ args, options, allowPositionals: true, tokens: true })
  } catch {
    throw new ClientError(help)
  }
  const { values, positionals: [name, sql, ...extra], tokens } = result
  const seen = new Set()
  for (const token of tokens) {
    if (token.kind !== 'option' || token.name === 'param') continue
    if (seen.has(token.name)) throw new ClientError('INVALID_OPTION: duplicate option.')
    seen.add(token.name)
  }
  if (extra.length || (sql !== undefined && (command !== 'query' || values.file !== undefined)) ||
      (command === 'list' && name !== undefined) ||
      (name === undefined && !['init', 'status', 'list'].includes(command))) throw new ClientError(help)
  if (name !== undefined) checkName(name)
  return { ...values, name, sql }
}

async function interactive(command, options, vault) {
  const { stdin, stdout } = process
  let hidden = false
  // Suppress readline's redraws and history during password entry, including on Windows.
  const output = new Writable({
    write(chunk, encoding, done) {
      if (!hidden) stdout.write(chunk)
      done()
    },
  })
  const rl = createInterface({ input: stdin, output, terminal: true, historySize: 0 })
  const cancel = new AbortController()
  rl.once('SIGINT', () => rl.close())
  rl.once('close', () => cancel.abort())
  const ask = label => rl.question(label, { signal: cancel.signal })
  const prompt = async (label, old = '') => {
    const suffix = old === '' ? '' : ' [' + old + ']'
    return (await ask(label + suffix + ': ')).trim() || String(old)
  }
  try {
    const name = options.name ?? await prompt('Profile name')
    checkName(name)
    if (command === 'remove') {
      if (await ask('Type ' + name + ' to delete this profile: ') !== name) throw new ClientError('CANCELLED')
      vault.remove(name)
      console.log('REMOVED', name)
      return
    }
    if (command === 'unlock') {
      // OS prompts and session unlocks belong to the credential provider.
      vault.load(name)
      console.log('READY', name)
      return
    }
    const editing = command === 'edit'
    const old = editing ? vault.load(name) : {}
    if (!editing) {
      const store = vault.preflight(name, options.session)
      console.log('Store:', store + (options.session ? ' (temporary, may expire at logout or restart)' : ''))
    }
    const host = await prompt('Host', old.host)
    const port = await prompt('Port', old.port ?? 1433)
    if (!/^[0-9]{1,5}$/.test(port)) throw new ClientError('INVALID_PROFILE: expected a numeric port.')
    const database = await prompt('Default database', old.database)
    const username = await prompt('SQL username', old.username)
    const trust = await ask('Skip TLS certificate verification for this server? [y/N]: ')
    stdout.write('SQL password: ')
    hidden = true
    const password = await ask('')
    hidden = false
    stdout.write('\n')
    const profile = { host, port: Number(port), database, username, password, trust_server_certificate: /^(y|yes)$/i.test(trust) }
    if (editing) vault.edit(name, profile)
    else vault.add(name, profile, options.session)
    console.log('SAVED', name)
  } finally {
    rl.close()
  }
}

function readSql({ file, sql }) {
  if (sql !== undefined) return sql
  if (file === undefined && process.stdin.isTTY) throw new ClientError('INVALID_SQL: supply SQL, --file or stdin.')
  const bytes = readFileSync(file ?? 0)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new ClientError('INVALID_ENCODING: provide a UTF-8 SQL file or stream.')
  }
}

async function main([command, ...args]) {
  if (['--help', '-h', 'help'].includes(command)) {
    console.log(help)
    return 0
  }
  const personal = ['init', 'add', 'edit', 'remove', 'unlock'].includes(command)
  if (!personal && !['list', 'status', 'test', 'query'].includes(command)) throw new ClientError(help)
  const options = parse(command, args)
  if (personal && (!process.stdin.isTTY || !process.stdout.isTTY)) {
    throw new ClientError('TERMINAL_REQUIRED: run this command in your own terminal.')
  }
  if (command === 'list') {
    for (const name of new Vault().list()) console.log(name)
    return 0
  }
  const vault = new Vault(hostPlatform === 'wsl' ? undefined : keyring())
  if (personal) {
    await interactive(command, options, vault)
    return 0
  }
  const executable = findSqlcmd()
  if (command === 'status' && !options.name) {
    const names = vault.list()
    if (!names.length) throw new ClientError('NOT_CONFIGURED: run init in your terminal. See README.md.')
    console.log('CONFIGURED:', names.join(', '))
    return 0
  }
  if (command === 'status') {
    vault.load(options.name)
    console.log('READY', options.name)
    return 0
  }
  const sql = command === 'test' ? 'SET NOCOUNT ON; SELECT 1 AS connected;' : readSql(options)
  const input = batch(sql, options.param)
  return execute(executable, vault.load(options.name), input, options)
}

try {
  process.exitCode = await main(process.argv.slice(2))
} catch (error) {
  if (error instanceof ClientError) console.error(error.message)
  else if (error.name === 'AbortError') console.error('CANCELLED')
  else console.error('LOCAL_ERROR: check the terminal, file paths and permissions.')
  process.exitCode = 1
}
