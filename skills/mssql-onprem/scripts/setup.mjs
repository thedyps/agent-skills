import { spawnSync } from 'node:child_process'
import { copyFileSync } from 'node:fs'
import { join } from 'node:path'
import { checkDpapi } from './dpapi.mjs'
import { ClientError, hostPlatform, keyring, prepareDirectory, profiles, root, runtime } from './runtime.mjs'

function setup() {
  if (!process.env.npm_execpath) throw new ClientError('Run npm run setup in the mssql-onprem directory.')
  if (hostPlatform === 'wsl' && !process.argv.includes('--keyring')) {
    checkDpapi(profiles)
    console.log('READY wsl-dpapi (Windows CurrentUser). Run node scripts/mssql.mjs init dev.')
    return
  }
  prepareDirectory(root)
  prepareDirectory(runtime)
  for (const file of ['package.json', 'package-lock.json']) {
    copyFileSync(new URL('../' + file, import.meta.url), join(runtime, file))
  }
  // npm_execpath is npm-cli.js on Windows too. Never invoke a .cmd file via a shell.
  const result = spawnSync(process.execPath, [
    process.env.npm_execpath, 'ci', '--prefix', runtime, '--include=optional',
    '--ignore-scripts', '--no-audit', '--no-fund',
  ], { cwd: runtime, stdio: 'inherit', shell: false })
  if (result.status !== 0) throw new ClientError('SETUP_FAILED: check npm registry access and permissions.')
  keyring()
  console.log('INSTALLED @napi-rs/keyring (' + process.platform + '/' + process.arch + '). Run node scripts/mssql.mjs status.')
}

try {
  setup()
} catch (error) {
  console.error(error instanceof ClientError ? error.message : 'SETUP_FAILED: check local file permissions.')
  process.exitCode = 1
}
