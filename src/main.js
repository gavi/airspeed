import { gates, qualified, gateTime, directions } from './course.js'
import { Race, rivalAt } from './race.js'
import { lobby } from './lobby.js'
import { renderer } from './renderer.js'
import { Flight, finish, rings, height, climbSpeed } from './dynamics.js'
import { trail, gorge, ledge, gateMesh, shore } from './valley.js'
import { pilot, birds, slipstream, parachute } from './pilot.js'
import {
  Mesh,
  add,
  mul,
  shift,
  norm,
  sub,
  lerp,
  up,
  side,
  forward,
  smooth,
  clamp,
  mix,
  sin,
  cos,
} from './mesh.js'
const $ = (id) => document.getElementById(id)
let gfx,
  f = new Flight(true),
  mode = 'home',
  world,
  cliff,
  hoops,
  body,
  buffer
let island,
  scenic = false,
  firstPerson = false
let input = {},
  touch = null,
  clock = 0,
  acc = 0,
  previous = 0,
  lastDraw = 0,
  ready = false,
  dirty = true
let sound,
  volume,
  air,
  muted = false
const phone =
  matchMedia('(pointer:coarse)').matches ||
  navigator.maxTouchPoints > 0 ||
  new URLSearchParams(location.search).has('mobile')
function initSound() {
  if (!window.AudioContext || muted) return
  if (sound) {
    sound.resume().catch(() => {})
    return
  }
  sound = new AudioContext()
  const noise = sound.createBuffer(2, sound.sampleRate * 3, sound.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = noise.getChannelData(ch)
    let val = 0
    for (let i = 0; i < d.length; i++) d[i] = val = 0.76 * val + 0.24 * (Math.random() * 2 - 1)
  }
  const stream = sound.createBufferSource()
  stream.buffer = noise
  stream.loop = true
  air = sound.createBiquadFilter()
  air.type = 'lowpass'
  air.frequency.value = 240
  volume = sound.createGain()
  volume.gain.value = 0
  stream.connect(air).connect(volume).connect(sound.destination)
  stream.start()
}
function wind() {
  if (!sound) return
  const v = f.v / 48,
    now = sound.currentTime
  const loud = mode === 'flight' && !muted
  volume.gain.setTargetAtTime(loud ? (0.095 + 0.49 * v * v) * (0.96 + 0.04 * sin(clock * 6)) : 0, now, 0.11)
  air.frequency.setTargetAtTime(140 + v * v * 1140 + 120 * Math.abs(f.bank), now, 0.18)
}
function chirp() {
  if (!sound || muted) return
  const osc = sound.createOscillator(),
    gain = sound.createGain(),
    now = sound.currentTime
  osc.frequency.setValueAtTime(475, now)
  osc.frequency.exponentialRampToValueAtTime(850, now + 0.119)
  gain.gain.setValueAtTime(0.056, now)
  gain.gain.exponentialRampToValueAtTime(0.00001, now + 0.37)
  osc.connect(gain).connect(sound.destination)
  osc.start()
  osc.stop(now + 0.37)
}
function camera(f) {
  const wide = innerWidth / innerHeight
  const portrait = clamp((1.18 - wide) * 1.65)
  const level = smooth(f.time / 1.68)
  const start = [
    race.live ? 0 : -1.48 + 0.88 * portrait + 0.078 * sin(clock * 0.34),
    height + 1.99,
    race.live
      ? Math.max(3.05, 1.75 / (wide * Math.tan((0.932 + portrait * 0.39) * 0.5)))
      : 2.56 + 0.56 * portrait,
  ]
  const target = [
    race.live ? 0 : -1.25 + 0.036 * sin(clock * 0.31) + 0.96 * portrait,
    height + 1.14 - (race.live ? 0 : 1.1 * portrait),
    -0.32,
  ]
  const initial = norm(sub(target, start))
  const heading = f.yaw
  // Let the horizon cross the centre of the frame as the flight path levels out.
  const flare = smooth((0.32 - f.gamma) / 0.43) * level
  const pitch = mix(
    clamp(f.gamma * 0.83 + 0.105 - flare * 0.1, -0.34, 1.31),
    0.145 + 0.04 * f.pitch,
    f.canopy,
  )
  const rocket = norm(shift(mul(forward(heading), cos(pitch)), up, -sin(pitch)))
  const look = norm(lerp(initial, rocket, level))
  const above = norm(shift(mul(up, cos(pitch)), forward(heading), sin(pitch)))
  const pull = smooth(f.opening / 1.35)
  const distance = mix(3.4 + f.v * 0.022 + 1.67 * portrait, 10.8 + 2.7 * portrait, pull)
  // Carry the starting viewpoint off the lip at the same speed as the pilot.
  const eye = lerp(
    [start[0], start[1], start[2] - f.s],
    shift(shift([f.x, f.y, -f.s], rocket, -distance), above, mix(0.884 + 0.14 * portrait, 1.94, pull)),
    level,
  )
  eye[1] = Math.max(eye[1], eye[2] > -0.5 ? height + 0.34 : 1.2)
  const vertical = norm(shift(above, side(heading), f.bank * 0.37))
  if (firstPerson && mode === 'flight' && race.phase !== 'countdown') {
    return {
      eye: [f.x, f.y + 0.6, -f.s - 0.49],
      look: rocket,
      up: norm(shift(above, side(heading), 0.52 * f.bank)),
      speed: f.v * 0.43,
      time: clock,
      fov: 1.26 + portrait * 0.28,
      palm: [0, 0, 0, 0],
    }
  }
  return {
    eye,
    look,
    up: norm(lerp(up, vertical, level)),
    time: clock,
    speed: level * f.v * 0.44,
    fov: mix(
      0.932 + portrait * 0.39,
      mix(1.08 + f.v * 0.0035 + portrait * 0.27, 0.89 + portrait * 0.48, pull),
      level,
    ),
    palm: [f.x, -f.s, 0, f.end === 'Splashdown' ? 0.32 : 0],
  }
}

let trails = [],
  passWorld,
  second,
  otherBuffer,
  feedback = '',
  until = 0,
  stall,
  opposite
const race = new Race({
  change: roomState,
  start: (host) => {
    opposite = new Flight(true)
    opposite.x = host ? 1 : -1
    go(true, false, host ? -1 : 1)
  },
})
const room = lobby(race, initSound)
const intro = $('description').innerHTML
const logo = $('label').innerHTML
const pauseIcon = $('pause').innerHTML
const cross =
  '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M5 5L19 19M5 19L19 5"/></svg>'
const ticks = gates.map(() => $('ticks').appendChild(document.createElement('i')))
function loadCourse(pass) {
  if (passWorld === pass) return
  if (world) for (const obj of [world, ...hoops, ...trails]) gfx.free(obj)
  world = gfx.upload(gorge(gfx.mobile, pass))
  hoops = (pass ? gates : rings).map((_, i) => gfx.upload(gateMesh(i, gfx.mobile, pass)))
  trails = pass ? gates.map((_, i) => gfx.upload(trail(i, gfx.mobile))) : []
  passWorld = pass
}
function turquoise(mesh) {
  const v = mesh.data
  for (let i = 6; i < mesh.n; i += 12) {
    if (v[i] > 0.74 && v[i] > 1.55 * v[i + 1] && v[i + 2] < 0.24) {
      v[i] = 0.04
      v[i + 1] = 0.9
      v[i + 2] = 0.86
    }
  }
}
function draw() {
  const rival = race.live
    ? rivalAt(race.history, (performance.now() - race.startAt) / 1000) || opposite
    : null
  const watching = !!(rival && f.end)
  const subject = watching ? rival : f
  const pose = pilot(body, subject, clock)
  if (subject.spread > 0.7) slipstream(body, subject, pose)
  if (subject.deployed) parachute(body, subject, clock, pose)
  if (watching) turquoise(body)
  if (subject.s < 175) birds(body, clock)
  buffer = gfx.upload(body, buffer)
  const objects = [world, island],
    near = [buffer]
  if (!firstPerson || mode !== 'flight' || race.phase === 'countdown') objects.unshift(buffer)
  if (rival && !rival.end && !watching) {
    const distance = Math.hypot(rival.s - f.s, rival.y - f.y, rival.x - f.x)
    if (distance > 0.8 && distance < 200 && rival.s > f.s - 15) {
      const otherPose = pilot(second, rival, clock)
      if (rival.deployed) parachute(second, rival, clock, otherPose)
      turquoise(second)
      otherBuffer = gfx.upload(second, otherBuffer)
      objects.push(otherBuffer)
      near.push(otherBuffer)
    }
  }
  if (subject.s > 1080) near.push(island)
  if (subject.s < 22) {
    objects.push(cliff)
    near.push(cliff)
  }
  if (mode !== 'home' && !scenic) {
    const next = watching ? gates.filter((g) => g[0] <= subject.s).length : f.next
    for (let i = next; i < Math.min(hoops.length, next + 2); i++) {
      objects.push(hoops[i])
      if (trails[i]) objects.push(trails[i])
    }
  }
  gfx.draw(camera(subject), objects, near)
}
const arrows = {
  ahead: 'M21 36V6M8 19L21 6L34 19',
  right: 'M7 36V25Q7 14 18 14H36M25 3L36 14L25 25',
  left: 'M35 36V25Q35 14 24 14H6M17 3L6 14L17 25',
}
function text(id, value) {
  if ($(id).textContent !== value) $(id).textContent = value
}
function guide(pilot) {
  const d = directions(f),
    other = race.opponent
  const countdown = race.phase === 'countdown'
  const watching = f.end && race.live
  // Estimate both positions at the same race time so packet latency
  // doesn't put both pilots in the lead when they're side by side.
  const gap = other ? rivalAt(race.history, f.time).s - f.s : 0
  const delta = Math.abs(gap) < 1.5 ? 0 : Math.round(gap)
  $('ticks').hidden = !!watching
  text(
    'count',
    countdown ? String(Math.max(1, Math.min(3, Math.ceil((race.startAt - performance.now()) / 1000)))) : '',
  )
  text('timer', pilot.time.toFixed(1) + ' s')
  text('tally', pilot.gates + ' / 9')
  text(
    'rival',
    !race.live
      ? ''
      : watching
        ? 'Watching rival'
        : other?.end
          ? other.end === 'Landed'
            ? 'Rival landed'
            : 'Rival crashed'
          : !other
            ? 'Rival ready'
            : 'Rival · ' +
              other.gates +
              '/9 · ' +
              (delta ? Math.abs(delta) + ' m ' + (delta > 0 ? 'ahead' : 'back') : 'Even'),
  )
  for (let i = 0; i < ticks.length; i++)
    ticks[i].className = f.hits[i] === undefined ? '' : f.hits[i] ? 'hit' : 'miss'
  $('nav').hidden = !!watching || countdown
  text('turn', d.label)
  $('arrow').setAttribute('d', arrows[d.arrow])
  text('next', (f.next < 9 ? 'Gate ' + (f.next + 1) : 'Island') + ' · ' + d.distance + ' m')
  text(
    'notice',
    watching
      ? (f.end === 'Landed' ? 'Touchdown' : 'Flight ended') + ' · ' + f.gates + '/9'
      : f.time < until
        ? feedback
        : '',
  )
  const instruction =
    d.urgent && f.s < 833 ? (phone ? 'Tap Climb for the ridge' : 'Climb over the ridge · F') : d.advice
  text(
    'advice',
    watching ? 'Waiting for your rival to finish' : countdown ? 'You fly in orange' : instruction,
  )
  $('advice').classList.toggle('urgent', d.urgent && !watching)
  $('climb').classList.toggle('urgent', d.urgent && f.s < 833)
  $('deploy').classList.toggle('urgent', d.urgent && f.s >= 833)
  $('actions').hidden = !!watching || f.deployed || countdown
}
function hud(f) {
  const clearance = f.clearance
  $('velocity').textContent = Math.round(f.v * 3.6)
  $('clearance').textContent = Math.round(clearance)
  const rate = f.verticalSpeed
  const arrow = rate > 0.05 ? '↑ ' : rate < -0.05 ? '↓ ' : ''
  $('rate').textContent = arrow + Math.abs(rate).toFixed(1) + ' m/s'
  $('rate').classList.toggle('rising', rate > 0.05)
  $('actions').hidden = f.deployed
  $('climb').setAttribute('aria-pressed', String(f.assisted))
  $('climb').setAttribute('aria-label', f.assisted ? 'Cancel climb' : 'Climb')
  $('climbText').textContent = f.assisted ? 'Cancel' : 'Climb'

  $('deploy').classList.toggle('urgent', !f.deployed && f.s > 1000)
  $('strip').hidden = scenic || f.pass
  $('course').hidden = !f.pass
  if (f.pass) return guide(f)
  $('climb').classList.remove('urgent')
  $('advice').classList.remove('urgent')
  $('progress').style.width = Math.min(100, (100 * f.s) / finish) + '%'
  $('gates').textContent = f.gates + ' / ' + rings.length
  $('range').textContent = Math.round(Math.max(finish - f.s, 0)) + ' m'
  const ring = rings[f.next]
  let cue = ''
  if (f.deployed && f.opening < 1.65) cue = 'Opening chute'
  else if (f.deployed && f.opening < 5.1)
    cue = phone ? 'Drag to turn · Pull down to brake' : '← →  Steer     ↓  Brake'
  else if (f.deployed && f.s > 1130 && clearance < 14) cue = '↓  Brake for landing'
  else if (!f.deployed && f.s >= 1000) cue = 'Open your parachute'
  else if (f.climbQueued) cue = 'Climb starts at ' + climbSpeed + ' km/h'
  else if (f.pullTime > 0 && rate < 0) cue = Math.abs(f.bank) > 0.72 ? 'Ease the turn to climb' : 'Pulling up'
  else if (f.time > 2 && rate > 0.05 && !f.deployed) cue = ''
  else if (!f.deployed && f.pitch > 0.6 && f.time > 5 && f.v < 26) cue = 'Release to regain speed'
  else if (scenic) cue = ''
  else if (f.time < 2.2) cue = 'Free fall'
  else if (!f.deployed && clearance < 25 && f.s < finish - 30) cue = '↓  Pull up'
  else if (ring && ring[0] - f.s < 205) {
    const distance = ring[0] - f.s,
      offset = ring[1] - f.x - distance * Math.tan(f.yaw)
    if (Math.abs(offset) > ring[3] * 1.1) cue = offset < 0 ? '←  Bank left' : 'Bank right  →'
    else if (f.s > 180 && distance > 40) {
      const dy = ring[2] - f.y + distance * Math.tan(f.gamma)
      if (dy > ring[3]) cue = '↓  Pull up'
      if (dy < -ring[3]) cue = '↑  Dive'
    }
  }
  if ($('advice').textContent !== cue) $('advice').textContent = cue
}
function resetKeys() {
  input = {}
  touch = null
  $('stick').hidden = true
}

function visible(flying) {
  $('view').hidden = $('hud').hidden = $('pause').hidden = !flying
  document.body.classList.toggle('flying', flying)
}
function home() {
  resetKeys()
  mode = 'home'
  loadCourse(true)
  scenic = false
  f = new Flight(true)
  dirty = true
  visible(false)
  wind()
  $('title').textContent = 'Airspeed'
  $('label').innerHTML = logo
  $('description').innerHTML = intro
  $('launch').textContent = 'Valley run'
  $('multiplayer').hidden = $('other').hidden = false
  $('again').hidden = $('back').hidden = true
}
function roomState(phase, detail) {
  room.display(phase, detail)
  if (phase === 'solo') home()
  else if (!race.live) {
    mode = 'room'
    resetKeys()
    visible(false)
    wind()
  }
}
function go(pass = f.pass, free = scenic, x = 0) {
  if (!ready || mode === 'flight') return
  if (!race.live) initSound()
  if (mode !== 'pause') {
    loadCourse(pass)
    f = new Flight(pass)
    f.x = x
    scenic = free
    feedback = ''
    until = 0
  }
  mode = 'flight'
  acc = 0
  gfx.resolution.reset()
  previous = performance.now()
  lastDraw = previous
  resetKeys()
  $('pause').innerHTML = race.live ? cross : pauseIcon
  $('pause').setAttribute('aria-label', race.live ? 'Leave race' : 'Pause flight')
  hud(f)
  visible(true)
}
function panel(reason) {
  if (race.active) return
  mode = reason
  resetKeys()
  wind()
  visible(false)
  dirty = true
  const paused = mode === 'pause'
  const completed = qualified(f)
  const short = f.pass && f.end === 'Landed' && !completed
  $('label').textContent = paused
    ? 'NORTH SOUND'
    : completed
      ? 'VALLEY COMPLETE'
      : short
        ? '6 GATES REQUIRED'
        : 'FLIGHT REPORT'
  $('title').textContent = paused
    ? 'Paused'
    : short
      ? 'Too few'
      : f.end === 'Landed'
        ? 'Landed'
        : f.end === 'Rock strike'
          ? 'Impact'
          : f.end === 'Hard landing'
            ? 'Too fast'
            : 'Splash'
  let stats =
    Math.round(f.s) +
    ' m flown  ·  ' +
    (scenic
      ? Math.floor(f.time) + ' s in the air'
      : f.gates + ' of ' + f.route.length + (f.pass ? ' gates' : ' rings')) +
    '  ·  ' +
    Math.round(f.peak * 3.6) +
    ' km/h peak'
  if (completed)
    stats = gateTime(f).toFixed(2) + ' s  ·  ' + f.gates + '/9 gates  ·  ' + (9 - f.gates) * 3 + ' s penalty'
  else if (!paused && f.end === 'Hard landing') stats += ' · Open the chute earlier.'
  else if (!paused && f.pass && f.end === 'Rock strike')
    stats += f.s > 640 && f.s < 725 ? ' · Climb before the ridge.' : ' · Bank as the arrow turns.'
  $('description').textContent = stats
  $('launch').textContent = paused ? 'Resume' : 'Jump again'
  $('again').hidden = !paused
  $('other').hidden = $('multiplayer').hidden = true
  $('back').hidden = false
}
function advance(dt, now) {
  if (race.phase === 'countdown') return
  const roll = touch
    ? touch.dx
    : Number(!!(input.ArrowRight || input.KeyD)) - Number(!!(input.ArrowLeft || input.KeyA))
  const pitch = touch
    ? touch.dy
    : Number(!!(input.ArrowDown || input.KeyS)) - Number(!!(input.ArrowUp || input.KeyW))
  // Online runs follow the start clock even when a tab loses focus.
  acc = race.live ? Math.min(160, (now - race.startAt) / 1000) - f.time : acc + dt
  while (acc >= 1 / 120 && !f.end) {
    const next = f.next
    f.step(1 / 120, roll, pitch)
    if (!scenic && f.next !== next) {
      const hit = f.hits[next]
      if (hit) chirp()
      if (f.pass) {
        feedback = hit ? 'Gate ' + (next + 1) + ' ✓' : 'Missed  +3 s'
        $('notice').style.color = hit ? '#98ffe3' : '#ffd09a'
        until = f.time + 1.1
      } else if (hit)
        $('gates').animate(
          [
            { color: '#ff8c37', transform: 'scale(1.25)' },
            { color: '#fff', transform: 'scale(1)' },
          ],
          { duration: 480 },
        )
    }
    acc -= 1 / 120
  }
  if (race.live) {
    if (!f.end && now - race.startAt >= 160000) f.end = 'Timeout'
    race.update(f)
  } else if (f.end) panel('done')
}
function frame(now) {
  const dt = clamp((now - previous) / 1000, 0, 0.085)
  previous = now
  race.tick()
  if (mode === 'flight' || mode === 'home') clock += dt
  if (mode === 'flight') {
    advance(dt, performance.now())
    if (mode === 'flight') {
      hud((race.live && f.end && race.opponent) || f)
      wind()
    }
  }
  if (
    !document.hidden &&
    !gfx.busy &&
    (dirty || mode === 'flight' || (mode === 'home' && now - lastDraw > 32))
  ) {
    if (mode === 'flight') gfx.resolution.sample((now - lastDraw) / 1000)
    draw()
    dirty = false
    lastDraw = now
  }
  requestAnimationFrame(frame)
}
function deploy() {
  if (mode !== 'flight' || race.phase === 'countdown' || !f.deploy()) return
  if (sound && !muted) {
    const now = sound.currentTime
    const snap = sound.createOscillator(),
      gain = sound.createGain()
    snap.frequency.setValueAtTime(115, now + 0.45)
    snap.frequency.exponentialRampToValueAtTime(34, now + 1.2)
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.69)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.32)
    snap.connect(gain).connect(sound.destination)
    snap.start(now + 0.44)
    snap.stop(now + 1.35)
  }
}
async function boot() {
  gfx = await renderer($('screen'))
  loadCourse(true)
  cliff = gfx.upload(ledge(gfx.mobile))
  island = gfx.upload(shore(gfx.mobile))
  body = new Mesh(gfx.mobile)
  second = new Mesh(true)
  $('device').textContent = gfx.name
  if (phone) $('controls').textContent = 'Drag sideways to bank  ·  Up to dive  ·  Down to pull up'
  $('launch').disabled = $('multiplayer').disabled = false
  ready = true
  home()
  $('launch').onclick = () => go()
  $('practice').onclick = () => go(false, false)
  $('scenic').onclick = () => go(false, true)
  $('back').onclick = home
  if (room.invitation) race.state('menu')
  $('deploy').onclick = deploy
  $('climb').onclick = () => {
    if (mode === 'flight' && race.phase !== 'countdown') f.toggleClimb()
  }
  $('view').onclick = () => {
    firstPerson = !firstPerson
    $('view').setAttribute('aria-pressed', firstPerson)
  }
  $('chuteText').textContent = phone ? 'Chute' : 'Open chute  ·  P'
  $('again').onclick = () => {
    mode = 'done'
    go()
  }
  $('pause').onclick = () => (race.active ? race.leave() : panel('pause'))
  $('audio').onclick = () => {
    muted = !muted
    if (!muted) initSound()
    $('waves').setAttribute('d', muted ? 'M16 9l6 6m0-6l-6 6' : 'M16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14')
    wind()
  }
  addEventListener('keydown', (e) => {
    if (mode === 'room') return
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()
    if (e.repeat) return
    if (e.code === 'KeyF') $('climb').click()
    else if (e.code === 'KeyC' && mode === 'flight') $('view').click()
    else if (e.code === 'KeyP' || (e.code === 'Space' && mode === 'flight')) deploy()
    else if (e.code === 'Space') go()
    else if (e.code === 'Escape') {
      if (mode === 'flight') panel('pause')
      else if (mode === 'pause') go()
    } else if (e.code === 'KeyR' && !race.active) {
      mode = 'done'
      go()
    } else input[e.code] = true
  })
  addEventListener('keyup', (e) => delete input[e.code])
  addEventListener('resize', () => (dirty = true))

  function unfocus() {
    resetKeys()
    if (mode === 'flight' && !race.live) panel('pause')
  }
  addEventListener('blur', unfocus)
  addEventListener('pagehide', () => {
    if (race.active) race.leave()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      unfocus()
      stall = setInterval(() => {
        race.tick()
        if (mode === 'flight' && race.live) advance(0, performance.now())
      }, 200)
    } else {
      clearInterval(stall)
      dirty = true
    }
  })
  addEventListener('pointerdown', (e) => {
    if (mode !== 'flight' || f.end || e.target.closest('button') || touch) return
    touch = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }
    const stick = $('stick')
    stick.hidden = false
    stick.style.left = touch.x + 'px'
    stick.style.top = touch.y + 'px'
    stick.firstElementChild.style.transform = ''
  })
  addEventListener('pointermove', (e) => {
    if (e.pointerId !== touch?.id) return
    touch.dx = clamp((e.clientX - touch.x) / 63, -1, 1)
    touch.dy = clamp((e.clientY - touch.y) / 72, -1, 1)
    $('stick').firstElementChild.style.transform =
      'translate(' + touch.dx * 34 + 'px,' + touch.dy * 34 + 'px)'
  })
  for (let name of ['pointerup', 'pointercancel'])
    addEventListener(name, (e) => {
      if (e.pointerId === touch?.id) resetKeys()
    })
  previous = performance.now()
  requestAnimationFrame(frame)
}
boot().catch((err) => {
  console.error(err)
  $('failure').hidden = false
})
