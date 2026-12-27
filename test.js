import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Flight, center, floorAt, finish, rings } from './src/dynamics.js'
import { body } from './src/body.js'
import { pilot, parachute, flightPose } from './src/pilot.js'
import { Mesh, dot, forward, up, shift, sin, cos, mul, sub } from './src/mesh.js'
import { gorge, ledge, gateMesh, shore } from './src/valley.js'
const run = (steer = () => 0, pitch = 0, seconds = 60) => {
  const f = new Flight()
  for (let i = 0; i < seconds * 120 && !f.end; i++) f.step(1 / 120, steer(f), pitch)
  return f
}
test('the exit accelerates and the suit opens gradually', () => {
  assert.equal(run(undefined, 0, 0.5).spread, 0)
  assert.ok(run(undefined, 0, 1.5).spread > 0)
  const f = run(undefined, 0, 6)
  assert.equal(f.spread, 1)
  assert.ok(f.v > 35 && f.y < 450)
})
test('the gorge punishes an unbanked line, and the water stops a steep dive', () => {
  const f = run()
  assert.equal(f.end, 'Rock strike')
  assert.ok(f.s > 650 && f.s < 810)
  const sea = Object.assign(new Flight(), { s: 935, y: 5, v: 43, time: 28, gamma: 0.9 })
  for (let i = 0; i < 100; i++) sea.step(1 / 120)
  assert.equal(sea.end, 'Splashdown')
})
function followValley(f) {
  const x = f.s > 1060 ? 24 : center(f.s + 120)
  return Math.max(-1, Math.min(1, 1.81 * (Math.atan2(x - f.x, 120) - f.yaw) - 0.29 * f.bank))
}
test('all rings can be flown in order before a safe landing', () => {
  const f = run((f) => {
    if (f.s > 1030) f.deploy()
    return followValley(f)
  })
  assert.equal(f.end, 'Landed')
  assert.equal(f.gates, rings.length)
  assert.ok(f.s >= finish && f.y > 5)
})
test('a scenic jump can land from an early pull, a late pull ends hard', () => {
  const open = run(
    (f) => {
      if (f.s === 0) f.deploy()
      return followValley(f)
    },
    0,
    170,
  )
  assert.equal(open.end, 'Landed')
  assert.ok(open.time > 100)
  const late = run((f) => {
    if (f.s >= 1210) f.deploy()
    return followValley(f)
  })
  assert.equal(late.end, 'Hard landing')
  assert.equal(late.deploy(), false)
})
test('pilot keeps Fall Line bone lengths and looks ahead during a glide', () => {
  const f = new Flight()
  for (let i = 0; i < 2400; i++) {
    if (i === 1800) f.deploy()
    f.step(1 / 120, followValley(f))
    if (i % 6) continue
    const { j, gaze } = flightPose(f, f.time)
    const check = (a, b, length) => assert.ok(Math.abs(Math.hypot(...sub(a, b)) - length) < 1e-6)
    for (const k of [-1, 1]) {
      check(j['s' + k], j['e' + k], body.upperArm)
      check(j['e' + k], j['w' + k], body.forearm)
      check(j['p' + k], j['k' + k], body.thigh)
      check(j['k' + k], j['f' + k], body.shin)
    }
    if (f.time > 3 && !f.deployed) {
      const trajectory = shift(mul(forward(f.yaw), cos(f.gamma)), up, -sin(f.gamma))
      assert.ok(dot(trajectory, gaze) > 0.97)
    }
  }
})
test('deployment takes time and keeps both canopy and pilot finite', () => {
  const f = run(() => 0, 0, 9),
    m = new Mesh(true)
  assert.ok(f.deploy())
  assert.ok(!f.deploy())
  for (let i = 0; i < 360; i++) {
    f.step(1 / 120, 0.3, 0)
    if (i % 30 === 0) {
      const pose = pilot(m, f, f.time)
      parachute(m, f, f.time, pose)
      assert.ok(m.array().every(Number.isFinite))
    }
    if (i === 100) assert.ok(f.canopy > 0 && f.canopy < 1)
  }
  assert.equal(f.canopy, 1)
  assert.ok(f.v < 16)
})
test('flare slows descent, and left and right inputs bank oppositely', () => {
  const a = run(() => -0.4, 0.35, 8),
    b = run(() => 0.4, -0.35, 8)
  assert.ok(a.y > b.y && a.v < b.v && a.bank < 0 && a.x < 0 && b.x > 0)
})
test('both graphics profiles build finite geometry and grounded gates', () => {
  for (const mobile of [false, true]) {
    const m = new Mesh(mobile)
    for (const t of [0, 1, 3, 11, 15]) {
      const f = run(() => 0, 0, t)
      pilot(m, f, t)
      assert.ok(m.n > 0 && m.array().every(Number.isFinite))
    }
    for (const mesh of [
      gorge(mobile),
      ledge(mobile),
      shore(mobile),
      ...rings.map((_, i) => gateMesh(i, mobile)),
    ])
      assert.ok(mesh.array().every(Number.isFinite))
  }
  for (const [s, x, y] of rings) assert.ok(y > floorAt(x, s))
})

test('steep banks keep the helmet aimed down the route and shoes rigid', () => {
  for (const bank of [-1, 1])
    for (const pitch of [-1, 0, 1]) {
      const f = new Flight()
      for (let i = 0; i < 1200 && !f.end; i++) {
        if (i === 960) f.deploy()
        f.step(1 / 120, i > 420 ? bank : 0, i > 420 ? pitch : 0)
        if (i % 6) continue
        const { feet, gaze, axis, right, back } = flightPose(f, f.time)
        for (const shoe of Object.values(feet)) {
          assert.ok(Math.abs(dot(shoe.up, shoe.toe)) < 1e-6)
          assert.ok(Math.abs(dot(shoe.up, shoe.across)) < 1e-6)
        }
        assert.ok(Math.abs(dot(axis, right)) + Math.abs(dot(axis, back)) + Math.abs(dot(right, back)) < 1e-6)
        if (f.time > 1 && !f.deployed) {
          const trajectory = shift(mul(forward(f.yaw), cos(f.gamma)), up, -sin(f.gamma))
          assert.ok(dot(gaze, trajectory) > Math.cos((9 * Math.PI) / 180))
        }
      }
    }
})

function tryClimb(start, diveSeconds, assisted, bank = 0) {
  const f = run(undefined, 0, start)
  for (let i = 0; i < 120 * diveSeconds; i++) f.step(1 / 120, 0, -1)
  const initialY = f.y,
    entrySpeed = f.v
  let bottom = f.y,
    gain = 0,
    net = 0,
    rise = 0,
    atTop = f.v,
    energy = f.y * 9.81 + (f.v * f.v) / 2
  if (assisted) f.toggleClimb()
  for (let i = 0; i < 120 * 8; i++) {
    f.step(1 / 120, bank, assisted ? 0 : 1)
    if (f.time > 1) {
      bottom = Math.min(f.y, bottom)
      net = Math.max(net, f.y - initialY)
      if (f.y - bottom > gain) {
        gain = f.y - bottom
        atTop = f.v
      }
      rise = Math.max(rise, f.verticalSpeed)
    }
    const next = f.y * 9.81 + (f.v * f.v) / 2
    assert.ok(next <= energy + 0.0001, 'pitching up cannot add energy')
    energy = next
    assert.ok(!f.end)
  }
  return { f, gain, rise, atTop, entrySpeed, net }
}
test('a full pull actually climbs above entry altitude at cruise, then settles', () => {
  const a = tryClimb(10, 0, false)
  assert.ok(a.net > 15 && a.gain > 25 && a.rise > 9)
  assert.ok(a.atTop < a.entrySpeed && a.f.verticalSpeed < 0)
  const banked = tryClimb(10, 0, false, 0.35)
  assert.ok(banked.gain > 10 && banked.gain < a.gain)
})
test('a fast dive allows a higher pull-up and a slow stall cannot generate height', () => {
  const cruise = tryClimb(10, 0, false),
    fast = tryClimb(10, 3, false)
  assert.ok(fast.gain > cruise.gain + 5)
  const f = Object.assign(new Flight(), { time: 9, s: 120, y: 420, gamma: 0, v: 15 })
  for (let i = 0; i < 120; i++) {
    f.step(1 / 120, 0, 1)
    assert.ok(f.verticalSpeed < 0)
  }
})
test('Climb works from the exit or the glide, and releases automatically', () => {
  const early = tryClimb(0, 0, true)
  assert.ok(early.rise > 3)
  const late = tryClimb(10, 0, true)
  assert.ok(late.net > 15 && late.gain > 24 && !late.f.assisted)
})
test('tap, manual pitch and deployment cancel a pending or active pull-up', () => {
  const f = new Flight()
  f.toggleClimb()
  f.step(1 / 120)
  assert.ok(f.climbQueued && f.pitch === 0)
  f.toggleClimb()
  assert.ok(!f.assisted)
  f.toggleClimb()
  for (let i = 0; i < 780; i++) f.step(1 / 120)
  assert.ok(!f.climbQueued && f.pullTime > 0)
  f.step(1 / 120, 0, -1)
  assert.ok(!f.assisted)
  f.toggleClimb()
  f.deploy()
  f.toggleClimb()
  assert.ok(!f.assisted)
  for (let i = 0; i < 360; i++) f.step(1 / 120, 0, 1)
  assert.ok(f.verticalSpeed < 0 && f.canopy === 1)
})

import { gates, gateTime, qualified, directions } from './src/course.js'
import { Race, verdict, snapshot, unpack, rivalAt, parseRoom, roomURL, codeLabel } from './src/race.js'
import { trail } from './src/valley.js'

function runPass(x = 0, interval = 24, steer = true, climb = true) {
  const f = new Flight(true)
  f.x = x
  let roll = 0
  for (let i = 0; !f.end && i < 120 * 90; i++) {
    if (i % interval === 0) {
      const d = directions(f)
      roll = steer && d.arrow !== 'ahead' ? Math.sign(d.turn) : 0
      if (d.urgent) {
        if (f.s > 833) f.deploy()
        else if (climb) f.toggleClimb()
      }
    }
    f.step(1 / 120, roll)
  }
  return f
}
test('banking and a ridge climb are both required on the valley line', () => {
  const straight = runPass(0, 24, false)
  assert.equal(straight.end, 'Rock strike')
  assert.ok(straight.s > 300 && straight.s < 500)
  const low = runPass(0, 24, true, false)
  assert.equal(low.end, 'Rock strike')
  assert.ok(low.s > 650 && low.s < 710)
})
test('either starting lane can clear every gate using only the flight prompts', () => {
  for (const start of [-1, 0, 1]) {
    for (const reaction of [18, 24, 30, 36]) {
      const f = runPass(start, reaction)
      assert.equal(f.end, 'Landed')
      assert.ok(qualified(f))
      assert.equal(f.gates, 9)
      assert.deepEqual(
        f.hits,
        gates.map(() => true),
      )
    }
  }
})
test('course meshes and guide marks have finite coordinates on each rendering profile', () => {
  for (const phone of [true, false]) {
    const meshes = [
      gorge(phone, true),
      ...gates.flatMap((_, i) => [gateMesh(i, phone, true), trail(i, phone)]),
    ]
    for (const mesh of meshes) assert.ok(mesh.n > 0 && mesh.array().every(Number.isFinite))
  }
})
test('miss penalties, six gate minimum and the finish order affect the winner', () => {
  const a = { end: 'Landed', time: 48, gates: 8, s: 1240 }
  const b = { end: 'Landed', time: 49, gates: 9, s: 1220 }
  assert.equal(gateTime(a), 51)
  assert.equal(verdict(a, b), 'You lose')
  assert.equal(verdict(b, a), 'You win')
  assert.equal(verdict(a, { ...b, time: 51 }), 'Draw')
  assert.ok(!qualified({ ...a, gates: 5 }))
  assert.ok(qualified({ ...a, gates: 6 }))
  assert.equal(verdict(a, { ...b, end: 'Impact' }), 'You win')
  assert.equal(verdict(a, { ...b, end: '' }), null)
})
test('only complete invites are accepted and each role uses a separate socket', () => {
  const code = 'ed01234a987f'
  assert.equal(parseRoom(codeLabel(code)), code)
  assert.equal(parseRoom('https://gavi.github.io/airspeed/#race=' + code), code)
  for (const invalid of ['', 'ee5500', '<invitation>', code + '/host']) assert.equal(parseRoom(invalid), '')
  assert.match(roomURL(code, true), /\/v1\/[a-f0-9]{32}\/host$/)
  assert.match(roomURL(code, false), /\/guest$/)
})
test('rider poses interpolate and invalid snapshots never reach the renderer', () => {
  const f = new Flight(true),
    a = unpack(snapshot(f), '')
  for (let i = 0; i < 80; i++) f.step(1 / 120)
  const b = unpack(snapshot(f), '')
  assert.ok(rivalAt([a, b], 0.32).s < b.s)
  const data = snapshot(f)
  for (const v of [null, [1, 2], data.map(() => Infinity), [...data.slice(0, 10), 12]])
    assert.equal(unpack(v, ''), null)
  assert.equal(unpack(data, 'wrong'), null)
})
test('both clients must be ready for each race and see matching results', () => {
  let ms = 10
  const pending = []
  const p = [0, 1].map((i) => {
    const r = new Race({ change() {}, start() {} }, {}, () => ms)
    r.reset()
    r.host = !i
    r.phase = 'waiting'
    r.socket = {
      readyState: 1,
      send(msg) {
        pending.push([1 - i, msg])
      },
      close() {},
    }
    return r
  })
  function flush() {
    while (pending.length) {
      const [i, m] = pending.shift()
      p[i].receive(m)
    }
  }
  p.forEach((r) => r.receive('paired'))
  flush()
  const runner = runPass(),
    crash = runPass(0, 24, false)
  for (let i = 0; i < 2; i++) {
    p[i].ready()
    flush()
    assert.ok(!p[0].live && !p[1].live)
    p[1 - i].ready()
    flush()
    for (const r of p) assert.equal(r.phase, 'countdown')
    ms += 3200
    p.forEach((r) => r.tick())
    flush()
    p[1].update(crash)
    flush()
    assert.ok(p[1].done && p[0].live && !p[0].done)
    p[0].update(runner)
    flush()
    assert.equal(p[0].report.title, 'You win')
    assert.equal(p[1].report.title, 'You lose')
    assert.equal(p[1].report.theirs.gates, 9)
    for (const r of p) {
      assert.equal(r.phase, 'result')
      assert.equal(r.mine, false)
    }
  }
  p[0].leave()
  flush()
  assert.equal(p[1].phase, 'error')
})
