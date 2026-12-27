import { gates, passCenter, passWidth, ridge, updraft } from './course.js'
import { clamp, sin, cos, mix, smooth } from './mesh.js'
export const height = 555,
  finish = 1220
export const center = (s, pass = false) =>
  pass ? passCenter(s) : 58 * sin(s * 0.0055) - 44 * sin(s * 0.0028)
export const stream = (s) => (17 * sin(s * 0.038) + 8 * sin(s * 0.064)) * smooth((625 - s) / 100)
export const bed = (s) => Math.max(-7, 215 - s * 0.32 + 12 * sin(s * 0.019))
export const width = (s, pass = false) =>
  pass
    ? passWidth(s)
    : 122 +
      26 * cos(s * 0.016) +
      34 * sin(s * 0.007) +
      Math.max(0, s - 940) * 0.33 -
      96 * Math.exp(-(((s - 765) / 85) ** 2))
// The flight model and the render mesh sample the same eroded valley.
export function terrain(x, s, pass = false) {
  const side = x - center(s, pass)
  const wall = Math.abs(side) - width(s, pass)
  const coast = 540 * smooth((s - 1260) / 720)
  const ground = bed(s) - 12 * smooth((s - 608) / 46) - coast + (pass ? ridge(s) : 0)
  if (wall <= 0)
    return (
      ground +
      smooth((632 - s) / 66) *
        (4 * sin(0.048 * x + 0.032 * s) + 2 * cos(0.12 * x - 0.04 * s) + 0.038 * Math.abs(side))
    )
  const q =
    wall + (pass ? Math.min(52, wall) * 1.52 * smooth((s - 110) / 210) * (1 - smooth((s - 960) / 180)) : 0)
  const r = s + 0.24 * q + 7 * sin(0.027 * s + 0.041 * q)
  const ribs = 12 * sin(0.081 * r) + 8 * sin(0.23 * r) + 2 * sin(0.63 * r)
  const fault =
    24 * sin(0.037 * s + 0.07 * q) + 34 * sin(0.017 * s - 0.032 * q) + 12 * sin(0.39 * q + 0.093 * s)
  const edge = smooth((q - 75) / 96)
  const crest = 58 * sin(0.012 * s + Math.sign(side)) + 66 * sin(0.008 * s + 0.029 * q) + 18 * sin(0.017 * q)
  return (
    ground -
    (pass ? 156 * smooth((q - 45) / 125) * (1 - smooth((s - 180) / 180)) : 0) +
    q * (3.83 + 0.45 * sin(0.029 * s)) -
    Math.max(0, q - 108) * 3.59 +
    smooth(q / 48) * (ribs + fault) +
    edge * crest
  )
}
export const landing = [24, 1380]
export const islandRadius = (x, s) => Math.hypot((x - landing[0]) / 143, (s - landing[1]) / 232)
export const islandHeight = (r) => 5.4 - 7.2 * smooth((r - 0.8) / 0.22)
export const floorAt = (x, s, pass = false) =>
  Math.max(0, terrain(x, s, pass), islandHeight(islandRadius(x, s)))
export const climbSpeed = 140 // km/h for the one-tap assist
export class Flight {
  constructor(pass = false) {
    this.pass = pass
    this.route = pass ? gates : rings
  }
  hits = []
  get clearance() {
    return Math.max(0, this.y - floorAt(this.x, this.s, this.pass))
  }
  get current() {
    return this.pass ? this.v * cos(this.gamma) * updraft(this.s) * (1 - this.canopy) : 0
  }
  x = 0
  s = 0
  y = height + 1
  v = 5.6
  gamma = -0.34
  yaw = 0
  bank = 0
  time = 0
  spread = 0
  pitch = 0
  gates = 0
  next = 0
  peak = 0
  end = ''
  deployed = false
  opening = 0
  canopy = 0
  climbQueued = false
  pullTime = 0
  get verticalSpeed() {
    return -this.v * sin(this.gamma) + this.current
  }
  get assisted() {
    return this.climbQueued || this.pullTime > 0
  }
  toggleClimb() {
    if (this.deployed || this.end) return
    this.climbQueued = !this.assisted
    this.pullTime = 0
  }
  deploy() {
    if (this.deployed || this.end) return false
    this.climbQueued = false
    this.pullTime = 0
    this.deployed = true
    return true
  }
  step(dt, roll = 0, lift = 0) {
    if (this.end) return
    this.time += dt
    if (this.deployed && this.time > 0.65) this.opening += dt
    const open = (this.canopy = smooth((this.opening - 0.16) / 1.47))
    const suit = (this.spread = smooth((this.time - 0.65) / 1.85) * (1 - open))
    this.bank = mix(this.bank, roll * (1.04 * suit + 0.51 * open), 1 - Math.exp(-dt * 5.3))
    // The button holds the same pitch control as the player. Manual
    // pitch overrides it and small sideways steering gestures don't.
    if (this.assisted && Math.abs(lift) > 0.18) {
      this.climbQueued = false
      this.pullTime = 0
    }
    if (this.climbQueued && this.v * 3.6 >= climbSpeed) {
      this.climbQueued = false
      this.pullTime = 3.25
    }
    if (this.pullTime > 0) {
      lift = 1
      this.pullTime = Math.max(0, this.pullTime - dt)
    }
    const response = this.deployed ? 3.6 : lift > 0 ? 9 : 4.4
    this.pitch = mix(this.pitch, lift, 1 - Math.exp(-dt * response))
    const g = 9.81
    // The normal glide and dive retain their original lift and drag.
    // For a pull-up, apply additional lift perpendicular to the flight
    // path. Taper authority near stall and as the nose rises. The extra
    // drag and uphill gravity both drain speed through the arc.
    const pressure = this.v * this.v
    const cl =
      0.0056 * clamp(1 + 0.78 * Math.min(this.pitch, 0) + 0.73 * (this.gamma - 0.32), 0.11, 1.76) * suit
    const steady = cl * pressure
    const pull = Math.max(0, this.pitch) * suit * smooth((this.time - 2.2) / 3.0)
    const authority = smooth((this.v - 16) / 12) * smooth((this.gamma + 0.47) / 0.26)
    const extra = Math.min(0.014 * pressure, Math.max(0, g * 3.8 - steady)) * pull * authority
    const L = steady + extra
    const drag = (0.00078 + cl * cl * 32) * pressure + extra * 0.175
    const step = dt * (1 - open)
    this.gamma = clamp(this.gamma + ((g * cos(this.gamma) - L * cos(this.bank)) * step) / this.v, -0.6, 1.51)
    this.v = clamp(this.v + (g * sin(this.gamma) - drag) * step, 4, 86)
    // The canopy catches air gradually. Relax the forward and vertical
    // components independently to preserve momentum during inflation.
    if (open > 0) {
      const brake = Math.max(0, this.pitch),
        accelerate = Math.max(0, -this.pitch)
      const speed = 13.6 + 4.9 * accelerate - 7.1 * brake
      const sink = 4.08 + 4.65 * accelerate - 2.41 * brake + 3.1 * this.bank * this.bank
      const ahead = mix(this.v * cos(this.gamma), speed, 1 - Math.exp(-dt * 1.92 * open))
      const down = mix(this.v * sin(this.gamma), sink, 1 - Math.exp(-dt * 2.65 * open))
      this.gamma = Math.atan2(down, ahead)
      this.v = Math.hypot(ahead, down)
    }
    this.peak = Math.max(this.peak, this.v)
    const yawRate =
      ((this.pass ? 1.8 : 1) * L * sin(this.bank)) / Math.max(12, this.v * cos(this.gamma)) +
      open * 0.96 * this.bank
    this.yaw = clamp(
      this.yaw * Math.exp(-(0.33 + 0.2 * open) * dt * (1 - Math.abs(roll))) + yawRate * dt,
      -1.28,
      1.28,
    )
    const d = (this.v * cos(this.gamma) - 5.2 * open * smooth((this.y - 310) / 92)) * dt
    const oldX = this.x,
      oldY = this.y,
      oldS = this.s
    this.x += sin(this.yaw) * d
    this.s += cos(this.yaw) * d
    this.y += this.verticalSpeed * dt
    const gate = this.route[this.next]
    if (gate && this.s >= gate[0]) {
      const at = clamp((gate[0] - oldS) / Math.max(1e-6, this.s - oldS))
      const hit = Math.hypot(mix(oldX, this.x, at) - gate[1], mix(oldY, this.y, at) - gate[2]) <= gate[3]
      this.hits.push(hit)
      if (hit) this.gates++
      this.next++
    }
    const ground = floorAt(this.x, this.s, this.pass)
    if (this.y < ground + 0.88) {
      if (ground <= 0) this.end = 'Splashdown'
      else if (islandRadius(this.x, this.s) > 0.98) this.end = 'Rock strike'
      else if (open < 0.97 || this.v * sin(this.gamma) > 5.6) this.end = 'Hard landing'
      else this.end = 'Landed'
    }
  }
}

export const rings = [
  [138, 6, 384, 27],
  [300, 31, 310, 27],
  [466, 0, 264, 27],
  [623, -50, 222, 26],
  [781, -85, 170, 25],
  [941, -76, 119, 24],
  [1082, -31, 72, 24],
  [1220, 9, 23, 23],
]
