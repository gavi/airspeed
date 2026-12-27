import { Flight } from './dynamics.js'
import { clamp, mix, smooth } from './mesh.js'
import { gateTime, qualified, gates } from './course.js'

export const site = 'https://gavi.github.io/airspeed/'
const relay = 'wss://fall-line-relay.objectgraph.workers.dev/v1/'
// Namespace Airspeed rooms separately on the shared relay. The invitation
// stays in the URL fragment and isn't sent to the static web host.
export const parseRoom = (raw) => {
  const code = raw
    .trim()
    .split(/#race=/i)
    .pop()
    .replace(/[\s-]/g, '')
    .toLowerCase()
  return /^[a-f\d]{12}$/.test(code) ? code : ''
}
export function roomURL(code, host) {
  if (!code || parseRoom(code) !== code) throw Error('Invalid room')
  return relay + 'a175eed2000000000000' + code + (host ? '/host' : '/guest')
}
export function codeLabel(code) {
  return code.toUpperCase().match(/.{4}/g).join('-')
}
const newCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => n.toString(16).padStart(2, '0')).join('')
const fields = {
  s: [0, 4800],
  x: [-5000, 5000],
  y: [-2, 600],
  v: [0, 90],
  gamma: [-0.7, 1.6],
  yaw: [-1.4, 1.4],
  bank: [-1.1, 1.1],
  pitch: [-1, 1],
  time: [0, 180],
  opening: [0, 180],
  gates: [0, gates.length],
}
export const snapshot = (f) => Object.keys(fields).map((key) => Math.round(f[key] * 1000) / 1000)
export function unpack(values, reason) {
  if (!Array.isArray(values) || values.length !== 11 || !['', 'crash', 'finish'].includes(reason)) return null
  const f = new Flight(true)
  let i = 0
  for (const [key, [lo, hi]] of Object.entries(fields)) {
    const v = values[i++]
    if (!Number.isFinite(v) || v < lo || v > hi) return null
    f[key] = v
  }
  if (!Number.isInteger(f.gates) || f.opening > f.time) return null
  f.end = reason === 'finish' ? 'Landed' : reason ? 'Impact' : ''
  f.deployed = f.opening > 0
  return pose(f)
}
function pose(f) {
  f.canopy = smooth((f.opening - 0.16) / 1.47)
  f.spread = smooth((f.time - 0.65) / 1.85) * (1 - f.canopy)
  return f
}
export function rivalAt(history, time) {
  const latest = history.at(-1)
  if (!latest || latest.end || history.length < 2) return latest
  const t = time - 0.085
  let index = 1
  while (index < history.length - 1 && history[index].time < t) index++
  const a = history[index - 1],
    b = history[index]
  const f = new Flight(true),
    k = clamp((t - a.time) / Math.max(0.001, b.time - a.time))
  for (const key of Object.keys(fields)) f[key] = mix(a[key], b[key], k)
  f.gates = b.gates
  f.deployed = b.deployed
  for (const key of ['x', 's', 'y'])
    f[key] +=
      clamp(time - f.time, 0, 0.13) * clamp((b[key] - a[key]) / Math.max(0.001, b.time - a.time), -90, 90)
  return pose(f)
}
export function verdict(a, b) {
  if (!a?.end || !b?.end) return null
  const rank = (f) => (qualified(f) ? 2 : f.end === 'Landed' ? 1 : 0)
  let delta = rank(a) - rank(b)
  if (!delta) {
    if (qualified(a)) delta = Math.round(gateTime(b) * 100) - Math.round(gateTime(a) * 100)
    else delta = a.gates - b.gates || Math.round(a.s) - Math.round(b.s)
  }
  return delta > 0 ? 'You win' : delta < 0 ? 'You lose' : 'Draw'
}
export const resultLine = (f) =>
  qualified(f) ? gateTime(f).toFixed(2) + ' s' : f.end === 'Landed' ? 'Short of gates' : 'DNF'

export class Race {
  phase = 'solo'
  round = 1
  code = ''
  constructor(events, page = window, now = () => performance.now()) {
    this.events = events
    this.page = page
    this.now = now
  }
  get active() {
    return this.phase !== 'solo'
  }
  get live() {
    return this.phase === 'running' || this.phase === 'countdown'
  }
  get opponent() {
    return this.history?.at(-1)
  }
  get url() {
    return this.page.location.href.split('#')[0] + '#race=' + this.code
  }
  state(phase, detail = '') {
    this.phase = phase
    this.events.change(phase, detail)
  }
  send(kind, data = {}) {
    const ws = this.socket
    if (ws?.readyState !== 1) return
    if (kind === 'ride' && !data.reason && ws.bufferedAmount > 2048) return
    ws.send(JSON.stringify({ kind, round: this.round, ...data }))
  }
  connect(host, code = host ? newCode() : '') {
    this.clear()
    if (!parseRoom(code)) return this.state('menu', 'Use the 12 characters from your invite.')
    this.report = null
    this.host = host
    this.code = parseRoom(code)
    this.round = 1
    this.rtt = 100
    this.reset()
    this.connectedAt = this.now()
    this.state('connecting')
    try {
      const ws = (this.socket = new this.page.WebSocket(roomURL(this.code, host)))
      ws.onopen = () => {
        if (ws === this.socket) {
          this.connectedAt = this.now()
          this.state('waiting')
        }
      }
      ws.onmessage = (e) => {
        if (ws === this.socket) this.receive(e.data)
      }
      ws.onclose = () => {
        if (ws === this.socket) this.fail('Room closed or already in use. Reopen it or try a fresh code.')
      }
      ws.onerror = () => {
        if (ws === this.socket) this.fail('Could not connect. Check the room code and your connection.')
      }
    } catch {
      this.fail('Cannot reach the race server.')
    }
  }
  reset() {
    this.mine = false
    this.theirs = false
    this.history = []
    this.done = null
    this.lastSend = -1000
    this.lastPing = -10000
  }
  clear() {
    const ws = this.socket
    this.socket = null
    if (ws?.readyState === 1) ws.send(JSON.stringify({ kind: 'leave', round: this.round }))
    ws?.close()
  }
  fail(message) {
    this.clear()
    this.state('error', message)
  }
  leave() {
    this.clear()
    this.code = ''
    this.reset()
    this.state('solo')
  }
  ready() {
    if (!['paired', 'result'].includes(this.phase) || this.mine) return
    this.mine = true
    this.send('ready')
    this.tryStart()
  }
  tryStart() {
    if (this.host && this.mine && this.theirs) {
      this.send('start', { wait: 3100 - this.rtt / 2 })
      this.start(3100)
    } else this.events.change(this.phase)
  }
  start(delay) {
    this.report = null
    this.startAt = this.now() + delay
    this.state('countdown')
    this.events.start(this.host)
  }
  receive(text) {
    const now = this.now()
    if (text === 'paired' && this.phase === 'waiting') {
      this.heard = now
      this.state('paired')
      this.send('sync', { at: now })
      return
    }
    if (typeof text !== 'string' || text.length > 512) return
    let packet
    try {
      packet = JSON.parse(text)
    } catch {
      return
    }
    if (!packet?.kind) return
    if (packet.kind === 'leave')
      return this.fail('The other pilot left. You can reopen the room for a rematch.')
    if (packet.round !== this.round) return
    this.heard = now
    if (packet.kind === 'ping' || packet.kind === 'sync') return this.send('echo', { at: packet.at })
    if (packet.kind === 'echo' && Number.isFinite(packet.at)) {
      this.rtt = clamp(now - packet.at, 0, 1200)
      return
    }
    if (['paired', 'result'].includes(this.phase)) {
      if (packet.kind === 'ready') {
        this.theirs = true
        this.tryStart()
      }
      if (packet.kind === 'start' && !this.host && this.mine && this.theirs && Number.isFinite(packet.wait))
        this.start(clamp(packet.wait, 2400, 3300))
      return
    }
    if (packet.kind === 'ride' && this.live && !this.opponent?.end) {
      const other = unpack(packet.values, packet.reason)
      if (!other || other.time < (this.opponent?.time ?? 0)) return
      this.history.push(other)
      if (this.history.length > 18) this.history.shift()
      this.checkFinish()
    }
  }
  tick() {
    const now = this.now()
    if (this.phase === 'connecting' && now - this.connectedAt > 11000)
      return this.fail('The connection timed out. Try reopening the room.')
    if (this.phase === 'waiting' && !this.host && now - this.connectedAt > 12000)
      return this.fail('Host not found. Ask your friend to open the room, then rejoin.')
    if (!this.live && !['paired', 'result'].includes(this.phase)) return
    if (now - this.heard > 18000) return this.fail('The other pilot disconnected. Rejoin with the same code.')
    if (now - this.lastPing > 3500) {
      this.send('ping', { at: now })
      this.lastPing = now
    }
    if (this.phase === 'countdown' && now >= this.startAt) this.state('running')
  }
  update(f) {
    if (this.phase !== 'running' || this.done) return
    const now = this.now()
    if (!f.end && now - this.lastSend < 60) return
    this.lastSend = now
    const reason = f.end === 'Landed' ? 'finish' : f.end ? 'crash' : ''
    const values = snapshot(f)
    this.send('ride', { values, reason })
    if (reason) {
      this.done = unpack(values, reason)
      this.checkFinish()
    }
  }
  checkFinish() {
    const title = verdict(this.done, this.opponent)
    if (!title) return
    this.report = { title, mine: this.done, theirs: this.opponent }
    this.round++
    this.reset()
    this.state('result')
  }
}
