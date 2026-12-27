import {
  add,
  shift,
  sub,
  mul,
  side,
  forward,
  norm,
  up,
  sin,
  cos,
  mix,
  smooth,
  lerp,
  cross,
  clamp,
  dot,
} from './mesh.js'
import { body, joint, drawBody, smoothBody, axes } from './body.js'
const black = 0x141721,
  ink = 0x222834,
  carbon = 0x3a434e,
  ivory = 0xe3e4d6,
  blaze = 0xf9520e,
  hot = 0xff8a25
export function flightPose(f, t) {
  const h = f.canopy,
    s = f.spread,
    turn = smooth(f.time / 1.65),
    bank = f.bank * (1 - 0.42 * h),
    angle = f.yaw
  const R = side(angle),
    F = forward(angle)
  // Roll about the pitched spine, so banking in a dive keeps the head
  // and feet in line. Under the canopy, swing about the forward axis.
  const swing = bank * h,
    roll = bank - swing
  const lateral = shift(mul(R, cos(swing)), up, -sin(swing))
  const normal = shift(mul(up, cos(swing)), R, sin(swing))
  const prone = turn * (1 - h)
  const dive = mix(
    turn * (Math.PI / 2 + f.gamma * 0.93 - 0.17 - f.pitch * 0.17),
    -0.124 + 0.026 * sin(t * 2.4),
    h,
  )
  const axis = shift(mul(normal, cos(dive)), F, sin(dive))
  const dorsal = shift(mul(normal, sin(dive)), F, -cos(dive))
  const right = shift(mul(lateral, cos(roll)), dorsal, -sin(roll))
  const back = shift(mul(dorsal, cos(roll)), lateral, sin(roll))
  const launch = Math.sin(Math.PI * smooth(f.time / 0.66))
  const origin = [f.x, f.y - 0.06 - 0.067 * launch, -f.s]
  const transform = axes(origin, right, axis, back)
  const rest = 1 - turn
  // Shift the weight to the toes, then open the hips and extend the spine.
  const torsoPitch = (0.257 + 0.021 * sin(t * 2.3)) * rest + 0.135 * launch - 0.091 * prone + 0.03 * h
  const twist = 0.204 * rest + 0.045 * f.bank
  const Y = [0, cos(torsoPitch), -sin(torsoPitch)]
  const X = [cos(twist), sin(twist) * sin(torsoPitch), sin(twist) * cos(torsoPitch)]
  const Z = cross(X, Y)
  const j = { hip: [0, 0, 0] },
    chest = axes(j.hip, X, Y, Z)
  const hands = {},
    feet = {}
  // Counter the dive with the neck and look a few degrees into each turn.
  const depression = mix(f.gamma - 0.059, 0.108, h)
  const aim = shift(mul(forward(angle + 0.118 * f.bank), cos(depression)), up, -sin(depression))
  const ahead = Math.atan2(dot(aim, axis), -dot(aim, back))
  const tracking = smooth(f.time / 0.89)
  const look = mix(0.14, clamp(ahead, -0.38, 1.47), tracking)
  const tilt = mix(0.12 + 0.046 * sin(1.9 * t), Math.asin(clamp(dot(aim, right), -0.42, 0.42)), tracking)
  const face = norm([sin(tilt), sin(look) * cos(tilt), -cos(look) * cos(tilt)])
  const hx = norm(cross(face, [0, cos(look), sin(look)]))
  const head = { x: hx, y: cross(hx, face), z: mul(face, -1) }
  const collar = chest([0, body.torso, 0])
  j.head = shift(collar, norm([0.06 * rest, 1, -0.32 * rest + 1.07 * prone - 0.16 * h]), body.headRise)
  const hipAxis = side(0.175 * rest)
  for (const k of [-1, 1]) {
    const pelvis = (j['p' + k] = mul(hipAxis, k * body.pelvis * 0.5))
    const stance = [k * 0.157 - 0.025, -0.835 + 0.061 * launch, k * 0.164 + 0.08 * launch]
    const flying = [k * 0.29, -0.856, 0.061 + 0.023 * sin(t * 1.43 + k)]
    const seat = [k * 0.162, -0.746, -0.13 + 0.047 * sin(t * 1.74 + k)]
    const ankle = lerp(lerp(stance, flying, turn), seat, h)
    const [knee, foot] = joint(pelvis, ankle, [0.28 * k, 0.04, -1], body.thigh, body.shin)
    j['k' + k] = knee
    j['f' + k] = foot
    const yaw = 0.116 * rest + k * (0.145 * rest + 0.16 * h)
    const point = prone * 1.24 + 0.19 * h
    const toe = shift(mul(forward(yaw), cos(point)), up, -sin(point))
    const shoeUp = shift(mul(up, cos(point)), forward(yaw), sin(point))
    feet[k] = { root: shift(foot, shoeUp, -body.sole - body.ankle), toe, up: shoeUp, across: side(yaw) }
    const shoulder = (j['s' + k] = chest([body.shoulders * 0.5 * k, body.torso, 0]))
    const neutral = chest([
      k * (0.287 + 0.015 * sin(t * 2 + k)),
      -0.036 + 0.04 * launch,
      -0.07 - 0.074 * k + 0.024 * cos(t * 1.74 + k),
    ])
    const extended = chest([k * 0.707, 0.186 + 0.043 * k * bank, 0.016 + 0.022 * sin(t * 3.1 + k)])
    const pull = Math.max(0, f.pitch * 0.68 + k * f.bank)
    const riser = [k * 0.344, 0.774 - 0.26 * pull, -0.172]
    const blend = smooth((f.time - 0.52) / 1.61)
    const wrist = lerp(lerp(neutral, extended, blend), riser, h)
    const pole = lerp([k * 0.51, 0, 1], [k, 0.063, 0.45], h)
    const [elbow, w] = joint(shoulder, wrist, pole, body.upperArm, body.forearm)
    j['e' + k] = elbow
    j['w' + k] = w
    const finger = norm(lerp(norm(sub(w, elbow)), [-k * 0.17, 1, -0.13], h * 0.76))
    const palm = norm(lerp([-k, 0.0, -0.18], [0, 0, -1], s))
    hands[k] = { finger, normal: palm, curl: 0.42 - 0.28 * s + 0.55 * h }
  }
  return {
    j,
    chest,
    transform,
    feet,
    hands,
    head,
    origin,
    right,
    F,
    normal,
    axis,
    back,
    gaze: shift(shift(mul(right, face[0]), axis, face[1]), back, face[2]),
  }
}
function harness(m, pose, f) {
  const { chest, transform } = pose
  m.map = (v) => transform(chest(v))
  m.mat = 3
  const z = 0.179 - 0.04 * f.canopy
  // The curved pack rests on the spine between two load-bearing shoulder straps.
  m.loft(
    [
      [0.048, 0, 0, 0, z + 0.022, black],
      [0.051, 0.053, 0.03, 0, z + 0.022, ink],
      [0.067, 0.107, 0.052, 0, z + 0.025, ink],
      [0.103, 0.139, 0.069, 0, z + 0.012, carbon],
      [0.189, 0.149, 0.076, 0, z + 0.009, ink],
      [0.28, 0.144, 0.084, 0, z, ink],
      [0.357, 0.145, 0.073, 0, z - 0.008, carbon],
      [0.434, 0.142, 0.055, 0, z - 0.02, black],
      [0.488, 0.104, 0.051, 0, z - 0.057, black],
      [0.49, 0, 0, 0, z - 0.055, black],
    ],
    22,
  )
  for (let k of [-1, 1]) {
    const pts = [
      [0.137, 0.111, 0.105],
      [0.139, 0.246, 0.116],
      [0.146, 0.402, 0.102],
      [0.128, 0.504, 0.073],
      [0.121, 0.55, 0.001],
      [0.122, 0.529, -0.08],
      [0.118, 0.445, -0.128],
      [0.115, 0.242, -0.119],
      [0.139, 0.09, -0.119],
    ]
    let prior
    for (const [x, y, d] of pts) {
      const a = [k * x, y, d],
        l = shift(a, [1, 0, 0], -0.026),
        r = shift(a, [1, 0, 0], 0.026)
      if (prior) m.quad(prior[0], prior[1], r, l, black)
      prior = [l, r]
    }
    const p = (u, v) => [k * u, v, z + 0.085 - 0.049 * (v - 0.26)]
    m.tube([k * 0.107, 0.125, z + 0.059], [k * 0.099, 0.368, z + 0.05], 0.009, 0.008, carbon, 6)
    m.box([k * 0.113, 0.144, z + 0.06], [0.019, 0, 0], [0, 0.014, 0], [0, 0, 0.006], 0x878384)
    for (let i = 0; i < 3; i++)
      m.tube(p(0.042, 0.288 - i * 0.025), p(0, 0.315 - i * 0.025), 0.005, 0.005, i === 0 ? blaze : ivory, 5)
    m.tube([k * 0.168, 0.064, -0.064], [k * 0.126, 0.114, 0.129], 0.018, 0.02, black, 8)
  }
}
function membranes(m, f, pose) {
  const { transform, j } = pose
  m.map = transform
  m.mat = 3
  const s = smooth(f.spread)
  if (s < 0.01) return
  const pts = {}
  for (let k of [-1, 1]) {
    const hip = j['p' + k],
      knee = j['k' + k],
      foot = j['f' + k],
      shoulder = j['s' + k],
      elbow = j['e' + k],
      wrist = j['w' + k]
    const leg = (v) => (v < 0.5 ? lerp(hip, knee, 2 * v) : lerp(knee, foot, v * 2 - 1))
    pts[k] = leg
    // Sew each membrane into the actual sleeve and the side of the leg.
    const panel = (u, v) => {
      const arm = u < 0.5 ? lerp(shoulder, elbow, 2 * u) : lerp(elbow, wrist, u * 2 - 1)
      const pt = lerp(arm, leg(u * 0.96), v)
      pt[2] += 0.08 * s * sin(v * Math.PI) + 0.004 * sin(u * 53)
      pt[0] = mix(k * 0.117, pt[0], 0.35 + 0.65 * s)
      return pt
    }
    for (let j = 0; j < 12; j++) {
      const u = j / 12,
        b = (j + 1) / 12
      for (const [v, w, color] of [
        [0, 0.19, blaze],
        [0.19, 0.4, blaze],
        [0.4, 0.47, ivory],
        [0.47, 0.71, ink],
        [0.71, 0.95, ink],
        [0.95, 1, black],
      ]) {
        m.quad(panel(u, v), panel(b, v), panel(b, w), panel(u, w), color)
      }
    }
  }
  for (const [a, b, c] of [
    [0, 0.25, ink],
    [0.25, 0.48, ink],
    [0.48, 0.64, ink],
    [0.64, 0.7, ivory],
    [0.7, 0.9, blaze],
    [0.9, 0.95, ink],
  ])
    m.quad(pts[-1](a), pts[1](a), pts[1](b), pts[-1](b), c)
}
export function pilot(m, f, t) {
  m.reset()
  const pose = flightPose(f, t)
  m.map = pose.transform
  drawBody(m, pose.j, t, pose)
  harness(m, pose, f)
  smoothBody(m)
  membranes(m, f, pose)
  m.map = null
  return pose
}
// A small flock gives scale to the drop before the flight starts.
export function birds(m, t) {
  m.mat = 14
  for (let i = 0; i < 7; i++) {
    const a = 0.126 * t + i * 0.18,
      flap = 0.39 * sin(3.2 * t + i * 1.87)
    const pos = [
      -8 + 42 * sin(a) + 3 * cos(6 * i),
      518 + 3 * i + 3 * sin(a * 1.51),
      -98 - i * 4 + 21 * cos(a),
    ]
    const v = (x, y, z) =>
      shift(shift(shift(pos, side(Math.PI / 2 - a), x), up, y), forward(Math.PI / 2 - a), z)
    for (let sign of [-1, 1]) {
      const wing = v(sign * 0.51, 0.11 + 0.19 * flap, 0.084)
      m.quad(v(0, 0, -0.22), v(0, 0, 0.15), wing, v(0.63 * sign, 0.12 + 0.19 * flap, -0.092), 0x282930)
      m.tri(wing, v(0.63 * sign, 0.12 + 0.19 * flap, -0.092), v(1.17 * sign, 0.09 + flap, -0.14), 0x17191e)
    }
  }
}
// Short vortices peel off the wingtips in hard banks.
export function slipstream(m, f, pose) {
  const p = pose
  const power = smooth((f.v - 26) / 24) * (0.37 + 0.63 * Math.abs(f.bank))
  if (power < 0.15) return
  m.mat = 14
  const v = shift(mul(forward(f.yaw), cos(f.gamma)), up, -sin(f.gamma))
  for (let k of [-1, 1]) {
    let a = shift(shift(p.origin, p.right, 0.815 * k), p.axis, 0.092)
    for (let j = 0; j < 9; j++) {
      const b = shift(shift(a, v, -0.22), p.right, k * 0.009)
      const r = (1 - j / 9) * 0.014 * power
      m.quad(
        shift(a, p.right, r),
        shift(a, p.right, -r),
        shift(b, p.right, -r * 0.9),
        shift(b, p.right, r * 0.9),
        0xa2b8c5,
      )
      a = b
    }
  }
}

export function parachute(m, f, t, pose) {
  if (!f.opening) return
  const { origin, right, F, normal } = pose
  const open = f.canopy
  const reach = smooth(f.opening / 0.76)
  const inflate = 0.038 + 0.962 * smooth((f.opening - 0.34) / 1.25)
  const bend = 0.36 * f.bank + sin(t * 1.62) * 0.022
  const peak = shift(
    shift(shift(origin, normal, 0.67 + 4.46 * reach), F, -0.12 - 1.34 * reach * (1 - open)),
    right,
    bend,
  )
  function pt(x, u, bump = 0) {
    const aft = (u - 0.5) * 2.15 * inflate
    const y =
      -0.94 * x * x * inflate +
      bump * inflate +
      0.14 * sin(u * Math.PI) -
      0.21 * u * u * (Math.max(0, f.pitch) + Math.max(0, x * f.bank * 2))
    return shift(shift(shift(peak, right, x * 3.16 * inflate), normal, y), F, -aft)
  }
  m.mat = 3
  for (let k of [-1, 1]) {
    const harness = pose.transform(pose.chest([k * 0.143, 0.447, 0.036]))
    const line = shift(shift(shift(origin, right, k * 0.34), normal, 0.94), F, 0.09)
    m.tube(harness, line, 0.024, 0.018, ink, 5)
    for (let i = 0; i < 4; i++) {
      const x = (k * (1 + i * 2)) / 7
      for (let u of [0.13, 0.76]) {
        const a = pt(x, u),
          b = lerp(line, a, 0.61)
        m.tube(line, b, 0.0065, 0.005, 0xb6c0b6, 3)
        for (let q of [-1, 1]) m.tube(b, pt(x + q * 0.092, u), 0.004, 0.0035, ivory, 3)
      }
    }
    const toggle = pose.transform(shift(pose.j['w' + k], pose.hands[k].finger, 0.072))
    m.tube(toggle, pt(k * 0.92, 0.99), 0.007, 0.004, hot, 4)
  }
  // Individual inflated cells with darker inlets and an arched trailing edge.
  const chord = [0, 0.057, 0.19, 0.41, 0.73, 1]
  for (let j = 0; j < 13; j++) {
    const panel = Math.abs(j - 6)
    const col =
      panel === 6 ? ink : panel === 4 ? ivory : panel === 5 ? 0xed420c : panel === 0 ? 0xff8a18 : 0xff5714
    for (let z = 0; z < 4; z++) {
      const edge = (n, i, top) => {
        const u = chord[i],
          b = Math.sin((Math.PI * n) / 4),
          x = (j + n / 4) / 6.5 - 1
        const thickness = (0.17 + 0.075 * b + 0.066 * sin(Math.PI * u)) * (1 - 0.91 * u)
        return pt(x, u, top ? thickness + 0.095 * sin(Math.PI * u) : -0.37 * thickness)
      }
      for (let i = 0; i < 5; i++) {
        for (const top of [false, true]) {
          const p = (n, i) => edge(n, i, top)
          m.quad(p(z, i), p(z + 1, i), p(z + 1, i + 1), p(z, i + 1), i === 4 && panel === 3 ? ivory : col)
        }
        if ((j === 0 && z === 0) || (j === 12 && z === 3)) {
          const v = j === 0 ? 0 : 4
          m.quad(edge(v, i, 0), edge(v, i + 1, 0), edge(v, i + 1, 1), edge(v, i, 1), ink)
        }
      }
      for (const i of [0, 5])
        m.quad(edge(z, i, 0), edge(z + 1, i, 0), edge(z + 1, i, 1), edge(z, i, 1), i ? col : ink)
    }
  }
}
