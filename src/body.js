// Airspeed uses Fall Line's rider construction and the same two-link limbs.
// Vertices are generated in the pilot's moving frame, with a separate pose
// for the head, each shoe and each glove.
import {
  up,
  add,
  sub,
  mul,
  shift,
  norm,
  lerp,
  cos,
  sin,
  cross,
  dot,
  smooth,
  max,
  sqrt,
  abs,
  clamp,
  mix,
} from './mesh.js'
// Artist's skeletal dimensions in metres. The static reference stance is
// 1.78 m barefoot, measured from heel to crown, before shoes or helmet.
export const body = Object.freeze({
  height: 1.78,
  ankle: 0.084,
  shin: 0.437,
  thigh: 0.439,
  torso: 0.482,
  shoulders: 0.37,
  pelvis: 0.19,
  upperArm: 0.33,
  forearm: 0.26,
  hand: 0.185,
  headRise: 0.218,
  crown: 0.12,
  sole: 0.021,
  toePivot: 0.198,
})
export const len = (v) => Math.hypot(...v)
export const axes =
  (o, x, y, z) =>
  ([a, b, c]) =>
    shift(shift(shift(o, x, a), y, b), z, c)
export const eachSide = [-1, 1]
const strip = (p, axis) => shift(p, axis, -dot(p, axis))
const unitOr = (p, backup) => (len(p) < 1e-6 ? norm(backup) : norm(p))

// Solve the two-link triangle in the plane defined by the bend pole.
// Only the end target can be clamped. Bone lengths never scale with reach.
export function joint(base, goal, pole, a, b) {
  const delta = sub(goal, base)
  const axis = unitOr(delta, up)
  const distance = clamp(len(delta), abs(a - b) + 0.003, a + b - 0.001)
  const along = (a * a - b * b + distance * distance) / (2 * distance)
  const out = sqrt(max(0, a * a - along * along))
  const bend = unitOr(strip(pole, axis), cross(axis, abs(axis[1]) < 0.9 ? up : [1, 0, 0]))
  return [shift(shift(base, axis, along), bend, out), shift(base, axis, distance)]
}

const ink = 0x171b29,
  black = 0x131522,
  pants = 0x35475e,
  trim = 0xe8e5db,
  gold = 0xffab12,
  skin = 0xbf845f

function sneaker(m) {
  const original = m.map
  m.map = ([x, y, z]) => original([x * 0.893, y * 0.85, z * 0.965 - 0.026])
  m.loft(
    [
      [0, 0, 0, 0, -0.036, 0x754425],
      [0, 0.064, 0.147, 0, -0.036, 0xb07443],
      [0.012, 0.065, 0.15, 0, -0.036, trim],
      [0.042, 0.064, 0.15, 0, -0.036, black],
      [0.078, 0.061, 0.14, 0, -0.033, ink],
      [0.11, 0.057, 0.092, 0, -0.004, black],
      [0.14, 0.055, 0.071, 0, 0.013, ink],
      [0.145, 0, 0],
    ],
    12,
  )
  for (let j of [-1, 1]) {
    let p = (a, b) => [0.059 * j, a, b]
    m.quad(p(0.053, 0.069), p(0.07, 0.07), p(0.091, -0.055), p(0.072, -0.055), trim)
  }
  for (let i = 0; i < 4; i++)
    m.tube(
      [-0.038, 0.086 + i * 0.009, -0.115 + i * 0.024],
      [0.038, 0.086 + i * 0.009, -0.115 + i * 0.024],
      0.005,
      0.005,
      0xddd4bc,
      5,
    )
  m.map = original
}
function helmet(m) {
  const base = m.map
  m.map = ([x, y, z]) => base([x * 0.659, y * 0.691 + 0.012, z * 0.711])
  m.oval([0, -0.084, -0.004], 0.115, 0.129, 0.121, skin, 12, 7)
  m.oval([0, -0.069, -0.07], 0.135, 0.076, 0.128, 0x1d354a, 20, 9)
  m.oval([0, -0.081, 0.038], 0.122, 0.089, 0.11, 0x292128, 12, 6)
  m.mat = 4
  let shell = [
    [-0.087, 0.139, 0.149, 0, 0.023, black],
    [-0.065, 0.156, 0.173, 0, 0.009, ink],
    [-0.048, 0.163, 0.18, 0, 0.004, 0x202636],
    [0.021, 0.171, 0.19, 0, 0, 0x202636],
    [0.089, 0.156, 0.178, 0, 0.006, 0x202636],
    [0.135, 0.125, 0.144, 0, 0.011, 0x202636],
    [0.168, 0.075, 0.091, 0, 0.011, 0x202636],
    [0.181, 0, 0, 0, 0.01, 0x202636],
  ]
  m.loft(shell, 32)
  for (let j = 2; j < shell.length; j++) {
    let [y, x, z, , dz] = shell[j],
      last = shell[j - 1]
    let P = (s, a) => [a * s[1], s[0], s[4] + s[2] * sqrt(1 - a * a) + 0.002]
    for (let [a, b, c] of [
      [-0.069, 0.069, 0xb3a58b],
      [-0.127, -0.091, 0xba7446],
      [0.091, 0.127, 0xba7446],
    ])
      m.quad(P(last, a), P(last, b), P(shell[j], b), P(shell[j], a), c)
  }
  for (let d of [-1, 1]) {
    for (let j = 0; j < 2; j++) {
      let x = 0.069 + j * 0.044,
        z = j ? 0.107 : 0.148
      m.oval([d * x, 0.08, z], 0.016, 0.022, 0.017, ink, 7, 4)
    }
    m.tube([d * 0.119, -0.053, 0.055], [d * 0.089, -0.204, -0.02], 0.014, 0.012, ink, 6)
    m.tube([d * 0.145, -0.021, 0.013], [d * 0.161, -0.021, 0.013], 0.026, 0.026, 0x363a47, 8)
  }
  m.box([0, -0.057, 0.184], [0.055, 0, 0], [0, 0.023, 0], [0, 0, 0.005], ink)
  m.box([0, -0.057, 0.19], [0.039, 0, 0], [0, 0.008, 0], [0, 0, 0.003], gold)
  m.mat = 3
  m.map = base
}
// Surface rings share smooth normals across rows. Each profile allows its
// own taper, folds and cross section instead of a stack of capped tubes.
function sweep(m, rings, count, material) {
  if (m.mobile) count = 10
  let previous
  for (let i = 0; i < rings.length; i++) {
    const [center, x, z, rx, rz, shade, folds = 0] = rings[i]
    const current = []
    for (let k = 0; k < count; k++) {
      const a = (k * 2 * Math.PI) / count
      const w =
        folds * (0.53 * sin(5 * a + i * 0.48) + 0.29 * sin(8 * a + i * 0.91) + 0.21 * sin(11 * a + 2 * i))
      current.push(shift(shift(center, x, cos(a) * (rx + w)), z, sin(a) * (rz + w)))
    }
    if (previous)
      for (let k = 0; k < count; k++) {
        let l = (k + 1) % count
        const v = (i - 1) / (rings.length - 1),
          t = i / (rings.length - 1),
          u = k / count,
          b = (k + 1) / count
        m.quad(
          previous[k],
          previous[l],
          current[l],
          current[k],
          shade,
          [u, v],
          [b, v],
          [b, t],
          [u, t],
          material,
        )
      }
    previous = current
  }
}
function along(m, a, b, profile, n = 16, material = 3) {
  const v = norm(sub(b, a)),
    x = norm(cross(v, abs(v[2]) > 0.92 ? up : [0, 0, 1])),
    z = cross(v, x)
  const rings = profile.map(([t, w, d, c, fold]) => [lerp(a, b, t), x, z, w, d, c, fold])
  sweep(m, rings, n, material)
}
// Roll the cloth frame from the side of the torso onto the upper arm.
// This minimum rotation keeps the folds attached to the same part of
// the sleeve as the rider lifts a shoulder or rolls onto the road.
function sleeve(m, loop, d, dir) {
  const out = [d, 0, 0],
    pivot = [d * body.shoulders * 0.5, body.torso, 0]
  const axis = cross(out, dir)
  function rotate(v) {
    const spin = cross(axis, v)
    return shift(add(v, spin), cross(axis, spin), 1 / (1 + dot(out, dir)))
  }
  const steps = m.mobile
    ? [0, 0.26, 0.52, 0.78, 1, 1.31, 1.43, 1.465, 1.51, 1.49]
    : [0, 0.13, 0.26, 0.39, 0.52, 0.65, 0.78, 0.9, 1, 1.15, 1.31, 1.43, 1.465, 1.51, 1.49]
  const rings = steps.map((t) =>
    loop.map(({ pos, angle }) => {
      const c = cos(angle),
        s = sin(angle),
        under = smooth((0.23 - c) * 0.92)
      const radial = rotate([0, c, -d * s])
      const ripple =
        0.0036 * sin(5 * angle + d * 0.8 + t) +
        0.0024 * sin(8 * angle - 1.6 * t) +
        0.0016 * sin(11 * angle + t * 2.1)
      const radius = 0.079 + 0.003 * (1 - c * c) + ripple
      const hem = t > 1.44 ? (t === 1.49 ? -0.027 : 0.0015) : 0
      const end = shift(shift(pivot, dir, 0.137), radial, radius)
      if (t >= 1) return shift(shift(pivot, dir, 0.137 * t), radial, radius + hem)
      const a = shift(pos, out, mix(0.076, 0.022, under))
      a[1] += mix(-0.006, 0.036, under) * abs(c)
      a[2] -= d * s * 0.016
      const b = shift(shift(end, dir, -mix(0.083, 0.034, under)), radial, mix(0.023, 0.004, under))
      const point = lerp(lerp(lerp(pos, a, t), lerp(a, b, t), t), lerp(lerp(a, b, t), lerp(b, end, t), t), t)
      const crease = sin(7 * angle - 3 * t + d) * 0.004 + sin(10 * angle + t) * 0.0018
      return shift(point, radial, crease * sin(Math.PI * t))
    }),
  )
  for (let i = 1; i < rings.length; i++)
    for (let k = 0; k < loop.length; k++) {
      const a = rings[i - 1],
        b = rings[i],
        l = (k + 1) % loop.length
      const color = i >= rings.length - 2 ? ink : steps[i] < 1.16 ? 0xf6631e : trim
      const u = 0.19 + (0.29 * k) / loop.length,
        v = 0.19 + (0.29 * (k + 1)) / loop.length
      const h = 0.55 + 0.19 * steps[i - 1],
        j = 0.55 + 0.19 * steps[i]
      m.quad(a[l], a[k], b[k], b[l], color, [v, h], [u, h], [u, j], [v, j], 12)
    }
}

function jersey(m, clock, lower, arms) {
  // Curved waist and ribcage, sloping shoulders and a sewn collar.
  const rows = [
    [-0.056, 0.204, 0.173, 0.018],
    [-0.049, 0.203, 0.172, 0.018],
    [-0.032, 0.201, 0.169, 0.018],
    [0.018, 0.199, 0.168, 0.011],
    [0.084, 0.188, 0.148, 0.009],
    [0.15, 0.176, 0.137, 0.007],
    [0.235, 0.169, 0.127, 0.003],
    [0.285, 0.177, 0.138, 0.002],
    [0.343, 0.184, 0.143, 0.002],
    [0.378, 0.19, 0.139, 0.003],
    [0.413, 0.193, 0.134, 0.004],
    [0.452, 0.197, 0.118, 0.003],
    [0.488, 0.187, 0.107, 0.003],
    [0.522, 0.167, 0.093, 0.001],
    [0.543, 0.118, 0.078, 0],
    [0.552, 0.07, 0.064, 0],
  ]
  // Remove two side panels between the armpits and the collar. Each
  // sleeve starts on the exact boundary of its opening, in shirt space.
  const count = m.mobile ? 32 : 48,
    bottom = 8,
    top = 14,
    radius = count / 8
  function at(u, i) {
    const [y, w, r, offset] = rows[i],
      t = (y + 0.092) / 0.644,
      a = u * 6.283185
    const loosen = (1 - t) ** 2
    const rip =
      0.0051 * sin(6 * a + 6.1 * t + 0.86 * loosen * sin(clock * 5.1)) +
      0.0034 * sin(a * 11 - 2 * t) +
      0.0024 * sin(28 * t + a * 6)
    const fold =
      (rip + loosen * (0.008 * sin(9 * a + 4 * t + clock * 2.68) + 0.005 * sin(a * 14 + t * 11))) *
      (1 - smooth((t - 0.69) / 0.31))
    const hem = 0.009 * loosen * (sin(a * 7 + clock * 3.1) + 0.45 * sin(a * 13 - 2.3 * clock))
    let v = [
      (w + fold) * sin(a),
      y + hem - 0.018 * smooth((t - 0.81) / 0.19) * sin(a) ** 2,
      offset + (r + fold) * cos(a),
    ]
    return lerp(v, lower(v), 0.85 * (1 - smooth((y - 0.006) / 0.221)))
  }
  const grid = rows.map((_, i) => Array.from({ length: count }, (_, k) => at(k / count - 0.5, i)))
  for (const d of eachSide) {
    const center = count / 2 + (d * count) / 4
    const loop = []
    function edge(k, i) {
      const angle = Math.atan2(k / radius, (i - (top + bottom) / 2) / ((top - bottom) / 2))
      const c = cos(angle),
        s = sin(angle)
      const pos = [d * (0.142 - 0.029 * c - 0.005 * s * s), 0.447 + 0.099 * c, 0.003 - d * 0.099 * s]
      grid[i][center + k] = pos
      loop.push({ pos, angle })
    }
    for (let k = -radius; k < radius; k++) edge(k, top)
    for (let i = top; i > bottom; i--) edge(radius, i)
    for (let k = radius; k > -radius; k--) edge(k, bottom)
    for (let i = bottom; i < top; i++) edge(-radius, i)
    sleeve(m, loop, d, arms[d])
  }
  for (let i = 1; i < rows.length; i++) {
    const a = (rows[i - 1][0] + 0.092) / 0.644,
      b = (rows[i][0] + 0.092) / 0.644
    for (let k = 0; k < count; k++) {
      if (i > bottom && i <= top && abs(((k + 0.5) % (count / 2)) - count / 4) < radius) continue
      const l = (k + 1) % count,
        u = k / count - 0.5,
        v = (k + 1) / count - 0.5
      m.quad(
        grid[i - 1][k],
        grid[i - 1][l],
        grid[i][l],
        grid[i][k],
        i === 1 ? 0xcecaba : trim,
        [u, a],
        [v, a],
        [v, b],
        [u, b],
        12,
      )
    }
  }
  m.mat = 3
  m.loft(
    [
      [0.535, 0.093, 0.08, 0, 0, 0xc9c4b5],
      [0.553, 0.083, 0.073, 0, 0, trim],
      [0.559, 0.08, 0.072, 0, 0, trim],
      [0.557, 0.05, 0.051],
    ],
    24,
  )
}
function jeans(m, a, knee, foot, lateral) {
  const thigh = norm(sub(knee, a)),
    shin = norm(sub(foot, knee))
  // Transport the plane of the knee through the full leg to keep the denim
  // seam continuous, even when the calf doubles back toward the thigh.
  const axis = cross(thigh, shin)
  let X = len(axis) < 0.002 ? norm(cross(thigh, abs(thigh[1]) > 0.86 ? [0, 0, 1] : up)) : norm(axis)
  if (dot(X, lateral) < 0) X = mul(X, -1)
  const radii = [
    0.073, 0.083, 0.093, 0.098, 0.101, 0.101, 0.099, 0.096, 0.094, 0.091, 0.086, 0.083, 0.079, 0.08, 0.078,
    0.076, 0.078, 0.078, 0.074, 0.074, 0.071, 0.071, 0.067, 0.065, 0.064, 0.063, 0.067, 0.063, 0.065, 0.062,
    0.059,
  ]
  const rings = []
  for (let i = 0; i <= 30; i++) {
    const t = i / 30,
      bend = smooth((t - 0.424) / 0.152)
    const tangent = norm(lerp(thigh, shin, bend))
    const center = t < 0.5 ? lerp(a, knee, t * 2) : lerp(knee, foot, t * 2 - 1)
    const Z = cross(tangent, X)
    const wrinkle = (0.0019 + 0.0032 * t) * sin(i * 2.02)
    const rad = radii[i] + wrinkle
    const c = i === 30 ? 0x334051 : i === 29 ? 0x48556a : i === 15 ? 0x52647f : pants
    rings.push([center, X, Z, rad, rad * (1.072 + 0.114 * cos(t * 6.28)), c, 0.004 + 0.006 * t])
  }
  sweep(m, rings, 18, 11)
}
function arm(m, a, b, w, d, hand) {
  // One continuous surface from the sleeve through the elbow to the
  // wrist, with its cross section turning through the hinge plane.
  const upper = norm(sub(b, a)),
    fore = norm(sub(w, b))
  const across = norm(cross(upper, fore))
  const rings = []
  function section(center, dir, width, depth, col = ink) {
    rings.push([center, across, cross(dir, across), width * 1.12, depth * 1.14, col, 0.0035])
  }
  section(lerp(a, b, 0.45), upper, 0.055, 0.055)
  section(lerp(a, b, 0.623), upper, 0.057, 0.055, 0xfd6518)
  section(lerp(a, b, 0.712), upper, 0.055, 0.056)
  const approach = shift(b, upper, -0.056),
    depart = shift(b, fore, 0.056)
  const elbowSteps = m.mobile ? 4 : 8
  for (let k = 0; k <= elbowSteps; k++) {
    const t = k / elbowSteps,
      curve = sin(t * Math.PI)
    const center = lerp(lerp(approach, b, t), lerp(b, depart, t), t)
    const tangent = norm(lerp(upper, fore, t))
    section(center, tangent, 0.048 - 0.005 * curve, 0.047 - 0.003 * curve)
  }
  for (const [t, width, depth, col] of [
    [0.283, 0.048, 0.046],
    [0.389, 0.046, 0.043],
    [0.55, 0.041, 0.038, 0xd8591d],
    [0.72, 0.036, 0.034, 0xe6dfd1],
    [0.845, 0.031, 0.031],
    [0.86, 0.036, 0.035, ink],
    [0.906, 0.037, 0.036, ink],
    [0.926, 0.036, 0.036, 0x47444a],
    [1, 0.037, 0.033, black],
    [1.041, 0.031, 0.031, ink],
  ])
    section(lerp(b, w, t), fore, width, depth, col)
  sweep(m, rings, 18, 3)
  glove(m, w, hand, d)
}
function gloveFrame(hand) {
  const finger = norm(hand.finger)
  const axis = mul(hand.normal, -1)
  const X = norm(cross(finger, axis)),
    Y = norm(cross(X, finger))
  return [X, Y, mul(finger, -1)]
}
function glove(m, w, hand, d) {
  const down = hand.down || 0
  const base = m.map
  const local = axes(w, ...gloveFrame(hand))
  m.map = base ? (v) => base(local(v)) : local
  m.mat = 3
  m.oval([0, 0.001, -0.046], 0.051, 0.031, 0.071, ink, 16, 9)
  m.oval([0, 0.001, -0.088], 0.048, 0.022, 0.026, ink, 14, 6)
  m.oval([0, 0.018, -0.049], 0.043, 0.017, 0.046, 0x292934, 10, 5)
  for (let k = 0; k < 4; k++) {
    const x = (k - 1.5) * 0.021
    let l = [0.069, 0.084, body.hand - 0.097, 0.078][d > 0 ? 3 - k : k]
    const curl = (0.019 + 0.048 * hand.curl) * (1 - down) + 0.003 * down
    const p = [x, 0, -0.091],
      q = [x * 1.12, -curl * 0.27, -0.092 - l * 0.52],
      e = [x * 1.14, -curl, -0.092 - l * (1 - 0.47 * (hand.curl || 0))]
    m.tube(p, q, 0.012, 0.011, ink, 7)
    m.tube(q, e, 0.011, 0.009, black, 7)
    m.oval(e, 0.009, 0.009, 0.009, black, 7, 4)
  }
  m.tube([-0.032 * d, 0, -0.035], [-0.067 * d, -0.014, -0.089], 0.022, 0.013, ink, 8)
  m.map = base
}
// Reuse shared vertex indices while recalculating normals in each new pose.
export function smoothBody(m) {
  const v = m.data
  if (!m.groups || m.groupSize !== m.n) {
    const groups = new Map()
    for (let i = 0; i < m.n; i += 12) {
      if (v[i + 9] < 2) continue
      const key = v[i] + ',' + v[i + 1] + ',' + v[i + 2]
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key).push(i + 3)
    }
    const packed = []
    for (const group of groups.values()) if (group.length > 1) packed.push(group.length, ...group)
    m.groups = new Uint32Array(packed)
    m.groupSize = m.n
  }
  const groups = m.groups
  for (let j = 0; j < groups.length;) {
    const end = j + 1 + groups[j]
    let x = 0,
      y = 0,
      z = 0
    for (let k = ++j; k < end; k++) {
      const i = groups[k]
      x += v[i]
      y += v[i + 1]
      z += v[i + 2]
    }
    const scale = 1 / (sqrt(x * x + y * y + z * z) || 1)
    x *= scale
    y *= scale
    z *= scale
    for (; j < end; j++) {
      const i = groups[j]
      if (v[i] * x + v[i + 1] * y + v[i + 2] * z > 0.52) {
        v[i] = x
        v[i + 1] = y
        v[i + 2] = z
      }
    }
  }
}
export function drawBody(m, j, clock, pose) {
  const parent = m.map
  const local = (frame) => {
    m.map = parent ? (q) => parent(frame(q)) : frame
  }
  const mid = lerp(j.s1, j['s-1'], 0.5)
  const Y = norm(sub(mid, j.hip)),
    Z = norm(cross(sub(j.s1, j['s-1']), Y)),
    X = cross(Y, Z)
  const chest = axes(j.hip, X, Y, Z)
  const pelX = norm(sub(j.p1, j['p-1']))
  const pelZ = pose.pelvis?.[2] || norm(cross(pelX, lerp(Y, up, 0.59))),
    pelY = cross(pelZ, pelX)

  // Transport the hem from ribcage space to the waistband. Keep the
  // pelvis volume below the shirt as the lumbar joint flexes.
  const waistY = norm(lerp(pelY, Y, 0.32)),
    waistZ = norm(cross(X, waistY)),
    waistX = cross(waistY, waistZ)
  const waist = axes(j.hip, waistX, waistY, waistZ)
  function lower(v) {
    const q = sub(waist(v), j.hip)
    return [dot(X, q), dot(Y, q), dot(Z, q)]
  }
  local(waist)
  m.mat = 11
  m.loft(
    [
      [-0.113, 0.054, 0.063, 0, 0.021, pants],
      [-0.089, 0.129, 0.113, 0, 0.016, pants],
      [-0.035, 0.161, 0.128, 0, 0.013, pants],
      [0.011, 0.161, 0.124, 0, 0.008, pants],
      [0.052, 0.149, 0.106, 0, 0.001, 0x3b485a],
      [0.061, 0.145, 0.101, 0, 0, 0x384455],
      [0.066, 0.01, 0.012],
    ],
    22,
  )
  local(chest)
  const arms = {}
  for (const d of eachSide) {
    const arm = norm(sub(j['e' + d], j['s' + d]))
    arms[d] = [dot(X, arm), dot(Y, arm), dot(Z, arm)]
  }
  jersey(m, clock, lower, arms)
  m.map = parent
  along(
    m,
    mid,
    j.head,
    [
      [0.02, 0.076, 0.074, skin],
      [0.33, 0.064, 0.063, skin],
      [0.71, 0.058, 0.056, skin],
      [0.91, 0.061, 0.056, skin],
    ],
    16,
  )
  const head = pose.head
  local(axes(j.head, head.x, head.y, head.z))
  helmet(m)
  m.map = parent
  for (const d of eachSide) {
    const foot = j['f' + d],
      knee = j['k' + d]
    arm(m, j['s' + d], j['e' + d], j['w' + d], d, pose.hands[d])
    jeans(m, j['p' + d], knee, foot, pelX)
    m.mat = 3
    m.oval(foot, 0.05, 0.051, 0.052, black, 12, 6)
    const shoe = pose.feet[d]
    local(axes(shoe.root, shoe.across, shoe.up, mul(shoe.toe, -1)))
    m.mat = 3
    sneaker(m)
    m.map = parent
  }
}
