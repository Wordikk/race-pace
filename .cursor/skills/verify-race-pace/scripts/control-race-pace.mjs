#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createConnection } from 'node:net'
import {
  existsSync, mkdirSync, readFileSync, writeFileSync, rmSync, openSync, closeSync, copyFileSync,
  renameSync, readdirSync, realpathSync
} from 'node:fs'
import { createServer } from 'node:net'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url))
const SKILL_DIR = resolve(SCRIPT_DIR, '..')
const REPO = resolve(SKILL_DIR, '../../..')
const LIVE_FRONT = 'https://race.mateuszkropidlowski.dev'
const LIVE_API = 'https://race-pace-x8ms.onrender.com'
const ITALY_SAMPLE = 46
const ITALY_LAPS = 53
const ITALY_DELTA = -2.5
const AUS_SAMPLE = 48
const AUS_LAPS = 57
const DEFAULT_UI_WATCH_MS = 5000
const SETTLE_TIMEOUT_MS = 20000

const args = process.argv.slice(2)
const cmd = args[0]
const flag = (name, fallback) => {
  const i = args.indexOf(name)
  if (i < 0) return fallback
  const next = args[i + 1]
  if (!next || next.startsWith('--')) return true
  return next
}
const has = (name) => args.includes(name)
const uiWatchMs = () => {
  const fromFlag = flag('--ui-watch-ms', null)
  if (fromFlag != null && fromFlag !== true) {
    const value = Number(fromFlag)
    if (!Number.isFinite(value) || value < 0) fail(`Invalid --ui-watch-ms ${fromFlag}`)
    return value
  }
  if (process.env.RACEPACE_UI_WATCH_MS) {
    const value = Number(process.env.RACEPACE_UI_WATCH_MS)
    if (!Number.isFinite(value) || value < 0) fail(`Invalid RACEPACE_UI_WATCH_MS ${process.env.RACEPACE_UI_WATCH_MS}`)
    return value
  }
  return DEFAULT_UI_WATCH_MS
}

const VERIFY_ROOT = process.env.RACEPACE_VERIFY_ROOT || '/tmp/race-pace-verify'
const currentFile = join(VERIFY_ROOT, 'current')
const liveBrowsersFile = join(VERIFY_ROOT, 'live-browsers.json')
const liveBrowsersLock = join(VERIFY_ROOT, 'live-browsers.lock')
const checkoutClaimsDir = join(VERIFY_ROOT, 'checkout-claims')
const runId = () => process.env.RACEPACE_RUN_ID || readCurrent() || ''
const runRoot = (id = runId()) => {
  if (!id) fail('Set RACEPACE_RUN_ID or run launch first.')
  return join(VERIFY_ROOT, id)
}
const readCurrent = () => (existsSync(currentFile) ? readFileSync(currentFile, 'utf8').trim() : '')
const statePath = (id) => join(runRoot(id), 'scratch', 'state.json')
const writeAtomic = (path, contents) => {
  mkdirSync(dirname(path), { recursive: true })
  const tmp = `${path}.${process.pid}.${Date.now()}.tmp`
  writeFileSync(tmp, contents)
  renameSync(tmp, path)
}
const readStateIfPresent = (id) => {
  const path = join(VERIFY_ROOT, id, 'scratch', 'state.json')
  if (!existsSync(path)) return null
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return null
  }
}
const loadState = (id = runId()) => {
  const path = statePath(id)
  if (!existsSync(path)) fail(`No launch state at ${path}. Run control-race-pace launch.`)
  return JSON.parse(readFileSync(path, 'utf8'))
}
const saveState = (state) => {
  mkdirSync(dirname(statePath(state.runId)), { recursive: true })
  writeAtomic(statePath(state.runId), `${JSON.stringify(state, null, 2)}\n`)
}
const checkoutPath = (value) => {
  try {
    return realpathSync(value)
  } catch {
    return resolve(value || '')
  }
}
const recordedPids = (state) =>
  [state?.launchPid, state?.depsPid, state?.apiPid, state?.webPid, state?.browserPid].filter(Boolean)
const runHoldsProcesses = (state) => recordedPids(state).some((pid) => alive(pid))
const listRunIds = () => {
  if (!existsSync(VERIFY_ROOT)) return []
  return readdirSync(VERIFY_ROOT, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== 'checkout-claims')
    .map((entry) => entry.name)
    .filter((id) => existsSync(join(VERIFY_ROOT, id, 'scratch', 'state.json')))
}
const listActiveRunIds = () => listRunIds().filter((id) => runHoldsProcesses(readStateIfPresent(id)))
const resolveCleanupRunId = () => {
  if (process.env.RACEPACE_RUN_ID) return process.env.RACEPACE_RUN_ID
  const active = listActiveRunIds()
  if (active.length === 1) return active[0]
  if (active.length === 0) return ''
  fail(
    `RACEPACE_RUN_ID is unset and ${active.length} runs are active: ${active.join(', ')}. Set RACEPACE_RUN_ID to the run you want to clean.`
  )
}
const checkoutClaimKey = (repo = REPO) => createHash('sha256').update(checkoutPath(repo)).digest('hex').slice(0, 16)
const checkoutClaimFile = (repo = REPO) => join(checkoutClaimsDir, `${checkoutClaimKey(repo)}.json`)
const checkoutClaimLock = (repo = REPO) => join(checkoutClaimsDir, `${checkoutClaimKey(repo)}.lock`)
const claimHeld = (claim) => {
  if (!claim?.runId) return false
  const state = readStateIfPresent(claim.runId)
  if (state && runHoldsProcesses(state)) return true
  if (claim.pid && alive(claim.pid)) return true
  return false
}
const SCRIPT_PATH = fileURLToPath(import.meta.url)
let claimedCheckoutId = null
const applyCheckoutUpdate = (op) => {
  mkdirSync(checkoutClaimsDir, { recursive: true })
  const repo = checkoutPath(op.repo || REPO)
  const claimFile = checkoutClaimFile(repo)
  if (op.action === 'claim') {
    if (existsSync(claimFile)) {
      let claim = null
      try { claim = JSON.parse(readFileSync(claimFile, 'utf8')) } catch {}
      if (claim && claim.runId !== op.runId && claimHeld(claim)) {
        console.error(
          `FAIL Checkout ${repo} is held by run ${claim.runId}. Parallel stacks need a separate git worktree. Cleanup run ${claim.runId} first, or launch from another worktree.`
        )
        process.exit(1)
      }
    }
    for (const other of listRunIds()) {
      if (other === op.runId) continue
      const state = readStateIfPresent(other)
      if (!state || checkoutPath(state.repo || '') !== repo) continue
      if (!runHoldsProcesses(state)) continue
      console.error(
        `FAIL Checkout ${repo} is held by run ${other}. Parallel stacks need a separate git worktree. Cleanup run ${other} first, or launch from another worktree.`
      )
      process.exit(1)
    }
    writeAtomic(claimFile, `${JSON.stringify({ runId: op.runId, pid: op.pid, repo }, null, 2)}\n`)
    process.stdout.write(`${JSON.stringify({ ok: true, runId: op.runId })}\n`)
    return
  }
  if (op.action === 'release') {
    if (existsSync(claimFile)) {
      let claim = null
      try { claim = JSON.parse(readFileSync(claimFile, 'utf8')) } catch {}
      if (!claim?.runId || claim.runId === op.runId) rmSync(claimFile, { force: true })
    }
    process.stdout.write(`${JSON.stringify({ ok: true })}\n`)
    return
  }
  console.error(`FAIL unknown checkout action ${op.action}`)
  process.exit(1)
}
const claimCheckout = (id) => {
  mkdirSync(checkoutClaimsDir, { recursive: true })
  const lockFile = checkoutClaimLock()
  if (!existsSync(lockFile)) writeFileSync(lockFile, '')
  const result = spawnSync(
    'flock',
    ['-x', lockFile, process.execPath, SCRIPT_PATH, '--checkout-update', JSON.stringify({
      action: 'claim',
      runId: id,
      pid: process.pid,
      repo: checkoutPath(REPO)
    })],
    { encoding: 'utf8', env: process.env }
  )
  if (result.status !== 0) {
    fail(
      (result.stderr || result.stdout || 'Checkout claim failed').trim().replace(/^FAIL\s+/, '') || 'Checkout claim failed'
    )
  }
  claimedCheckoutId = id
}
const releaseCheckout = (id) => {
  mkdirSync(checkoutClaimsDir, { recursive: true })
  const lockFile = checkoutClaimLock()
  if (!existsSync(lockFile)) writeFileSync(lockFile, '')
  spawnSync(
    'flock',
    ['-x', lockFile, process.execPath, SCRIPT_PATH, '--checkout-update', JSON.stringify({
      action: 'release',
      runId: id,
      repo: checkoutPath(REPO)
    })],
    { encoding: 'utf8', env: process.env }
  )
  if (claimedCheckoutId === id) claimedCheckoutId = null
}
const stopPartialLaunch = (id) => {
  const state = readStateIfPresent(id)
  if (!state) return
  for (const pid of recordedPids(state)) killGroup(pid)
}
const updateLiveBrowsers = (op) => {
  mkdirSync(VERIFY_ROOT, { recursive: true })
  const result = spawnSync(
    'flock',
    ['-x', liveBrowsersLock, process.execPath, SCRIPT_PATH, '--registry-update', JSON.stringify(op)],
    { encoding: 'utf8' }
  )
  if (result.status !== 0) {
    fail('Live browser registry update failed', `${result.stderr || ''}${result.stdout || ''}`.trim())
  }
  try {
    return JSON.parse(result.stdout || '[]')
  } catch {
    return []
  }
}
const applyRegistryUpdate = (op) => {
  const entries = (() => {
    if (!existsSync(liveBrowsersFile)) return []
    try {
      const parsed = JSON.parse(readFileSync(liveBrowsersFile, 'utf8'))
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  })()
  let next = entries
  if (op.action === 'remember') {
    next = entries.filter((entry) => entry.pid !== op.pid)
    next.push({ pid: op.pid, evidence: op.evidence, runId: op.runId || null })
  } else if (op.action === 'forget') {
    next = entries.filter((entry) => entry.pid !== op.pid)
  } else if (op.action === 'drop') {
    const drop = new Set((op.pids || []).map(Number))
    next = entries.filter((entry) => !drop.has(Number(entry.pid)))
  } else if (op.action === 'clear') {
    next = []
  } else if (op.action !== 'read') {
    console.error(`FAIL unknown registry action ${op.action}`)
    process.exit(1)
  }
  if (op.action !== 'read') writeAtomic(liveBrowsersFile, `${JSON.stringify(next, null, 2)}\n`)
  process.stdout.write(`${JSON.stringify(op.action === 'read' ? entries : next)}\n`)
}

const fail = (message, extra) => {
  console.error(`FAIL ${message}`)
  if (extra) console.error(extra)
  const error = new Error(message)
  error.alreadyReported = true
  throw error
}
const pass = (message) => console.log(`PASS ${message}`)
const checkPass = (message) => console.log(`CHECK PASS ${message}`)
const checkFail = (message, extra) => {
  console.error(`CHECK FAIL ${message}`)
  if (extra) console.error(extra)
  const error = new Error(message)
  error.alreadyReported = true
  throw error
}

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex')
const gitSha = () => {
  try {
    return readFileSync(join(REPO, '.git/HEAD'), 'utf8').trim()
  } catch {
    return 'unknown'
  }
}
const resolveSha = async () => {
  const { execFileSync } = await import('node:child_process')
  try {
    return execFileSync('git', ['-C', REPO, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  } catch {
    return gitSha()
  }
}

const which = (bin) => {
  const paths = (process.env.PATH || '').split(':')
  for (const dir of paths) {
    const candidate = join(dir, bin)
    if (existsSync(candidate)) return candidate
  }
  const home = join(process.env.HOME || '', '.dotnet', bin)
  if (existsSync(home)) return home
  return null
}

const fetchBuf = async (url, timeout = 30000) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeout), redirect: 'follow' })
  const buf = Buffer.from(await response.arrayBuffer())
  return { response, buf, text: buf.toString('utf8') }
}
const fetchJson = async (url, timeout = 30000) => {
  const { response, text } = await fetchBuf(url, timeout)
  if (!response.ok) throw new Error(`${url} HTTP ${response.status}`)
  return JSON.parse(text)
}

const portFree = (port) => new Promise((resolveFree) => {
  const server = createServer()
  server.once('error', () => resolveFree(false))
  server.listen(port, '127.0.0.1', () => server.close(() => resolveFree(true)))
})
const pickPort = async (start) => {
  for (let port = start; port < start + 50; port++) {
    if (await portFree(port)) return port
  }
  fail(`No free port near ${start}`)
}

const waitFor = async (label, fn, timeoutMs = 180000) => {
  const start = Date.now()
  let last = ''
  while (Date.now() - start < timeoutMs) {
    try {
      const value = await fn()
      if (value) return value
    } catch (error) {
      if (error?.alreadyReported) throw error
      last = String(error.message || error)
    }
    await delay(400)
  }
  fail(`${label} not ready`, last)
}

const listDescendants = (pid) => {
  const found = []
  const walk = (parent) => {
    let entries = []
    try { entries = readdirSync('/proc') } catch { return }
    for (const name of entries) {
      if (!/^\d+$/.test(name)) continue
      const child = Number(name)
      try {
        const status = readFileSync(`/proc/${name}/status`, 'utf8')
        const ppid = Number(/^PPid:\s*(\d+)/m.exec(status)?.[1] || 0)
        if (ppid === parent) {
          found.push(child)
          walk(child)
        }
      } catch {}
    }
  }
  walk(pid)
  return found
}
const signalTree = (pid, signal) => {
  if (!pid) return
  const tree = [...listDescendants(pid)].reverse()
  try { process.kill(-pid, signal) } catch {}
  for (const target of [...tree, pid]) {
    try { process.kill(target, signal) } catch {}
  }
}
const killGroup = (pid) => signalTree(pid, 'SIGTERM')
const killGroupHard = (pid) => signalTree(pid, 'SIGKILL')
const alive = (pid) => {
  try { process.kill(pid, 0); return true } catch { return false }
}
const stopPid = async (pid) => {
  if (!pid) return
  const tree = [pid, ...listDescendants(pid)]
  if (!tree.some((target) => alive(target))) return
  killGroup(pid)
  await delay(400)
  if (tree.some((target) => alive(target))) killGroupHard(pid)
}

const schemaProps = (openapi, name) =>
  Object.keys(openapi?.components?.schemas?.[name]?.properties || {}).sort()

const frontSignals = (html, js, demo) => {
  const assets = [...html.matchAll(/\/assets\/index-[A-Za-z0-9_-]+\.(?:js|css)/g)].map((m) => m[0])
  const demoText = typeof demo === 'string' ? demo : JSON.stringify(demo)
  return {
    assets,
    demoHasFinishStatus: demoText.includes('finishStatus'),
    demoHasNeutralized: demoText.includes('neutralized'),
    bundleHasFinishStatus: js.includes('finishStatus'),
    bundleHasNeutralized: js.includes('neutralized'),
    bundleHasToUpperCase: js.includes('toUpperCase')
  }
}

const apiSignals = ({ openapi, italy, classification, australia }) => {
  const compared = schemaProps(openapi, 'ComparedLap')
  const driver = schemaProps(openapi, 'Driver')
  const classified = schemaProps(openapi, 'ClassifiedDriver')
  const compareDesc = openapi?.paths?.['/api/races/{id}/compare']?.get?.description || ''
  const lap0 = italy?.driverA?.laps?.[0]
  const mag = classification?.order?.find((row) => row.code === 'MAG')
  const lap30 = australia?.driverA?.laps?.find((lap) => lap.lap === 30)
  const lap31 = australia?.driverA?.laps?.find((lap) => lap.lap === 31)
  return {
    compared,
    driver,
    classified,
    hasFinishStatus: driver.includes('finishStatus') && classified.includes('finishStatus')
      && italy?.driverA?.finishStatus != null && mag?.finishStatus != null,
    hasNeutralized: compared.includes('neutralized') && lap0 && Object.hasOwn(lap0, 'neutralized'),
    catalogV2: Boolean(
      compared.includes('neutralized')
      && /safety-car|virtual-safety-car/i.test(compareDesc)
      && lap30?.neutralized === 'vsc'
      && lap31?.neutralized === 'vsc'
      && australia?.sampleSize === AUS_SAMPLE
    ),
    compareDesc,
    italySample: italy?.sampleSize,
    italyDelta: italy?.deltaMs,
    magStatus: mag?.finishStatus ?? null,
    ausSample: australia?.sampleSize,
    lap30,
    lap31
  }
}

const loadApiSide = async ({ apiUrl, fixtureDir }) => {
  if (fixtureDir) {
    const dir = resolve(fixtureDir)
    return {
      source: dir,
      openapi: JSON.parse(readFileSync(join(dir, 'openapi.json'), 'utf8')),
      italy: JSON.parse(readFileSync(join(dir, 'italy-compare.json'), 'utf8')),
      classification: JSON.parse(readFileSync(join(dir, 'italy-classification.json'), 'utf8')),
      australia: JSON.parse(readFileSync(join(dir, 'australia-compare.json'), 'utf8')),
      health: 'fixture'
    }
  }
  const health = await fetchBuf(`${apiUrl}/health`, 90000)
  const openapi = await fetchJson(`${apiUrl}/openapi/v1.json`, 90000)
  const italy = await fetchJson(`${apiUrl}/api/races/italy-2024/compare?driverA=16&driverB=81&filtered=true`, 90000)
  const classification = await fetchJson(`${apiUrl}/api/races/italy-2024/classification`, 90000)
  const australia = await fetchJson(`${apiUrl}/api/races/australia-2025/compare?driverA=16&driverB=81&filtered=true`, 90000)
  return { source: apiUrl, openapi, italy, classification, australia, health: health.text.trim() }
}

const loadFrontSide = async ({ frontUrl, localDemoPath }) => {
  const htmlRes = await fetchBuf(`${frontUrl.replace(/\/$/, '')}/`, 60000)
  const html = htmlRes.text
  const assets = [...html.matchAll(/\/assets\/index-[A-Za-z0-9_-]+\.js/g)].map((m) => m[0])
  let js = ''
  if (assets[0]) {
    const jsRes = await fetchBuf(`${frontUrl.replace(/\/$/, '')}${assets[0]}`, 60000)
    js = jsRes.text
  }
  const demoRes = await fetchBuf(`${frontUrl.replace(/\/$/, '')}/demo.json`, 60000)
  const localDemo = existsSync(localDemoPath) ? readFileSync(localDemoPath) : null
  return {
    html,
    js,
    demoBuf: demoRes.buf,
    demoHash: sha256(demoRes.buf),
    localHash: localDemo ? sha256(localDemo) : null,
    signals: frontSignals(html, js, demoRes.text)
  }
}

const reportMismatch = async (opts) => {
  const localDemoPath = join(REPO, 'src/Web/public/demo.json')
  const localOpenapiNeed = {
    ComparedLap: ['included', 'lap', 'neutralized', 'timeMs'],
    Driver: ['code', 'color', 'finishStatus', 'name', 'number', 'team'],
    ClassifiedDriver: ['code', 'color', 'finishStatus', 'gapMs', 'laps', 'name', 'number', 'position', 'team', 'timeMs']
  }
  const front = await loadFrontSide({ frontUrl: opts.frontUrl, localDemoPath })
  const api = await loadApiSide({ apiUrl: opts.apiUrl, fixtureDir: opts.fixtureDir })
  const apiSig = apiSignals(api)
  const frontNew = front.signals.demoHasFinishStatus && front.signals.bundleHasFinishStatus
  const apiNew = apiSig.hasFinishStatus && apiSig.hasNeutralized
  const lines = []
  const fails = []

  const sha = await resolveSha()
  lines.push(`commit ${sha}`)
  lines.push(`front ${opts.frontUrl}`)
  lines.push(`api ${api.source}`)
  lines.push(`demo.json sha256 ${front.demoHash}`)
  lines.push(`local demo.json sha256 ${front.localHash}`)
  lines.push(`bundle assets ${front.signals.assets.join(' ') || '(none)'}`)
  lines.push(`front finishStatus/neutralized ${front.signals.demoHasFinishStatus}/${front.signals.demoHasNeutralized} bundle ${front.signals.bundleHasFinishStatus}/${front.signals.bundleHasNeutralized}`)
  lines.push(`OpenAPI ComparedLap ${apiSig.compared.join(',')}`)
  lines.push(`OpenAPI Driver ${apiSig.driver.join(',')}`)
  lines.push(`OpenAPI ClassifiedDriver ${apiSig.classified.join(',')}`)
  lines.push(`compare description ${apiSig.compareDesc}`)
  lines.push(`italy sampleSize ${apiSig.italySample} deltaMs ${apiSig.italyDelta}`)
  lines.push(`MAG finishStatus ${apiSig.magStatus}`)
  lines.push(`australia sampleSize ${apiSig.ausSample} lap30 ${JSON.stringify(apiSig.lap30)} lap31 ${JSON.stringify(apiSig.lap31)}`)

  if (front.localHash && front.demoHash !== front.localHash && opts.compareLocalDemo) {
    fails.push(`Pages demo.json ${front.demoHash} != local ${front.localHash}`)
  }
  if (opts.requireControls) {
    if (apiSig.italySample !== ITALY_SAMPLE || apiSig.italyDelta !== ITALY_DELTA) {
      fails.push(`Italy control changed: sampleSize ${apiSig.italySample} deltaMs ${apiSig.italyDelta} (want ${ITALY_SAMPLE} of ${ITALY_LAPS} and ${ITALY_DELTA})`)
    }
    if (api.classification?.order && apiSig.hasFinishStatus && apiSig.magStatus !== 'dsq') {
      fails.push(`MAG finishStatus ${apiSig.magStatus} (want dsq)`)
    }
    if (apiNew && apiSig.ausSample !== AUS_SAMPLE) {
      fails.push(`Australia Clean sample ${apiSig.ausSample} (want ${AUS_SAMPLE} of ${AUS_LAPS})`)
    }
  }

  for (const [name, expected] of Object.entries(localOpenapiNeed)) {
    const got = schemaProps(api.openapi, name)
    if (expected.some((key) => !got.includes(key))) {
      fails.push(`API OpenAPI ${name} missing ${expected.filter((key) => !got.includes(key)).join(',')} (got ${got.join(',') || 'none'})`)
    }
  }

  if (frontNew && !apiNew) {
    fails.push('frontend new + API old: Pages bundle/demo expect finishStatus and neutralized, API schema does not')
    if (front.signals.bundleHasToUpperCase && !apiSig.hasFinishStatus) {
      fails.push('implied toUpperCase crash: new frontend calls toUpperCase on finishStatus, and the API omitted that field')
    }
  } else if (!frontNew && apiNew) {
    fails.push('frontend old + API new: API has finishStatus/neutralized but Pages bundle/demo do not.')
  } else if (frontNew !== apiNew) {
    fails.push('frontend/API schema mismatch')
  }

  if (!apiSig.hasFinishStatus) fails.push('API missing finishStatus on Driver/ClassifiedDriver or live responses')
  if (!apiSig.hasNeutralized) fails.push('API missing neutralized on ComparedLap or compare laps')
  if (opts.requireCatalogV2 && !apiSig.catalogV2) {
    fails.push('API is not catalog v2 (need neutralized, SC/VSC compare text, Australia VSC laps 30-31, Clean 48 of 57)')
  }

  const evidenceDir = opts.evidenceDir
  if (evidenceDir) {
    mkdirSync(evidenceDir, { recursive: true })
    writeFileSync(join(evidenceDir, 'mismatch.json'), `${JSON.stringify({ front: { hash: front.demoHash, localHash: front.localHash, signals: front.signals }, api: apiSig, fails }, null, 2)}\n`)
    writeFileSync(join(evidenceDir, 'mismatch.txt'), `${lines.join('\n')}\n${fails.map((f) => `FAIL ${f}`).join('\n')}\n`)
  }

  console.log(lines.join('\n'))
  if (fails.length) {
    for (const item of fails) console.error(`CHECK FAIL ${item}`)
    const error = new Error('frontend/API mismatch or control check failed')
    error.alreadyReported = true
    throw error
  }
  checkPass('frontend and API schemas match; control values hold')
}

const browserRpc = (socketPath, msg) => new Promise((resolveRpc, reject) => {
  const socket = createConnection(socketPath)
  let data = ''
  socket.on('connect', () => socket.write(`${JSON.stringify(msg)}\n`))
  socket.on('data', (chunk) => { data += chunk.toString('utf8') })
  socket.on('end', () => {
    try {
      const parsed = JSON.parse(data.trim())
      if (!parsed.ok) reject(new Error(parsed.error || 'browser command failed'))
      else resolveRpc(parsed)
    } catch (error) {
      reject(error)
    }
  })
  socket.on('error', reject)
})

const ensureDeps = async () => {
  const forced = process.env.RACEPACE_DEPS_ARGV
  const needInstall = !existsSync(join(REPO, 'src/Web/node_modules/playwright'))
  if (!forced && !needInstall) return
  const argv = forced ? JSON.parse(forced) : ['npm', 'ci']
  if (!Array.isArray(argv) || argv.length === 0) fail('RACEPACE_DEPS_ARGV must be a JSON argv array')
  const [command, ...commandArgv] = argv
  const cwd = forced ? REPO : join(REPO, 'src/Web')
  const logPath = join(runRoot(), 'scratch', forced ? 'deps-forced.log' : 'npm-ci.log')
  const id = runId()
  try {
    await runLogged(command, commandArgv, cwd, logPath, {
      onSpawn: (pid) => {
        const state = readStateIfPresent(id)
        if (state) saveState({ ...state, depsPid: pid })
      }
    })
  } finally {
    const state = readStateIfPresent(id)
    if (state?.depsPid) saveState({ ...state, depsPid: null })
  }
}

const runLogged = (command, argv, cwd, logPath, { onSpawn } = {}) => new Promise((resolveRun, reject) => {
  mkdirSync(dirname(logPath), { recursive: true })
  const out = openSync(logPath, 'a')
  const child = spawn(command, argv, {
    cwd,
    detached: true,
    stdio: ['ignore', out, out]
  })
  if (onSpawn) onSpawn(child.pid)
  child.on('exit', (code, signal) => {
    closeSync(out)
    if (code === 0) resolveRun()
    else reject(new Error(`${command} ${argv.join(' ')} exited ${code ?? signal}; see ${logPath}`))
  })
})

const spawnLogged = (command, argv, cwd, logPath, env) => {
  mkdirSync(dirname(logPath), { recursive: true })
  const out = openSync(logPath, 'a')
  const child = spawn(command, argv, {
    cwd,
    env: { ...process.env, ...env },
    detached: true,
    stdio: ['ignore', out, out]
  })
  child.unref()
  return child.pid
}

const launch = async () => {
  const id = process.env.RACEPACE_RUN_ID || `run-${Date.now()}`
  process.env.RACEPACE_RUN_ID = id
  mkdirSync(VERIFY_ROOT, { recursive: true })
  const root = runRoot(id)
  const scratch = join(root, 'scratch')
  const evidence = process.env.RACEPACE_EVIDENCE || join(root, 'evidence')
  mkdirSync(scratch, { recursive: true })
  mkdirSync(evidence, { recursive: true })
  if (existsSync(statePath(id))) fail(`Run ${id} is already launched. Cleanup first.`)
  // Claim the checkout before npm install or port selection so two simultaneous
  // Launches cannot both pass the occupancy check.
  claimCheckout(id)
  saveState({
    runId: id,
    repo: checkoutPath(REPO),
    launchPid: process.pid,
    depsPid: null,
    ready: false,
    apiPort: null,
    webPort: null,
    apiUrl: null,
    webUrl: null,
    apiPid: null,
    webPid: null,
    browserPid: null,
    socketPath: join(scratch, 'browser.sock'),
    evidenceDir: evidence,
    scratchDir: scratch
  })
  writeAtomic(currentFile, `${id}\n`)

  await ensureDeps()
  const dotnet = which('dotnet')
  if (!dotnet) fail('dotnet is not on PATH. Install the .NET 10 SDK.')

  const apiPort = Number(process.env.RACEPACE_API_PORT) || await pickPort(16050)
  const webPort = Number(process.env.RACEPACE_WEB_PORT) || await pickPort(16173)
  if (!(await portFree(apiPort))) fail(`API port ${apiPort} is already taken. Refusing to share an instance.`)
  if (!(await portFree(webPort))) fail(`Web port ${webPort} is already taken. Refusing to share an instance.`)

  const apiUrl = `http://127.0.0.1:${apiPort}`
  const webUrl = `http://127.0.0.1:${webPort}`
  const apiLog = join(scratch, 'api.log')
  const webLog = join(scratch, 'web.log')
  const browserLog = join(scratch, 'browser.log')
  const socketPath = join(scratch, 'browser.sock')
  const readyFile = join(scratch, 'browser.ready')
  const state = {
    ...readStateIfPresent(id),
    runId: id,
    repo: checkoutPath(REPO),
    launchPid: process.pid,
    ready: false,
    apiPort,
    webPort,
    apiUrl,
    webUrl,
    apiPid: null,
    webPid: null,
    browserPid: null,
    socketPath,
    evidenceDir: evidence,
    scratchDir: scratch
  }
  saveState(state)

  console.log(`Building/starting API on ${apiUrl}`)
  state.apiPid = spawnLogged(dotnet, ['run', '--project', 'src/Api', '-c', 'Release', '--no-launch-profile'], REPO, apiLog, {
    ASPNETCORE_ENVIRONMENT: 'Production',
    ASPNETCORE_URLS: apiUrl,
    Cors__AllowedOrigins__0: webUrl,
    Cors__AllowedOrigins__1: `http://localhost:${webPort}`
  })
  saveState(state)

  await waitFor('API /health', async () => {
    const { response, text } = await fetchBuf(`${apiUrl}/health`, 2000)
    return response.ok && text.trim() === 'Healthy'
  }, 180000)
  await waitFor('API Italy control', async () => {
    const italy = await fetchJson(`${apiUrl}/api/races/italy-2024/compare?driverA=16&driverB=81&filtered=true`, 5000)
    return italy.sampleSize === ITALY_SAMPLE && italy.deltaMs === ITALY_DELTA && italy.driverA?.finishStatus
  }, 30000)

  console.log(`Starting dashboard on ${webUrl}`)
  state.webPid = spawnLogged('npm', ['run', 'dev', '--', '--host', '127.0.0.1', '--port', String(webPort), '--strictPort'], join(REPO, 'src/Web'), webLog, {
    VITE_API_BASE_URL: apiUrl
  })
  saveState(state)
  await waitFor('Vite dashboard', async () => {
    if (state.webPid && !alive(state.webPid)) fail('Vite dashboard exited before it became ready')
    const { response, text } = await fetchBuf(webUrl, 2000)
    return response.ok && text.includes('root')
  }, 60000)

  state.browserPid = spawnLogged(process.execPath, [join(SKILL_DIR, 'scripts/browser-host.mjs')], REPO, browserLog, {
    RACEPACE_REPO: REPO,
    RACEPACE_BROWSER_SOCKET: socketPath,
    RACEPACE_BROWSER_READY: readyFile
  })
  saveState(state)
  await waitFor('browser host', async () => existsSync(readyFile) && existsSync(socketPath), 30000)

  state.sha = await resolveSha()
  state.ready = true
  saveState(state)
  writeFileSync(join(evidence, 'launch.json'), `${JSON.stringify(state, null, 2)}\n`)
  // Cleanup owns the checkout claim from here.
  claimedCheckoutId = null
  console.log(`READY run ${id}`)
  console.log(`API ${apiUrl}`)
  console.log(`WEB ${webUrl}`)
  console.log(`EVIDENCE ${evidence}`)
  console.log(`export RACEPACE_RUN_ID=${id}`)
}

const doctor = async () => {
  const target = flag('--target', has('--live') ? 'live' : 'local')
  const fixtureDir = flag('--api-fixture', null)
  const evidenceDir = flag('--evidence', process.env.RACEPACE_EVIDENCE || (runId() ? join(runRoot(), 'evidence') : join('/tmp/race-pace-verify', 'doctor')))
  mkdirSync(evidenceDir, { recursive: true })
  const verdict = target === 'live' || has('--mismatch') || fixtureDir ? 'doctor live' : 'doctor local'

  try {
    if (fixtureDir || target === 'live' || has('--mismatch')) {
      await reportMismatch({
        frontUrl: flag('--front-url', LIVE_FRONT),
        apiUrl: flag('--api-url', LIVE_API),
        fixtureDir,
        evidenceDir,
        compareLocalDemo: !has('--skip-demo-hash'),
        requireControls: !fixtureDir,
        requireCatalogV2: !fixtureDir
      })
      if (fixtureDir) {
        pass(verdict)
        return
      }
      if (target === 'live' || has('--mismatch')) {
        try {
          const socketPath = await ensureLiveBrowser(evidenceDir)
          await probeUiCrash(socketPath, flag('--front-url', LIVE_FRONT), evidenceDir, 'live')
          checkPass('live UI settled with no browser errors')
        } finally {
          await stopLiveBrowser(evidenceDir)
        }
        pass(verdict)
        return
      }
    }

    const state = loadState()
    if (!alive(state.apiPid) || !alive(state.webPid) || !alive(state.browserPid)) {
      checkFail('Launched process is gone', JSON.stringify({ api: alive(state.apiPid), web: alive(state.webPid), browser: alive(state.browserPid) }))
    }
    checkPass('launched API, Vite, and browser host are alive')
    const health = await fetchBuf(`${state.apiUrl}/health`)
    if (health.text.trim() !== 'Healthy') checkFail(`API health ${health.text}`)
    checkPass('API /health Healthy')
    const italy = await fetchJson(`${state.apiUrl}/api/races/italy-2024/compare?driverA=16&driverB=81&filtered=true`)
    if (italy.sampleSize !== ITALY_SAMPLE || italy.deltaMs !== ITALY_DELTA) {
      checkFail(`Italy control ${italy.sampleSize} / ${italy.deltaMs}; never change 46 of 53 and -2.5`)
    }
    if (!italy.driverA?.finishStatus || !Object.hasOwn(italy.driverA.laps?.[0] || {}, 'neutralized')) {
      checkFail('Local API is missing finishStatus or neutralized')
    }
    checkPass('Italy 46 of 53 and -2.5 ms with finishStatus/neutralized')
    const classification = await fetchJson(`${state.apiUrl}/api/races/italy-2024/classification`)
    const mag = classification.order.find((row) => row.code === 'MAG')
    if (mag?.finishStatus !== 'dsq') checkFail(`Local MAG status ${mag?.finishStatus}`)
    checkPass('MAG finishStatus dsq')
    const australia = await fetchJson(`${state.apiUrl}/api/races/australia-2025/compare?driverA=16&driverB=81&filtered=true`)
    const lap30 = australia.driverA.laps.find((lap) => lap.lap === 30)
    const lap31 = australia.driverA.laps.find((lap) => lap.lap === 31)
    if (australia.sampleSize !== AUS_SAMPLE || lap30?.neutralized !== 'vsc' || lap31?.neutralized !== 'vsc') {
      checkFail(`Australia control sample ${australia.sampleSize} lap30 ${JSON.stringify(lap30)}`)
    }
    checkPass('Australia VSC 30-31 and Clean 48 of 57')
    const web = await fetchBuf(state.webUrl)
    if (!web.response.ok) checkFail(`Dashboard HTTP ${web.response.status}`)
    checkPass(`dashboard HTTP ${web.response.status}`)
    await probeUiCrash(state.socketPath, state.webUrl, evidenceDir, 'local')
    checkPass('local UI settled with no browser errors')
    const sha = await resolveSha()
    writeFileSync(join(evidenceDir, 'doctor-local.json'), `${JSON.stringify({ state, sha, italy: { sampleSize: italy.sampleSize, deltaMs: italy.deltaMs }, mag, australia: { sampleSize: australia.sampleSize, lap30, lap31 } }, null, 2)}\n`)
    pass(`${verdict} ${state.webUrl} API ${state.apiUrl} sha ${sha}`)
  } catch (error) {
    if (!error?.alreadyReported) console.error(`CHECK FAIL ${error.stack || error.message || String(error)}`)
    console.error(`FAIL ${verdict}`)
    const wrapped = new Error(`${verdict} failed`)
    wrapped.alreadyReported = true
    throw wrapped
  }
}

const observedCrash = (errors) => errors.find((item) => /toUpperCase/.test(item))

const previewVisible = (body) =>
  body.includes('Saved example') || body.includes('Connecting to API') || body.includes('API unavailable')

const apiSettledItaly = (body, empty) =>
  Boolean(body.includes('46 of 53 laps included') && !empty && !previewVisible(body))

const failOnBrowserErrors = (label, errors, evidenceDir, extra = {}) => {
  if (!errors.length) return
  const crash = observedCrash(errors)
  writeFileSync(
    join(evidenceDir, `doctor-${label}-ui.json`),
    `${JSON.stringify({ crash: crash || null, errors, settled: false, ...extra }, null, 2)}\n`
  )
  if (crash) checkFail(`observed toUpperCase crash on ${label} UI: ${crash}`)
  checkFail(`${label} UI reported browser errors: ${errors.join(' | ')}`)
}

const probeUiCrash = async (socketPath, webUrl, evidenceDir, label) => {
  const watchMs = uiWatchMs()
  await browserRpc(socketPath, { cmd: 'clearErrors' })
  await browserRpc(socketPath, { cmd: 'viewport', width: 1280, height: 800 })
  await browserRpc(socketPath, { cmd: 'goto', url: `${webUrl.replace(/\/$/, '')}/?race=italy-2024&driverA=16&driverB=81` })
  const started = Date.now()
  let body = ''
  let errors = []
  let empty = false
  while (Date.now() - started < SETTLE_TIMEOUT_MS) {
    const err = await browserRpc(socketPath, { cmd: 'errors' })
    errors = err.errors
    const root = await browserRpc(socketPath, { cmd: 'rootEmpty' })
    empty = root.empty
    const text = await browserRpc(socketPath, { cmd: 'text' })
    body = text.text
    failOnBrowserErrors(label, errors, evidenceDir, { empty, body: body.slice(0, 500) })
    if (apiSettledItaly(body, empty)) {
      const watchUntil = Date.now() + watchMs
      while (Date.now() < watchUntil) {
        const settledErrors = (await browserRpc(socketPath, { cmd: 'errors' })).errors
        const settledText = (await browserRpc(socketPath, { cmd: 'text' })).text
        failOnBrowserErrors(label, settledErrors, evidenceDir, { empty, body: settledText.slice(0, 500) })
        if (!apiSettledItaly(settledText, empty)) break
        await delay(200)
      }
      const settledErrors = (await browserRpc(socketPath, { cmd: 'errors' })).errors
      const settledText = (await browserRpc(socketPath, { cmd: 'text' })).text
      failOnBrowserErrors(label, settledErrors, evidenceDir, { empty, body: settledText.slice(0, 500) })
      if (!apiSettledItaly(settledText, empty)) continue
      writeFileSync(
        join(evidenceDir, `doctor-${label}-ui.json`),
        `${JSON.stringify({ crash: null, errors: settledErrors, empty, settled: true, preview: false, watchMs }, null, 2)}\n`
      )
      return
    }
    await delay(400)
  }
  writeFileSync(join(evidenceDir, `doctor-${label}-ui.json`), `${JSON.stringify({ crash: observedCrash(errors) || null, errors, empty, body: body.slice(0, 800), watchMs }, null, 2)}\n`)
  if (empty) checkFail(`${label} UI stayed empty after ${SETTLE_TIMEOUT_MS}ms; pageerrors: ${errors.join(' | ') || 'none'}`)
  if (previewVisible(body)) {
    checkFail(`${label} UI still showed Saved example or Connecting to API after ${SETTLE_TIMEOUT_MS}ms. Text: ${body.slice(0, 400)}`)
  }
  checkFail(`${label} UI did not settle on Italy 46 of 53 within ${SETTLE_TIMEOUT_MS}ms. Text: ${body.slice(0, 400)}`)
}

const driveTimeout = (live) => (live ? 90000 : 20000)

const sawDriveText = async (socketPath, text, timeout, feature, width) => {
  const started = Date.now()
  while (Date.now() - started < timeout) {
    const err = await browserRpc(socketPath, { cmd: 'errors' })
    const crash = observedCrash(err.errors)
    if (crash) fail(`${feature} at ${width}px: observed toUpperCase crash: ${crash}`)
    const root = await browserRpc(socketPath, { cmd: 'rootEmpty' })
    if (root.empty && Date.now() - started > 3000) {
      fail(`${feature} at ${width}px: UI root stayed empty. pageerrors: ${err.errors.join(' | ') || 'none'}`)
    }
    const body = await browserRpc(socketPath, { cmd: 'text' })
    if (body.text.includes(text) && !previewVisible(body.text)) return body.text
    await delay(300)
  }
  return null
}

const waitDriveText = async (socketPath, text, timeout, feature, width) => {
  const found = await sawDriveText(socketPath, text, timeout, feature, width)
  if (found) return found
  const err = await browserRpc(socketPath, { cmd: 'errors' })
  const body = await browserRpc(socketPath, { cmd: 'text' })
  if (body.text.includes(text) && previewVisible(body.text)) {
    fail(
      `${feature} at ${width}px: timed out after ${timeout}ms waiting for API data. "${text}" was visible, but Saved example, Connecting to API, or API unavailable remained.`,
      `pageerrors: ${err.errors.join(' | ') || 'none'}\nvisible: ${body.text.slice(0, 500)}`
    )
  }
  fail(
    `${feature} at ${width}px: timed out after ${timeout}ms waiting for "${text}".`,
    `pageerrors: ${err.errors.join(' | ') || 'none'}\nvisible: ${body.text.slice(0, 500)}`
  )
}

const capture = async (socketPath, evidence, feature, slug, width) => {
  const label = width === 360 ? 'mobile' : 'desktop'
  const body = await browserRpc(socketPath, { cmd: 'text' })
  if (previewVisible(body.text)) {
    fail(
      `${feature} at ${width}px: refused screenshot while Saved example, Connecting to API, or API unavailable was still visible.`,
      body.text.slice(0, 500)
    )
  }
  const file = join(evidence, `${feature}-${slug}-${label}.png`)
  const aria = join(evidence, `${feature}-${slug}-${label}.aria.txt`)
  await browserRpc(socketPath, { cmd: 'screenshot', path: file, fullPage: true })
  await browserRpc(socketPath, { cmd: 'snapshot', path: aria })
  return file
}

const decimalSeconds = (ms) => (ms / 1000).toFixed(Number.isInteger(ms) ? 3 : 4)
const formatLapTime = (ms) =>
  ms === null || ms === undefined
    ? '—'
    : `${Math.floor(ms / 60000)}:${ms % 60000 < 10000 ? '0' : ''}${decimalSeconds(ms % 60000)}`
const formatLapTimeChange = (ms) => {
  const rounded = Math.round(ms * 10) / 10
  if (rounded === 0) return '0 ms/lap'
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded)} ms/lap`
}
const medianMs = (times) => {
  if (!times.length) return null
  const sorted = [...times].sort((left, right) => left - right)
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2
}
const lapTimeChangeMs = (laps) => {
  if (laps.length < 3) return null
  const count = laps.length
  const meanLap = laps.reduce((sum, lap) => sum + lap.lap, 0) / count
  const meanTime = laps.reduce((sum, lap) => sum + lap.timeMs, 0) / count
  let numerator = 0
  let denominator = 0
  for (const lap of laps) {
    numerator += (lap.lap - meanLap) * (lap.timeMs - meanTime)
    denominator += (lap.lap - meanLap) ** 2
  }
  return denominator === 0 ? null : numerator / denominator
}
const italyStintExpectations = (comparison) => {
  if (comparison.sampleSize !== ITALY_SAMPLE || comparison.deltaMs !== ITALY_DELTA) {
    fail(
      `Italy control drifted before stint checks: sampleSize=${comparison.sampleSize} deltaMs=${comparison.deltaMs}`
    )
  }
  const rows = []
  for (const [code, series] of [
    ['LEC', comparison.driverA],
    ['PIA', comparison.driverB]
  ]) {
    for (const stint of series.stints) {
      const included = series.laps.filter(
        (lap) => lap.included && lap.timeMs !== null && lap.lap >= stint.from && lap.lap <= stint.to
      )
      const median = medianMs(included.map((lap) => lap.timeMs))
      const change = lapTimeChangeMs(included)
      rows.push({
        code,
        from: stint.from,
        to: stint.to,
        button: `Laps ${stint.from}–${stint.to} ${code}`,
        medianLabel: formatLapTime(median),
        changeLabel: change === null ? '—' : formatLapTimeChange(change)
      })
    }
  }
  return rows
}
const assertItalyStintRows = (text, rows, width, phase) => {
  for (const row of rows) {
    if (!text.includes(row.button)) {
      fail(`stint-analysis at ${width}px (${phase}): missing button "${row.button}"`, text.slice(0, 800))
    }
    const pattern = new RegExp(
      `${row.button.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+${row.medianLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+${row.changeLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`
    )
    if (!pattern.test(text)) {
      fail(
        `stint-analysis at ${width}px (${phase}): row ${row.button} must show ${row.medianLabel} and ${row.changeLabel}`,
        text.slice(0, 1200)
      )
    }
  }
  if (/degradation/i.test(text)) fail(`stint-analysis at ${width}px (${phase}): stint copy must not say degradation`)
}

const drive = async () => {
  const feature = args[1]
  if (!feature) fail('Usage: control-race-pace drive <feature-id>')
  const live = has('--live')
  const state = live ? null : loadState()
  const webUrl = flag('--url', live ? LIVE_FRONT : state.webUrl)
  const evidence = flag('--evidence', live ? (process.env.RACEPACE_EVIDENCE || join('/tmp/race-pace-verify', 'live-evidence')) : state.evidenceDir)
  mkdirSync(evidence, { recursive: true })
  const timeout = driveTimeout(live)
  const origin = webUrl.replace(/\/$/, '')
  const files = []
  let socketPath = null

  const readShareParams = (shareUrl) => {
    let parsed
    try {
      parsed = new URL(shareUrl)
    } catch {
      fail(`${feature}: share URL is not absolute: ${shareUrl}`)
    }
    return {
      race: parsed.searchParams.get('race'),
      driverA: parsed.searchParams.get('driverA'),
      driverB: parsed.searchParams.get('driverB'),
      from: parsed.searchParams.get('from'),
      to: parsed.searchParams.get('to'),
      filtered: parsed.searchParams.get('filtered')
    }
  }

  const runDrive = async () => {
  socketPath = live ? await ensureLiveBrowser(evidence) : state.socketPath
  await browserRpc(socketPath, { cmd: 'clearErrors' })

  const openView = async (path, wait, width, height, mustInclude = []) => {
    await browserRpc(socketPath, { cmd: 'viewport', width, height })
    await browserRpc(socketPath, { cmd: 'goto', url: `${origin}${path}` })
    const text = await waitDriveText(socketPath, wait, timeout, feature, width)
    for (const snippet of mustInclude) {
      if (!text.includes(snippet)) fail(`${feature} missing "${snippet}" at ${width}px`, text.slice(0, 800))
    }
    return text
  }

  if (feature === 'italy-default' || feature === 'classification-finish-status') {
    const path = '/?race=italy-2024&driverA=16&driverB=81'
    const must = feature === 'italy-default'
      ? ['46 of 53 laps included', 'LEC', 'PIA', '0.0025s']
      : ['46 of 53 laps included', 'DSQ']
    for (const [width, height] of [[1280, 800], [360, 800]]) {
      await openView(path, '46 of 53 laps included', width, height, must)
      if (feature === 'classification-finish-status') {
        await browserRpc(socketPath, { cmd: 'scroll', role: 'row', name: 'Magnussen' })
        const body = await browserRpc(socketPath, { cmd: 'text' })
        if (!body.text.includes('DSQ')) fail(`MAG DSQ not visible at ${width}px`)
      }
      files.push(await capture(socketPath, evidence, feature, feature === 'italy-default' ? 'italy' : 'italy-classification', width))
    }
  } else if (feature === 'australia-vsc') {
    const path = '/?race=australia-2025&driverA=16&driverB=81'
    for (const [width, height] of [[1280, 800], [360, 800]]) {
      await openView(path, '48 of 57 laps included', width, height, ['48 of 57 laps included', '2 SC/VSC laps'])
      await browserRpc(socketPath, { cmd: 'click', text: 'Lap data', exact: true })
      await waitDriveText(socketPath, 'Excluded · VSC', 8000, feature, width)
      await browserRpc(socketPath, { cmd: 'revealLapTable', name: 'Lap 30' })
      const body = await browserRpc(socketPath, { cmd: 'text' })
      if (!body.text.includes('Excluded · VSC')) fail(`${feature} at ${width}px: Lap data is open but Excluded · VSC is missing`)
      if (!/Lap 30/.test(body.text) || !/Lap 31/.test(body.text)) {
        fail(`${feature} at ${width}px: Lap 30/31 rows are not visible after opening Lap data`)
      }
      files.push(await capture(socketPath, evidence, feature, 'australia-vsc', width))
    }
  } else if (feature === 'race-selection-share') {
    const selected = { race: 'australia-2025', driverA: '4', driverB: '81', from: '5', to: '57', filtered: 'true' }
    for (const [width, height] of [[1280, 800], [360, 800]]) {
      await openView('/', '46 of 53 laps included', width, height)
      await browserRpc(socketPath, { cmd: 'click', role: 'combobox', name: 'Race' })
      await browserRpc(socketPath, { cmd: 'click', role: 'option', name: 'Australian Grand Prix 2025', exact: true })
      await waitDriveText(socketPath, '48 of 57 laps included', timeout, feature, width)
      await browserRpc(socketPath, { cmd: 'click', role: 'combobox', name: 'Driver A' })
      await browserRpc(socketPath, { cmd: 'click', role: 'option', name: 'NOR · Lando Norris · McLaren', exact: true })
      await waitDriveText(socketPath, 'NOR', timeout, feature, width)
      await browserRpc(socketPath, { cmd: 'click', role: 'combobox', name: 'First lap' })
      await browserRpc(socketPath, { cmd: 'click', role: 'option', name: '5', exact: true })
      await waitDriveText(socketPath, 'laps included', timeout, feature, width)
      const current = readShareParams((await browserRpc(socketPath, { cmd: 'url' })).url)
      for (const [key, value] of Object.entries(selected)) {
        if (current[key] !== value) {
          fail(`${feature} at ${width}px: selected ${key}=${current[key]} (want ${value})`)
        }
      }
      await browserRpc(socketPath, { cmd: 'click', role: 'button', name: 'Share view' })
      let shareUrl = ''
      if (await sawDriveText(socketPath, 'Copied', 4000, feature, width)) {
        const clip = await browserRpc(socketPath, { cmd: 'clipboard' })
        shareUrl = clip.text
      } else {
        const manual = await browserRpc(socketPath, { cmd: 'count', label: 'Copy view URL' })
        if (!manual.count) fail(`${feature} at ${width}px: Share view did not copy a URL or show Copy view URL`)
        const field = await browserRpc(socketPath, { cmd: 'inputValue', label: 'Copy view URL' })
        shareUrl = field.value
      }
      const shared = readShareParams(shareUrl)
      if (shared.race !== 'australia-2025') {
        fail(`${feature} at ${width}px: share URL race=${shared.race} (want australia-2025): ${shareUrl}`)
      }
      for (const key of ['driverA', 'driverB', 'from', 'to', 'filtered']) {
        if (shared[key] !== selected[key]) {
          fail(`${feature} at ${width}px: share URL ${key}=${shared[key]} (want ${selected[key]}): ${shareUrl}`)
        }
      }
      writeFileSync(join(evidence, `${feature}-${width === 360 ? 'mobile' : 'desktop'}-url.txt`), `${shareUrl}\n`)
      await browserRpc(socketPath, { cmd: 'goto', url: `${origin}/?race=italy-2024&driverA=16&driverB=81` })
      await waitDriveText(socketPath, '46 of 53 laps included', timeout, feature, width)
      await browserRpc(socketPath, { cmd: 'goto', url: shareUrl })
      await waitDriveText(socketPath, 'Australian Grand Prix 2025', timeout, feature, width)
      await waitDriveText(socketPath, 'NOR', timeout, feature, width)
      const restored = await browserRpc(socketPath, { cmd: 'text' })
      if (!restored.text.includes('Australian Grand Prix 2025') || !restored.text.includes('NOR')) {
        fail(`${feature} at ${width}px: opening the share URL did not restore Australia 2025 NOR`)
      }
      const restoredParams = readShareParams((await browserRpc(socketPath, { cmd: 'url' })).url)
      for (const [key, value] of Object.entries(selected)) {
        if (restoredParams[key] !== value) {
          fail(`${feature} at ${width}px: restored ${key}=${restoredParams[key]} (want ${value})`)
        }
      }
      files.push(await capture(socketPath, evidence, feature, 'share-restored', width))
    }
  } else if (feature === 'gap-chart') {
    const path = '/?race=italy-2024&driverA=16&driverB=81&chart=gap'
    for (const [width, height] of [[1280, 800], [360, 800]]) {
      await openView(path, '46 of 53 laps included', width, height, ['LEC', 'PIA'])
      const body = await browserRpc(socketPath, { cmd: 'text' })
      if (!body.text.includes('Gap')) fail(`${feature} at ${width}px: Gap heading missing`)
      const gapTip = await browserRpc(socketPath, {
        cmd: 'count',
        role: 'button',
        name: 'About the gap chart',
        exact: true
      })
      if (gapTip.count !== 1) fail(`${feature} at ${width}px: About the gap chart button missing`)
      if (body.text.includes('Gap is the running sum')) {
        fail(`${feature} at ${width}px: gap method text is visible while the About the gap chart tooltip is closed`)
      }
      files.push(await capture(socketPath, evidence, feature, 'italy-gap', width))
    }
  } else if (feature === 'saved-example') {
    for (const [width, height] of [[1280, 800], [360, 800]]) {
      await browserRpc(socketPath, { cmd: 'viewport', width, height })
      await browserRpc(socketPath, { cmd: 'goto', url: `${origin}/` })
      const first = await browserRpc(socketPath, { cmd: 'text' })
      writeFileSync(
        join(evidence, `${feature}-${width === 360 ? 'mobile' : 'desktop'}-first-paint.txt`),
        `${first.text.slice(0, 1000)}\n`
      )
      const started = Date.now()
      let settled = ''
      while (Date.now() - started < timeout) {
        const err = await browserRpc(socketPath, { cmd: 'errors' })
        const crash = observedCrash(err.errors)
        if (crash) fail(`${feature} at ${width}px: observed toUpperCase crash: ${crash}`)
        const body = await browserRpc(socketPath, { cmd: 'text' })
        settled = body.text
        if (
          settled.includes('46 of 53 laps included')
          && !settled.includes('Saved example')
          && !settled.includes('API unavailable')
          && !settled.includes('Connecting to API')
        ) break
        await delay(300)
      }
      if (
        !settled.includes('46 of 53 laps included')
        || settled.includes('Saved example')
        || settled.includes('API unavailable')
        || settled.includes('Connecting to API')
      ) {
        fail(
          `${feature} at ${width}px: timed out after ${timeout}ms waiting for live Italy data without the saved-example banner.`,
          settled.slice(0, 500)
        )
      }
      files.push(await capture(socketPath, evidence, feature, 'settled', width))
    }
  } else if (feature === 'stint-analysis') {
    const path = '/?race=italy-2024&driverA=16&driverB=81'
    const apiUrl = (live ? flag('--api-url', LIVE_API) : state.apiUrl).replace(/\/$/, '')
    const comparison = await fetchJson(
      `${apiUrl}/api/races/italy-2024/compare?driverA=16&driverB=81&from=1&to=53&filtered=true`,
      live ? 90000 : 15000
    )
    let expectedRows = italyStintExpectations(comparison)
    if (expectedRows.length !== 5) {
      fail(`stint-analysis: expected 5 Italy stints from API, got ${expectedRows.length}`)
    }
    const fault = flag('--fault', null)
    if (fault === 'pia-median') {
      const row = expectedRows.find((item) => item.code === 'PIA' && item.from === 35)
      row.medianLabel = formatLapTime(82586.5 + 1000)
    } else if (fault === 'pia-trend') {
      const row = expectedRows.find((item) => item.code === 'PIA' && item.from === 35)
      row.changeLabel = formatLapTimeChange(2.1878224974200204 + 99.9)
    } else if (fault === 'garbled-time') {
      const row = expectedRows.find((item) => item.code === 'LEC' && item.from === 1)
      row.medianLabel = '9:59.999'
    } else if (fault && fault !== 'first-lap') {
      fail(`Unknown --fault ${fault}. Use pia-median|pia-trend|garbled-time|first-lap`)
    }
    const tableTimeout = live ? 8000 : 5000
    for (const [width, height] of [[1280, 800], [360, 800]]) {
      await browserRpc(socketPath, { cmd: 'viewport', width, height })
      await browserRpc(socketPath, { cmd: 'goto', url: `${origin}${path}` })
      // Saved example also shows 46 of 53; wait until live data drops that banner.
      const started = Date.now()
      let text = ''
      while (Date.now() - started < timeout) {
        const err = await browserRpc(socketPath, { cmd: 'errors' })
        const crash = observedCrash(err.errors)
        if (crash) fail(`${feature} at ${width}px: observed toUpperCase crash: ${crash}`)
        const body = await browserRpc(socketPath, { cmd: 'text' })
        text = body.text
        if (
          text.includes('46 of 53 laps included')
          && !text.includes('Saved example')
          && !text.includes('API unavailable')
          && !text.includes('Connecting to API')
        ) break
        await delay(300)
      }
      if (
        !text.includes('46 of 53 laps included')
        || text.includes('Saved example')
        || text.includes('API unavailable')
        || text.includes('Connecting to API')
      ) {
        fail(
          `${feature} at ${width}px: timed out after ${timeout}ms waiting for live Italy data.`,
          text.slice(0, 800)
        )
      }
      // Fail fast when the stint table is absent (especially --live against an old frontend).
      const tableStarted = Date.now()
      while (Date.now() - tableStarted < tableTimeout && !text.includes('STINT ANALYSIS')) {
        await delay(250)
        const body = await browserRpc(socketPath, { cmd: 'text' })
        text = body.text
      }
      if (!text.includes('STINT ANALYSIS')) {
        fail(
          `${feature} at ${width}px: Stint analysis table is missing on this frontend (no STINT ANALYSIS heading after ${tableTimeout}ms).`
        )
      }
      assertItalyStintRows(text, expectedRows, width, 'full race')
      files.push(await capture(socketPath, evidence, feature, 'italy-full', width))
      await browserRpc(socketPath, { cmd: 'click', role: 'button', name: 'Laps 25–53 LEC', exact: true })
      await waitDriveText(socketPath, '26 of 29 laps included', timeout, feature, width)
      const selected = await browserRpc(socketPath, { cmd: 'text' })
      const pageUrl = await browserRpc(socketPath, { cmd: 'url' })
      if (!pageUrl.url.includes('from=25') || !pageUrl.url.includes('to=53')) {
        fail(`${feature} at ${width}px: URL missing from=25&to=53 after stint click: ${pageUrl.url}`)
      }
      const firstLap = await browserRpc(socketPath, { cmd: 'comboboxLabel', name: 'First lap' })
      const lastLap = await browserRpc(socketPath, { cmd: 'comboboxLabel', name: 'Last lap' })
      const wantFirst = fault === 'first-lap' ? 'First lap, 3' : 'First lap, 25'
      if (firstLap.label !== wantFirst) {
        fail(
          `${feature} at ${width}px: First lap combobox is "${firstLap.label}" (want "${wantFirst}")`
        )
      }
      if (lastLap.label !== 'Last lap, 53') {
        fail(
          `${feature} at ${width}px: Last lap combobox is "${lastLap.label}" (want "Last lap, 53")`
        )
      }
      assertItalyStintRows(selected.text, expectedRows, width, 'after range cut')
      files.push(await capture(socketPath, evidence, feature, 'italy-selected', width))
    }
  } else {
    fail(`Unknown feature ${feature}. See features/README.md`)
  }

  writeFileSync(join(evidence, `${feature}-drive.json`), `${JSON.stringify({ feature, webUrl, files, live }, null, 2)}\n`)
  pass(`drove ${feature}`)
  for (const file of files) console.log(`EVIDENCE ${file}`)
  }

  try {
    await runDrive()
  } finally {
    if (live) await stopLiveBrowser(evidence)
  }
}

const readLiveBrowsers = () => updateLiveBrowsers({ action: 'read' })
const rememberLiveBrowser = (pid, evidence, id = runId()) => {
  updateLiveBrowsers({ action: 'remember', pid, evidence, runId: id || null })
}
const forgetLiveBrowser = (pid) => {
  updateLiveBrowsers({ action: 'forget', pid })
}
const liveBrowserBelongsToRun = (entry, id, evidenceHint) => {
  if (!id) return false
  if (entry.runId && entry.runId === id) return true
  if (evidenceHint && entry.evidence === evidenceHint) return true
  try {
    const root = runRoot(id)
    return Boolean(entry.evidence && String(entry.evidence).startsWith(`${root}/`))
  } catch {
    return false
  }
}

const liveBrowser = { pid: null, socket: null }
const ensureLiveBrowser = async (evidence) => {
  const scratch = join(evidence, 'live-browser')
  mkdirSync(scratch, { recursive: true })
  const socketPath = join(scratch, 'browser.sock')
  const readyFile = join(scratch, 'browser.ready')
  const pidFile = join(scratch, 'browser.pid')
  const id = runId()
  if (existsSync(pidFile)) {
    const existing = Number(readFileSync(pidFile, 'utf8').trim())
    if (existing && alive(existing) && existsSync(readyFile) && existsSync(socketPath)) {
      rememberLiveBrowser(existing, evidence, id)
      return socketPath
    }
    await stopPid(existing)
  }
  const pid = spawnLogged(process.execPath, [join(SKILL_DIR, 'scripts/browser-host.mjs')], REPO, join(scratch, 'browser.log'), {
    RACEPACE_REPO: REPO,
    RACEPACE_BROWSER_SOCKET: socketPath,
    RACEPACE_BROWSER_READY: readyFile
  })
  liveBrowser.pid = pid
  liveBrowser.socket = socketPath
  writeFileSync(pidFile, `${pid}\n`)
  rememberLiveBrowser(pid, evidence, id)
  await waitFor('live browser host', async () => existsSync(readyFile), 30000)
  return socketPath
}
const stopLiveBrowser = async (evidence) => {
  if (!evidence) return
  const pidFile = join(evidence, 'live-browser', 'browser.pid')
  const pids = new Set()
  if (existsSync(pidFile)) pids.add(Number(readFileSync(pidFile, 'utf8').trim()))
  if (liveBrowser.pid) pids.add(liveBrowser.pid)
  for (const entry of readLiveBrowsers()) {
    if (entry.evidence === evidence) pids.add(entry.pid)
  }
  for (const pid of pids) {
    if (!pid) continue
    try { await browserRpc(join(evidence, 'live-browser', 'browser.sock'), { cmd: 'close' }) } catch {}
    await stopPid(pid)
    forgetLiveBrowser(pid)
  }
  liveBrowser.pid = null
  liveBrowser.socket = null
}
const stopRememberedLiveBrowsers = async ({ allRuns = false, id = runId(), evidenceHint = null } = {}) => {
  const entries = readLiveBrowsers()
  const selected = allRuns
    ? entries
    : entries.filter((entry) => liveBrowserBelongsToRun(entry, id, evidenceHint))
  for (const entry of selected) {
    try { await browserRpc(join(entry.evidence, 'live-browser', 'browser.sock'), { cmd: 'close' }) } catch {}
    await stopPid(entry.pid)
  }
  updateLiveBrowsers({ action: 'drop', pids: selected.map((entry) => entry.pid) })
  return selected.length
}

const browserCmd = async () => {
  const live = has('--live')
  const state = live ? null : loadState()
  const evidence = live ? (process.env.RACEPACE_EVIDENCE || join('/tmp/race-pace-verify', 'live-evidence')) : state.evidenceDir
  const socketPath = live ? await ensureLiveBrowser(evidence) : state.socketPath
  const sub = args[1]
  const msg = { cmd: sub }
  if (flag('--url')) msg.url = flag('--url')
  if (flag('--role')) msg.role = flag('--role')
  if (flag('--name')) msg.name = flag('--name')
  if (flag('--label')) msg.label = flag('--label')
  if (flag('--text')) msg.text = flag('--text')
  if (flag('--value')) msg.value = flag('--value')
  if (flag('--key')) msg.key = flag('--key')
  if (flag('--path')) msg.path = resolve(flag('--path'))
  if (flag('--width')) msg.width = flag('--width')
  if (flag('--height')) msg.height = flag('--height')
  if (has('--exact')) msg.exact = true
  if (sub === 'viewport') msg.cmd = 'viewport'
  if (sub === 'goto') msg.cmd = 'goto'
  if (sub === 'click') msg.cmd = 'click'
  if (sub === 'fill') msg.cmd = 'fill'
  if (sub === 'press') msg.cmd = 'press'
  if (sub === 'wait') { msg.cmd = 'waitText'; msg.text = flag('--text') }
  if (sub === 'screenshot') msg.cmd = 'screenshot'
  if (sub === 'snapshot') msg.cmd = 'snapshot'
  if (sub === 'text') msg.cmd = 'text'
  if (sub === 'errors') msg.cmd = 'errors'
  if (sub === 'scroll') msg.cmd = 'scroll'
  const result = await browserRpc(socketPath, msg)
  console.log(JSON.stringify(result, null, 2))
}

const cleanup = async () => {
  const allRuns = has('--all-runs')
  const id = process.env.RACEPACE_RUN_ID || (allRuns ? '' : resolveCleanupRunId())
  if (!id && !allRuns) {
    console.log('Nothing to clean')
    return
  }
  if (!id && allRuns) {
    const stopped = await stopRememberedLiveBrowsers({ allRuns: true })
    console.log(`CLEANED all remembered live browsers (${stopped})`)
    return
  }
  const root = runRoot(id)
  const evidence = process.env.RACEPACE_EVIDENCE || join(root, 'evidence')
  await stopRememberedLiveBrowsers({ allRuns, id, evidenceHint: evidence })
  await stopLiveBrowser(evidence)
  const state = readStateIfPresent(id)
  if (state) {
    try { await browserRpc(state.socketPath, { cmd: 'close' }) } catch {}
    await stopPid(state.browserPid)
    await stopPid(state.webPid)
    await stopPid(state.apiPid)
    await stopPid(state.depsPid)
    await stopPid(state.launchPid)
  }
  releaseCheckout(id)
  if (existsSync(join(root, 'scratch'))) rmSync(join(root, 'scratch'), { recursive: true, force: true })
  if (readCurrent() === id && existsSync(currentFile)) {
    const remaining = listActiveRunIds()
    if (remaining.length === 1) writeAtomic(currentFile, `${remaining[0]}\n`)
    else rmSync(currentFile)
  }
  if (!existsSync(evidence)) fail(`Cleanup removed evidence at ${evidence}`)
  console.log(`CLEANED run ${id}`)
  console.log(`EVIDENCE retained at ${evidence}`)
}

const tests = async () => {
  const { execFileSync } = await import('node:child_process')
  const env = { ...process.env, PATH: `${join(process.env.HOME || '', '.dotnet')}:${process.env.PATH}` }
  const run = (command, argv, cwd = REPO) => {
    console.log(`$ ${command} ${argv.join(' ')}`)
    execFileSync(command, argv, { cwd, stdio: 'inherit', env })
  }
  run('node', ['--test', 'tools/Import/import.test.mjs', 'src/Web/api-origin.test.mjs'])
  run(which('dotnet') || 'dotnet', ['test', 'RacePace.slnx', '-c', 'Release'])
  run('npm', ['run', 'build'], join(REPO, 'src/Web'))
  run('npx', ['playwright', 'install', 'chromium'], join(REPO, 'src/Web'))
  run('npm', ['test'], join(REPO, 'src/Web'))
  pass('local tests')
}

const usage = () => {
  console.log(`control-race-pace launch
control-race-pace doctor [--target local|live] [--live] [--api-fixture DIR] [--front-url URL] [--api-url URL] [--ui-watch-ms MS]
control-race-pace mismatch [--api-fixture DIR] [--front-url URL] [--api-url URL]
control-race-pace drive <italy-default|classification-finish-status|australia-vsc|stint-analysis|gap-chart|race-selection-share|saved-example> [--live]
control-race-pace browser <goto|click|fill|press|wait|screenshot|snapshot|text|errors|viewport|scroll> ...
control-race-pace cleanup [--all-runs]
  Cleanup without RACEPACE_RUN_ID uses the single active run, or exits listing active run ids.
control-race-pace tests`)
}

try {
  if (cmd === '--registry-update') {
    applyRegistryUpdate(JSON.parse(args[1] || '{}'))
  } else if (cmd === '--checkout-update') {
    applyCheckoutUpdate(JSON.parse(args[1] || '{}'))
  } else if (cmd === 'launch') await launch()
  else if (cmd === 'doctor') await doctor()
  else if (cmd === 'mismatch') {
    try {
      await reportMismatch({
        frontUrl: flag('--front-url', LIVE_FRONT),
        apiUrl: flag('--api-url', LIVE_API),
        fixtureDir: flag('--api-fixture', null),
        evidenceDir: flag('--evidence', process.env.RACEPACE_EVIDENCE || join(VERIFY_ROOT, 'mismatch')),
        compareLocalDemo: !flag('--api-fixture', null),
        requireControls: !flag('--api-fixture', null),
        requireCatalogV2: !flag('--api-fixture', null)
      })
      pass('mismatch')
    } catch (error) {
      if (!error?.alreadyReported) console.error(`CHECK FAIL ${error.stack || error.message || String(error)}`)
      console.error('FAIL mismatch')
      const wrapped = new Error('mismatch failed')
      wrapped.alreadyReported = true
      throw wrapped
    }
  } else if (cmd === 'drive') await drive()
  else if (cmd === 'browser') await browserCmd()
  else if (cmd === 'cleanup') await cleanup()
  else if (cmd === 'tests') await tests()
  else usage()
} catch (error) {
  if (claimedCheckoutId) {
    const id = claimedCheckoutId
    stopPartialLaunch(id)
    releaseCheckout(id)
  }
  if (!error?.alreadyReported) console.error(`FAIL ${error.stack || error.message || String(error)}`)
  process.exit(1)
}
