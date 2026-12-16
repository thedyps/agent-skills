import { spawn, spawnSync } from 'node:child_process'
import { accessSync, constants } from 'node:fs'
import { delimiter, isAbsolute, join } from 'node:path'
import { ClientError } from './runtime.mjs'

export function batch(sql, params = []) {
  sql = sql.replace(/^\uFEFF/, '')
  if (!sql.trim() || sql.includes('\0') || /^\s*(?::|!!)/m.test(sql)) {
    throw new ClientError('INVALID_SQL: provide UTF-8 T-SQL with GO and no sqlcmd commands.')
  }
  const declarations = params.map(param => {
    const index = param.indexOf('=')
    const name = param.slice(0, index)
    const value = param.slice(index + 1)
    if (index < 1 || !/^[A-Za-z_][A-Za-z0-9_]{0,126}$/.test(name) || /[\r\n\0]/.test(value)) {
      throw new ClientError('INVALID_PARAM: use --param name=value with single-line text.')
    }
    return "DECLARE @" + name + " nvarchar(max) = N'" + value.replaceAll("'", "''") + "';"
  })
  return [...declarations, sql, 'GO', ''].join('\n')
}

export function sqlcmdEnv(password, env = process.env) {
  const clean = Object.fromEntries(Object.entries(env).filter(([key]) => !/^(sqlcmd|osql)/i.test(key)))
  if (password !== undefined) clean.SQLCMDPASSWORD = password
  return clean
}

export function findSqlcmd() {
  // Resolve a native executable from an absolute PATH entry. Do not search the project directory.
  const name = process.platform === 'win32' ? 'sqlcmd.exe' : 'sqlcmd'
  for (const dir of (process.env.PATH ?? '').split(delimiter)) {
    if (!isAbsolute(dir)) continue
    const path = join(dir, name)
    try {
      accessSync(path, constants.X_OK)
    } catch {
      continue
    }
    const help = spawnSync(path, ['-?'], {
      shell: false, windowsHide: true, env: sqlcmdEnv(), encoding: 'utf8', timeout: 8000,
    })
    const banner = (help.stdout || '') + (help.stderr || '')
    if (help.status !== 0 || !/\b(?:1[5-9]|[2-9]\d)\.\d+\.\d+/.test(banner) || !banner.includes('-x')) {
      throw new ClientError('MISSING_DEPENDENCY: put Microsoft ODBC sqlcmd first on PATH. Check sqlcmd -?.')
    }
    return path
  }
  throw new ClientError('MISSING_DEPENDENCY: install Microsoft ODBC sqlcmd and add it to PATH.')
}

export function sqlcmdArgs(profile, { database = profile.database, full = false }, platform = process.platform) {
  if (!database.trim() || /[\r\n\0]/.test(database)) {
    throw new ClientError('INVALID_DATABASE: specify one database name.')
  }
  const args = ['-S', 'tcp:' + profile.host + ',' + profile.port, '-N']
  if (profile.trust_server_certificate) args.push('-C')
  if (platform === 'win32') args.push('-f', '65001')
  args.push('-d', database, '-U', profile.username, '-b', '-x', '-r1', '-w', '65535')
  return args.concat(full ? ['-y', '0'] : ['-W'])
}

export function execute(executable, profile, input, options) {
  const args = sqlcmdArgs(profile, options)
  const env = sqlcmdEnv(profile.password)
  // A single UTF-8 stream preserves session state and lets sqlcmd parse GO.
  const child = spawn(executable, args, {
    shell: false, windowsHide: true, env, stdio: ['pipe', 'inherit', 'inherit'],
  })
  return new Promise((resolve, reject) => {
    let inputFailed = false
    child.stdin.on('error', () => { inputFailed = true })
    child.on('error', () => reject(new ClientError('LOCAL_ERROR: unable to start sqlcmd.')))
    child.on('close', code => resolve(code === 0 && inputFailed ? 1 : (code ?? 1)))
    child.stdin.end(input, 'utf8')
  })
}
