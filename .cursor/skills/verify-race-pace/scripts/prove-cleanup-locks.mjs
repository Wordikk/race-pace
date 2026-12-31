#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process'
import { createServer } from 'node:net'
import {
  existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, readdirSync,
  lstatSync, realpathSync, symlinkSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url))
const CONTROL = join(SCRIPT_DIR, 'control-race-pace.mjs')
const THIS_SCRIPT = fileURLToPath(import.meta.url)
const OUT = process.env.RACEPACE_PROVE_OUT || join(tmpdir(), 'race-pace-verify-prove')
const OWNED_MARKER = '.racepace-prove-owned'
const fail = (message) => {
  console.error(`FAIL ${message}`)
  process.exit(1)
}
const nearestExistingAncestor = (absPath) => {
  let cur = absPath
  for (;;) {
    try {
      if (existsSync(cur)) return cur
    } catch {}
    const parent = dirname(cur)
    if (parent === cur) return cur
    cur = parent
  }
}
/** Resolve VERIFY_ROOT to a canonical absolute path; refuse symlinks and path tricks. */
const resolveVerifyRoot = (raw) => {
  const resolved = resolve(raw)
  const ancestor = nearestExistingAncestor(resolved)
  let ancestorStat
  try {
    ancestorStat = lstatSync(ancestor)
  } catch {
    fail(`Refusing RACEPACE_VERIFY_ROOT ${resolved}: cannot stat ancestor ${ancestor}`)
  }
  if (ancestorStat.isSymbolicLink()) {
    fail(`Refusing RACEPACE_VERIFY_ROOT ${resolved}: path involves symlink at ${ancestor}`)
  }
  let ancestorReal
  try {
    ancestorReal = realpathSync(ancestor)
  } catch {
    fail(`Refusing RACEPACE_VERIFY_ROOT ${resolved}: cannot realpath ancestor ${ancestor}`)
  }
  if (ancestorReal !== ancestor) {
    fail(
      `Refusing RACEPACE_VERIFY_ROOT ${resolved}: canonical path ${ancestorReal} differs from resolved path ${ancestor}`
    )
  }
  const suffix = relative(ancestor, resolved)
  const canonical = suffix ? resolve(ancestorReal, suffix) : ancestorReal
  if (canonical !== resolved) {
    fail(
      `Refusing RACEPACE_VERIFY_ROOT ${resolved}: canonical path ${canonical} differs from resolved path`
    )
  }
  if (existsSync(canonical)) {
    let st
    try {
      st = lstatSync(canonical)
    } catch {
      fail(`Refusing RACEPACE_VERIFY_ROOT ${canonical}: cannot lstat`)
    }
    if (st.isSymbolicLink()) {
      fail(`Refusing RACEPACE_VERIFY_ROOT ${canonical}: path is a symlink`)
    }
    let real
    try {
      real = realpathSync(canonical)
    } catch {
      fail(`Refusing RACEPACE_VERIFY_ROOT ${canonical}: cannot realpath`)
    }
    if (real !== canonical) {
      fail(
        `Refusing RACEPACE_VERIFY_ROOT ${canonical}: canonical path ${real} differs from resolved path`
      )
    }
  }
  return canonical
}
const VERIFY_ROOT = resolveVerifyRoot(process.env.RACEPACE_VERIFY_ROOT || join(OUT, 'verify-root'))

const alive = (pid) => {
  try { process.kill(pid, 0); return true } catch { return false }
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
const portFree = (port) => new Promise((resolveFree) => {
  const server = createServer()
  server.once('error', () => resolveFree(false))
  server.listen(port, '127.0.0.1', () => server.close(() => resolveFree(true)))
})
const pickPort = async (start) => {
  for (let port = start; port < start + 80; port++) {
    // Never use CI's race-api publish port.
    if (port === 15050) continue
    if (await portFree(port)) return port
  }
  fail(`No free port near ${start}`)
}
const isolatedEnv = (extra = {}) => {
  const env = {
    ...process.env,
    RACEPACE_VERIFY_ROOT: VERIFY_ROOT,
    ...extra
  }
  if (!Object.hasOwn(extra, 'RACEPACE_RUN_ID')) delete env.RACEPACE_RUN_ID
  if (!Object.hasOwn(extra, 'RACEPACE_EVIDENCE')) delete env.RACEPACE_EVIDENCE
  return env
}
const run = (argv, env = {}) => spawnSync(process.execPath, [CONTROL, ...argv], {
  encoding: 'utf8',
  env: isolatedEnv(env)
})
const write = (name, text) => {
  mkdirSync(OUT, { recursive: true })
  writeFileSync(join(OUT, name), text)
}
const hasOwnedMarker = (root) => existsSync(join(root, OWNED_MARKER))
/** Create root only when it does not exist; write marker only into a dir we just created. */
const createOwnedRoot = (root) => {
  if (existsSync(root)) {
    fail(
      `Refusing to adopt existing RACEPACE_VERIFY_ROOT ${root}: missing ${OWNED_MARKER} (only delete roots this script created)`
    )
  }
  mkdirSync(root, { recursive: true })
  writeFileSync(join(root, OWNED_MARKER), 'prove-cleanup-locks\n')
}
const assertOwnedRoot = (root) => {
  if (!existsSync(root)) return
  if (lstatSync(root).isSymbolicLink()) {
    fail(`Refusing RACEPACE_VERIFY_ROOT ${root}: path is a symlink`)
  }
  const real = realpathSync(root)
  if (real !== root) {
    fail(`Refusing RACEPACE_VERIFY_ROOT ${root}: canonical path ${real} differs from resolved path`)
  }
  if (!hasOwnedMarker(root)) {
    fail(
      `Refusing to delete RACEPACE_VERIFY_ROOT ${root}: missing ${OWNED_MARKER} (only delete roots this script created)`
    )
  }
}
const resetOwnRoot = () => {
  if (existsSync(VERIFY_ROOT)) {
    assertOwnedRoot(VERIFY_ROOT)
    rmSync(VERIFY_ROOT, { recursive: true, force: true })
  }
  createOwnedRoot(VERIFY_ROOT)
}
const ensureOwnRoot = () => {
  if (existsSync(VERIFY_ROOT)) {
    assertOwnedRoot(VERIFY_ROOT)
    return
  }
  createOwnedRoot(VERIFY_ROOT)
}
const seedRun = (id, pid) => {
  mkdirSync(join(VERIFY_ROOT, id, 'scratch'), { recursive: true })
  mkdirSync(join(VERIFY_ROOT, id, 'evidence'), { recursive: true })
  writeFileSync(join(VERIFY_ROOT, id, 'scratch', 'state.json'), `${JSON.stringify({
    runId: id,
    repo: '/tmp/not-this-checkout',
    launchPid: null,
    depsPid: null,
    apiPid: pid,
    webPid: null,
    browserPid: null,
    socketPath: '/tmp/none.sock'
  }, null, 2)}\n`)
}
const listListenerPids = async (ports) => {
  const found = []
  for (const port of ports) {
    const result = spawnSync('bash', ['-lc', `ss -ltnp 2>/dev/null | awk -v p=":${port}" '$4 ~ p {print}'`], { encoding: 'utf8' })
    const text = `${result.stdout || ''}${result.stderr || ''}`
    for (const match of text.matchAll(/pid=(\d+)/g)) found.push(Number(match[1]))
  }
  return [...new Set(found)]
}

const case2 = () => {
  resetOwnRoot()
  const a = spawn('sleep', ['120'], { detached: true, stdio: 'ignore' })
  const b = spawn('sleep', ['120'], { detached: true, stdio: 'ignore' })
  a.unref()
  b.unref()
  seedRun('run-a', a.pid)
  seedRun('run-b', b.pid)
  writeFileSync(join(VERIFY_ROOT, 'current'), 'run-b\n')
  const result = spawnSync(process.execPath, [CONTROL, 'cleanup'], { encoding: 'utf8', env: isolatedEnv() })
  const report = [
    `exit ${result.status}`,
    `stdout:\n${result.stdout}`,
    `stderr:\n${result.stderr}`,
    `A alive ${alive(a.pid)}`,
    `B alive ${alive(b.pid)}`
  ].join('\n')
  write('case2.txt', `${report}\n`)
  const aAlive = alive(a.pid)
  const bAlive = alive(b.pid)
  try { process.kill(a.pid, 'SIGTERM') } catch {}
  try { process.kill(b.pid, 'SIGTERM') } catch {}
  if (result.status === 0) fail('case 2: cleanup without RUN_ID exited 0 with two active runs')
  if (!/run-a/.test(result.stderr) || !/run-b/.test(result.stderr)) {
    fail(`case 2: refusal did not list both run ids\n${result.stderr}`)
  }
  if (!aAlive || !bAlive) fail('case 2: cleanup killed a run while refusing')
  console.log('PASS case 2 cleanup without RUN_ID refused two active runs')
}

const case3 = async () => {
  resetOwnRoot()
  const n = 8
  const starts = []
  for (let i = 1; i <= n; i++) {
    const evidence = join(OUT, 'case3', `run-${i}`)
    mkdirSync(evidence, { recursive: true })
    starts.push(run(['browser', 'text', '--live'], {
      RACEPACE_RUN_ID: `race-${i}`,
      RACEPACE_EVIDENCE: evidence
    }))
  }
  if (starts.some((item) => item.status !== 0)) {
    fail(`case 3: live browser start failed\n${starts.map((item) => item.stderr).join('\n')}`)
  }
  for (let round = 1; round <= 5; round++) {
    const children = []
    for (let i = 1; i <= n; i++) {
      children.push(spawn(process.execPath, [CONTROL, 'browser', 'text', '--live'], {
        env: isolatedEnv({
          RACEPACE_RUN_ID: `race-${i}`,
          RACEPACE_EVIDENCE: join(OUT, 'case3', `run-${i}`)
        }),
        stdio: 'ignore'
      }))
    }
    await Promise.all(children.map((child) => new Promise((resolve) => child.on('exit', resolve))))
    const entries = JSON.parse(readFileSync(join(VERIFY_ROOT, 'live-browsers.json'), 'utf8'))
    write(`case3-round-${round}.json`, `${JSON.stringify(entries, null, 2)}\n`)
    if (entries.length !== n) fail(`case 3: round ${round} kept ${entries.length} of ${n} registry entries`)
  }
  const hammers = []
  for (let i = 1; i <= 20; i++) {
    hammers.push(spawn('flock', [
      '-x', join(VERIFY_ROOT, 'live-browsers.lock'),
      process.execPath, CONTROL, '--registry-update',
      JSON.stringify({ action: 'remember', pid: 1000 + i, evidence: `/tmp/hammer-${i}`, runId: `hammer-${i}` })
    ], {
      stdio: 'ignore',
      env: isolatedEnv()
    }))
  }
  await Promise.all(hammers.map((child) => new Promise((resolve) => child.on('exit', resolve))))
  const after = JSON.parse(readFileSync(join(VERIFY_ROOT, 'live-browsers.json'), 'utf8'))
  write('case3-after-hammer.json', `${JSON.stringify(after, null, 2)}\n`)
  const hammerIds = after.filter((entry) => String(entry.runId || '').startsWith('hammer-'))
  if (hammerIds.length !== 20) fail(`case 3: locked hammer kept ${hammerIds.length} of 20 entries`)
  for (let i = 1; i <= n; i++) {
    run(['cleanup'], {
      RACEPACE_RUN_ID: `race-${i}`,
      RACEPACE_EVIDENCE: join(OUT, 'case3', `run-${i}`)
    })
  }
  console.log('PASS case 3 concurrent registry writes kept every entry')
}

const waitForStatePid = async (id, key, timeoutMs, label) => {
  const path = join(VERIFY_ROOT, id, 'scratch', 'state.json')
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    if (existsSync(path)) {
      const state = JSON.parse(readFileSync(path, 'utf8'))
      if (state[key]) return state
    }
    await delay(200)
  }
  fail(`${label}: ${id} never recorded ${key}`)
}

const case1 = async () => {
  resetOwnRoot()
  const partialApi = await pickPort(16052)
  const partialWeb = await pickPort(16175)
  const portAApi = await pickPort(16060)
  const portAWeb = await pickPort(16180)
  const portBApi = await pickPort(16070)
  const portBWeb = await pickPort(16190)

  const partial = spawn(process.execPath, [CONTROL, 'launch'], {
    env: isolatedEnv({
      RACEPACE_RUN_ID: 'prove-partial',
      RACEPACE_EVIDENCE: join(VERIFY_ROOT, 'prove-partial', 'evidence'),
      RACEPACE_API_PORT: String(partialApi),
      RACEPACE_WEB_PORT: String(partialWeb)
    }),
    stdio: 'ignore'
  })
  const partialState = await waitForStatePid('prove-partial', 'apiPid', 30000, 'case 1')
  try { process.kill(partial.pid, 'SIGTERM') } catch {}
  await delay(300)
  if (!alive(partialState.apiPid)) fail('case 1: partial launch API died before cleanup')
  const cleanupPartial = run(['cleanup'], { RACEPACE_RUN_ID: 'prove-partial' })
  write('case1-cleanup-partial.txt', `${cleanupPartial.stdout}\n${cleanupPartial.stderr}\nexit ${cleanupPartial.status}\n`)
  await delay(400)
  if (alive(partialState.apiPid)) fail('case 1: cleanup left the partial launch API alive')

  const launchA = run(['launch'], {
    RACEPACE_RUN_ID: 'prove-a',
    RACEPACE_EVIDENCE: join(VERIFY_ROOT, 'prove-a', 'evidence'),
    RACEPACE_API_PORT: String(portAApi),
    RACEPACE_WEB_PORT: String(portAWeb)
  })
  write('case1-launch-a.txt', `${launchA.stdout}\n${launchA.stderr}\nexit ${launchA.status}\n`)
  if (launchA.status !== 0) fail(`case 1: launch A failed\n${launchA.stderr}`)

  const started = Date.now()
  const launchB = run(['launch'], {
    RACEPACE_RUN_ID: 'prove-b',
    RACEPACE_EVIDENCE: join(VERIFY_ROOT, 'prove-b', 'evidence'),
    RACEPACE_API_PORT: String(portBApi),
    RACEPACE_WEB_PORT: String(portBWeb)
  })
  const elapsed = Date.now() - started
  write('case1-launch-b.txt', `${launchB.stdout}\n${launchB.stderr}\nexit ${launchB.status}\nelapsed_ms ${elapsed}\n`)
  if (launchB.status === 0) fail('case 1: second launch in the same checkout succeeded')
  if (elapsed > 15000) fail(`case 1: second launch took ${elapsed}ms`)
  if (!/worktree/.test(`${launchB.stdout}\n${launchB.stderr}`)) {
    fail(`case 1: second launch did not name a worktree\n${launchB.stderr}`)
  }
  const cleanupB = run(['cleanup'], { RACEPACE_RUN_ID: 'prove-b' })
  write('case1-cleanup-b.txt', `${cleanupB.stdout}\n${cleanupB.stderr}\nexit ${cleanupB.status}\n`)

  const stateA = JSON.parse(readFileSync(join(VERIFY_ROOT, 'prove-a', 'scratch', 'state.json'), 'utf8'))
  if (!alive(stateA.apiPid) || !alive(stateA.webPid) || !alive(stateA.browserPid)) {
    fail('case 1: cleanup of B stopped run A')
  }
  let bHealth = 'down'
  try {
    const response = await fetch(`http://127.0.0.1:${portBApi}/health`, { signal: AbortSignal.timeout(1000) })
    bHealth = `${response.status}`
  } catch {}
  if (bHealth !== 'down') fail(`case 1: orphan API still answered on ${portBApi} (${bHealth})`)

  const cleanupA = run(['cleanup'], { RACEPACE_RUN_ID: 'prove-a' })
  write('case1-cleanup-a.txt', `${cleanupA.stdout}\n${cleanupA.stderr}\nexit ${cleanupA.status}\n`)
  if (alive(stateA.apiPid) || alive(stateA.webPid) || alive(stateA.browserPid)) {
    fail('case 1: cleanup A left processes alive')
  }
  console.log('PASS case 1 second launch failed fast and cleanup left no orphans')
}

const case4 = async () => {
  resetOwnRoot()
  const portAApi = await pickPort(16200)
  const portAWeb = await pickPort(16210)
  const portBApi = await pickPort(16220)
  const portBWeb = await pickPort(16230)
  const before = Date.now()
  const childA = spawn(process.execPath, [CONTROL, 'launch'], {
    env: isolatedEnv({
      RACEPACE_RUN_ID: 'race-sim-a',
      RACEPACE_EVIDENCE: join(VERIFY_ROOT, 'race-sim-a', 'evidence'),
      RACEPACE_API_PORT: String(portAApi),
      RACEPACE_WEB_PORT: String(portAWeb)
    }),
    stdio: ['ignore', 'pipe', 'pipe']
  })
  const childB = spawn(process.execPath, [CONTROL, 'launch'], {
    env: isolatedEnv({
      RACEPACE_RUN_ID: 'race-sim-b',
      RACEPACE_EVIDENCE: join(VERIFY_ROOT, 'race-sim-b', 'evidence'),
      RACEPACE_API_PORT: String(portBApi),
      RACEPACE_WEB_PORT: String(portBWeb)
    }),
    stdio: ['ignore', 'pipe', 'pipe']
  })
  const collect = (child) => new Promise((resolve) => {
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk) => { stdout += chunk })
    child.stderr.on('data', (chunk) => { stderr += chunk })
    child.on('exit', (code) => resolve({ code, stdout, stderr }))
  })
  const [resultA, resultB] = await Promise.all([collect(childA), collect(childB)])
  const elapsed = Date.now() - before
  write('case4-launch-a.txt', `${resultA.stdout}\n${resultA.stderr}\nexit ${resultA.code}\n`)
  write('case4-launch-b.txt', `${resultB.stdout}\n${resultB.stderr}\nexit ${resultB.code}\nelapsed_ms ${elapsed}\n`)
  const ok = [resultA, resultB].filter((item) => item.code === 0)
  const bad = [resultA, resultB].filter((item) => item.code !== 0)
  if (ok.length !== 1 || bad.length !== 1) {
    fail(`case 4: expected exactly one Launch to succeed, got ok=${ok.length} fail=${bad.length}`)
  }
  if (!/worktree/.test(`${bad[0].stdout}\n${bad[0].stderr}`)) {
    fail(`case 4: loser did not name a worktree\n${bad[0].stderr}`)
  }
  const winnerId = /READY run (race-sim-[ab])/.exec(ok[0].stdout)?.[1]
  if (!winnerId) fail('case 4: winner did not print READY')
  const loserId = winnerId === 'race-sim-a' ? 'race-sim-b' : 'race-sim-a'
  const winnerState = JSON.parse(readFileSync(join(VERIFY_ROOT, winnerId, 'scratch', 'state.json'), 'utf8'))
  if (!alive(winnerState.apiPid) || !alive(winnerState.webPid) || !alive(winnerState.browserPid)) {
    fail('case 4: winner stack processes are not alive')
  }
  const loserStatePath = join(VERIFY_ROOT, loserId, 'scratch', 'state.json')
  if (existsSync(loserStatePath)) {
    const loserState = JSON.parse(readFileSync(loserStatePath, 'utf8'))
    for (const pid of [loserState.apiPid, loserState.webPid, loserState.browserPid].filter(Boolean)) {
      if (alive(pid)) fail(`case 4: loser left orphan pid ${pid}`)
    }
  }
  const orphanPorts = [portAApi, portAWeb, portBApi, portBWeb].filter((port) => (
    port !== winnerState.apiPort && port !== winnerState.webPort
  ))
  for (const port of orphanPorts) {
    let health = 'down'
    try {
      const response = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(500) })
      health = `${response.status}`
    } catch {}
    if (health !== 'down') fail(`case 4: orphan still answering on ${port}`)
  }
  const cleanupWinner = run(['cleanup'], { RACEPACE_RUN_ID: winnerId })
  write('case4-cleanup-winner.txt', `${cleanupWinner.stdout}\n${cleanupWinner.stderr}\nexit ${cleanupWinner.status}\n`)
  run(['cleanup'], { RACEPACE_RUN_ID: loserId })
  if (alive(winnerState.apiPid) || alive(winnerState.webPid) || alive(winnerState.browserPid)) {
    fail('case 4: cleanup left winner processes alive')
  }
  console.log('PASS case 4 simultaneous launches: exactly one proceeded, no orphans')
}

const case5 = async () => {
  resetOwnRoot()
  const depsArgv = JSON.stringify([
    process.execPath,
    '-e',
    "const {spawn}=require('node:child_process'); const c=spawn('sleep',['120'],{stdio:'ignore'}); setInterval(()=>{}, 1e9)"
  ])
  const child = spawn(process.execPath, [CONTROL, 'launch'], {
    env: isolatedEnv({
      RACEPACE_RUN_ID: 'prove-deps-kill',
      RACEPACE_EVIDENCE: join(VERIFY_ROOT, 'prove-deps-kill', 'evidence'),
      RACEPACE_DEPS_ARGV: depsArgv
    }),
    stdio: 'ignore'
  })
  const state = await waitForStatePid('prove-deps-kill', 'depsPid', 15000, 'case 5')
  const depsPid = state.depsPid
  let childPid = null
  for (let i = 0; i < 25; i++) {
    const kids = listDescendants(depsPid)
    if (kids.length) {
      childPid = kids[0]
      break
    }
    await delay(100)
  }
  if (!childPid) fail('case 5: deps process never spawned a child')
  try { process.kill(child.pid, 'SIGKILL') } catch {}
  await delay(400)
  if (alive(child.pid)) fail('case 5: launch still alive after SIGKILL')
  if (!alive(depsPid)) fail('case 5: depsPid died with launch before cleanup')
  if (!alive(childPid)) fail('case 5: deps child died with launch before cleanup')
  const cleanup = run(['cleanup'], { RACEPACE_RUN_ID: 'prove-deps-kill' })
  write('case5-cleanup.txt', `${cleanup.stdout}\n${cleanup.stderr}\nexit ${cleanup.status}\ndepsPid ${depsPid}\nchildPid ${childPid}\n`)
  await delay(500)
  if (alive(depsPid) || alive(childPid)) {
    for (const pid of [depsPid, childPid, ...listDescendants(depsPid)]) {
      try { process.kill(pid, 'SIGKILL') } catch {}
    }
    fail('case 5: cleanup left deps process tree alive')
  }
  if (cleanup.status !== 0) fail(`case 5: cleanup exited ${cleanup.status}\n${cleanup.stderr}`)
  console.log('PASS case 5 SIGKILL during deps: cleanup kills npm process tree')
}

const refuseProveWithRoot = (rootPath, caseOut) => {
  mkdirSync(caseOut, { recursive: true })
  return spawnSync(process.execPath, [THIS_SCRIPT, 'case2'], {
    encoding: 'utf8',
    env: {
      ...process.env,
      RACEPACE_VERIFY_ROOT: rootPath,
      RACEPACE_PROVE_OUT: caseOut
    }
  })
}
const expectRefuse = (label, result, foreignPath, sentinelName = 'keep-me.txt') => {
  const text = `${result.stdout}\n${result.stderr}`
  write(`case6-${label}.txt`, `root ${foreignPath}\nexit ${result.status}\nstdout:\n${result.stdout}\nstderr:\n${result.stderr}\n`)
  if (result.status === 0) fail(`case 6 (${label}): prove accepted a foreign RACEPACE_VERIFY_ROOT`)
  if (result.status !== 1) fail(`case 6 (${label}): expected exit 1, got ${result.status}`)
  if (!/Refusing/.test(text)) fail(`case 6 (${label}): refusal message missing\n${result.stderr}`)
  if (foreignPath && sentinelName && !existsSync(join(resolve(foreignPath), sentinelName))) {
    fail(`case 6 (${label}): sentinel was deleted under ${resolve(foreignPath)}`)
  }
}

const case6 = () => {
  const base = join(OUT, 'case6-foreign')
  rmSync(base, { recursive: true, force: true })
  mkdirSync(base, { recursive: true })

  const foreign = join(base, 'foreign')
  mkdirSync(foreign, { recursive: true })
  writeFileSync(join(foreign, 'keep-me.txt'), 'do not delete\n')

  // Plain foreign directory without marker.
  expectRefuse(
    'plain',
    refuseProveWithRoot(foreign, join(OUT, 'case6-out-plain')),
    foreign
  )

  // Traversal: nonexistent/../foreign must not wipe foreign or create-via-mkdir tricks.
  const traversal = `${base}/nonexistent/../foreign`
  expectRefuse(
    'traversal',
    refuseProveWithRoot(traversal, join(OUT, 'case6-out-traversal')),
    foreign
  )
  if (existsSync(join(base, 'nonexistent'))) {
    fail('case 6 (traversal): created nonexistent/ side-effect directory')
  }
  if (hasOwnedMarker(foreign)) {
    fail('case 6 (traversal): wrote ownership marker into foreign directory')
  }

  // Dot segment and trailing slash normalize to the same foreign path.
  expectRefuse(
    'dot-segment',
    refuseProveWithRoot(`${foreign}/./`, join(OUT, 'case6-out-dot')),
    foreign
  )
  expectRefuse(
    'trailing-slash',
    refuseProveWithRoot(`${foreign}/`, join(OUT, 'case6-out-slash')),
    foreign
  )

  // Symlink to a marked directory must still be refused.
  const marked = join(base, 'marked-owned')
  mkdirSync(marked, { recursive: true })
  writeFileSync(join(marked, OWNED_MARKER), 'prove-cleanup-locks\n')
  writeFileSync(join(marked, 'keep-me.txt'), 'marked sentinel\n')
  const link = join(base, 'link-to-marked')
  symlinkSync(marked, link)
  expectRefuse(
    'symlink',
    refuseProveWithRoot(link, join(OUT, 'case6-out-symlink')),
    marked
  )
  if (!existsSync(join(marked, 'keep-me.txt')) || !hasOwnedMarker(marked)) {
    fail('case 6 (symlink): marked target was damaged')
  }

  rmSync(base, { recursive: true, force: true })
  console.log('PASS case 6 refused foreign VERIFY_ROOT (plain, traversal, ./, slash, symlink)')
}

const only = process.argv[2] || 'all'
mkdirSync(OUT, { recursive: true })
write('verify-root.txt', `${VERIFY_ROOT}\n`)
if (only !== 'case6') ensureOwnRoot()
if (only === 'case2' || only === 'all') case2()
if (only === 'case3' || only === 'all') await case3()
if (only === 'case1' || only === 'all') await case1()
if (only === 'case4' || only === 'all') await case4()
if (only === 'case5' || only === 'all') await case5()
if (only === 'case6' || only === 'all') case6()
console.log('PASS prove-cleanup-locks')
