import { gates, passCenter } from './course.js'
import { Mesh, random, side, shift, up, mul, cos, sin, mix, TAU } from './mesh.js'
import { height, width, center, terrain, floorAt, rings, islandHeight, landing, stream } from './dynamics.js'
const slate = 0xc9c7bd
function pine(m, x, y, z, h, r) {
  m.mat = 5
  const w = h * (0.11 + 0.077 * r()),
    d = r(),
    u = 0.3 * (d - 0.5)
  const color = [0.076 + 0.049 * d, 0.174 + 0.091 * d, 0.138 + 0.059 * d]
  let rows = m.mobile ? 2 : 3
  for (let k = 0; k < rows; k++) {
    const t = k / rows
    const top = [x + u * (k + 1), y + Math.min(1, t + 0.52) * h, z]
    const foot = (j) => [
      x + w * (1 - t) * cos((j * TAU) / 4),
      y + (0.12 + 0.74 * t + r() * 0.08) * h,
      z + w * (1 - t) * sin((j * TAU) / 4),
    ]
    let a = foot(0)
    for (let j = 1; j <= 4; j++) {
      const b = foot(j)
      m.tri(a, b, top, mul(color, 0.68 + 0.57 * r() + 0.32 * t))
      a = b
    }
  }
}
export function gorge(mobile, pass = false) {
  const m = new Mesh(mobile),
    r = random(950)
  // Variation along the height contours gives each buttress a distinct skyline.
  for (let side of [-1, 1]) {
    let prev
    for (let s = -180; s <= 2230; s += mobile ? 7 : 4) {
      const w = width(s, pass)
      const row = [
        0,
        w * (pass ? 0.38 : 0.25),
        w * (pass ? 0.58 : 0.55),
        w * 0.74,
        w * 0.9,
        w,
        ...(pass ? [w + 2, w + 4] : []),
        w + 6,
        ...(pass ? [w + 9, w + 11] : []),
        w + 13,
        w + 21,
        w + 28,
        w + 38,
        w + 46,
        w + 55,
        w + 67,
        w + 79,
        w + 90,
        w + 101,
        w + 110,
        w + 119,
        w + 130,
        w + 147,
        w + 165,
        w + 187,
        w + 210,
        w + 241,
        w + 278,
        w + 338,
        w + 430,
        w + 535,
        w + 830,
        w + 1170,
      ].map((off, k) => {
        const x =
          center(s, pass) +
          side * off +
          (k < 5 ? stream(s) * (pass ? 0.39 : 1) * (1 - Math.min(1, off / w)) : 0)
        const y = terrain(x, s, pass)
        return [x, y, -s]
      })
      const bank = row[0].slice()
      if (s < 645 || pass) {
        const span =
          (7 + 2.2 * sin(s * 0.051) + 1.7 * cos(s * 0.089)) *
          (pass ? 0.48 * Math.max(0.001, Math.min(1, (630 - s) / 45)) : 1)
        const offset = side * span
        row.splice(
          1,
          0,
          [bank[0] + offset, bank[1] + 0.18, -s],
          [bank[0] + offset * 1.32, bank[1] + 1.15, -s],
        )
      }
      if (prev && prev.length === row.length)
        for (let k = 1; k < row.length; k++) {
          if (k === 1 && s < (pass ? 630 : 645)) {
            m.quad(prev[0], prev[1], row[1], row[0], 0x51a59e, [0, 0], [1, 0], [1, 0], [0, 0], 15)
            continue
          }
          m.mat = 1
          m.tri(prev[k - 1], prev[k], row[k], slate)
          m.tri(prev[k - 1], row[k], row[k - 1], slate)
        }
      prev = row
      for (let j = 0; j < (mobile ? 6 : 12); j++) {
        const z = -s - r() * 6,
          off = w * (0.28 + r() * 0.74),
          x = center(s, pass) + side * off,
          y = floorAt(x, -z, pass)
        if (
          y > 3 &&
          (!pass || y < 205) &&
          s < 650 &&
          Math.abs(x - center(s, pass) - stream(s) * (pass ? 0.39 : 1)) > (pass ? 7 : 13)
        )
          pine(m, x, y - 3, z, 7 + r() * 18, r)
        if (j < 4 && s < 1470) {
          const a = row[17 + Math.floor(r() * 9)]
          if (a[1] > 6 && a[1] < 610) pine(m, a[0], a[1] - 2, a[2], 6 + r() * 14, r)
        }
      }
    }
  }
  // Layered ridgelines around the open water.
  m.mat = 6
  for (let layer = 0; layer < 3; layer++) {
    let prev
    for (let j = 0; j <= 168; j++) {
      const a = (TAU * j) / 168,
        radius = 2200 + layer * 920 + 185 * sin(9 * a + layer)
      const peak = 560 + layer * 421 + 182 * sin(9 * a + layer * 3) + 230 * sin(17 * a + layer) + r() * 165
      const row = []
      for (let k = 0; k <= 8; k++) {
        const y = peak * (k / 8) - 22,
          d = radius - 440 + 63 * k + 128 * sin(3 * a + k * 0.53) + r() * 43
        row.push([d * sin(a), y, -645 - d * cos(a)])
      }
      if (prev)
        for (let j = 1; j < row.length; j++) m.quad(prev[j - 1], prev[j], row[j], row[j - 1], 0x536877)
      prev = row
    }
  }
  return m
}
export function ledge(mobile) {
  const m = new Mesh(mobile),
    r = random(50)
  m.mat = 2
  // Irregular lip beneath the jumping feet.
  let prev
  for (let i = -30; i <= 30; i++) {
    const x = i * 0.39,
      top = height - 0.026 * Math.abs(x) + 0.15 * Math.max(0, Math.abs(x) - 1.4) * sin(i * 9)
    const edge = -0.49 + 0.025 * x * x + r() * 0.09
    const row = [
      [x, height - 355, edge + 1.9],
      [x, top - 12 - r() * 5, edge - 1.1],
      [x, top - 0.28 - r() * 0.23, edge - 0.09],
      [x, top, edge + 0.17],
      [x, top + r() * 0.025, 1],
      [x, top + 0.17 * r(), 3.8],
      [x, top + 0.58 * r(), 14],
    ]
    if (prev) for (let j = 1; j < row.length; j++) m.quad(prev[j - 1], prev[j], row[j], row[j - 1], 0xdddad4)
    prev = row
  }
  for (let i = 0; i < (mobile ? 100 : 240); i++) {
    let x = (r() - 0.5) * 15,
      z = -0.14 + 0.049 * x * x + r() * 3.6
    if (Math.abs(x) < 0.5 && z < 0.75) continue
    const size = 0.019 + 0.32 * r() ** 3 + 0.22 * (Math.abs(x) > 1.6)
    m.oval([x, height - 0.02 * Math.abs(x), z], size * 1.5, size * 0.63, size, slate, 6, 4, 0.28, r)
    if (i % 3 === 0) {
      m.mat = 5
      for (let j = 0; j < 20; j++) {
        let b = [x + r() * 0.36, height - 0.06, z + r() * 0.3]
        m.tri(
          b,
          [b[0] + 0.021, b[1], b[2] + 0.023],
          [b[0] + 0.31 * r(), b[1] + 0.06 + r() * 0.32, b[2] - 0.24 * r()],
          r() < 0.5 ? 0xb4884a : 0xa3935d,
        )
      }
      m.mat = 2
    }
  }
  return m
}
export function gateMesh(index, mobile, pass = false) {
  const m = new Mesh(mobile)
  const [s, x, y, r] = (pass ? gates : rings)[index]
  m.mat = 13
  for (let i = 0; i < 72; i++) {
    const start = (i * TAU) / 72,
      end = ((i + 1) * TAU) / 72
    const point = (a, rad) => [x + rad * sin(a), y + rad * cos(a), -s]
    const flash = i % 18 === 0 || i % 18 === 17
    m.quad(
      point(start, r),
      point(end, r),
      point(end, r - (flash ? 2.6 : 1.17)),
      point(start, r - (flash ? 2.6 : 1.17)),
      flash ? 0xfff5c2 : pass && index === 5 ? 0x46ffcf : 0xff641a,
    )
    if (i % 18 === 0) {
      m.tri(point(start - 0.083, r + 3), point(start + 0.083, r + 3), point(start, r - 1.7), 0xffedbb)
    }
  }
  return m
}

function cabin(m, x, y, z, s, color) {
  m.mat = 3
  const point = (a, b, c) => [x + a * s, y + b * s, z + c * s]
  const box = (o, a, b, c, tint) => m.box(o, [a * s, 0, 0], [0, b * s, 0], [0, 0, c * s], tint)
  box(point(0, 1.35, 0), 3.6, 1.4, 2.4, color)
  for (let k of [-1, 1]) {
    m.tri(point(3.61 * k, 2.7, -2.38), point(3.61 * k, 2.7, 2.38), point(3.61 * k, 4.23, 0), color)
    m.quad(
      point(-3.95, 4.32, 0),
      point(3.95, 4.32, 0),
      point(3.95, 2.46, k * 2.83),
      point(-3.95, 2.46, k * 2.83),
      0x24313b,
    )
    for (let j of [-2.45, 0, 2.45]) {
      box(point(j, 1.6, 2.415 * k), 0.61, 0.66, 0.066, 0xdcd7c1)
      box(point(j, 1.6, 2.485 * k), 0.51, 0.56, 0.017, 0x283743)
    }
    for (let j of [-1, 1]) box(point(3.57 * k, 1.4, 2.38 * j), 0.11, 1.49, 0.11, 0xe6dbca)
  }
  box(point(1.72, 4, 0), 0.27, 1.1, 0.32, 0x773d2b)
}
export function shore(mobile) {
  const m = new Mesh(mobile),
    r = random(281)
  const [x, s] = landing
  const circle = (rad, a) => [x + 143 * rad * cos(a), islandHeight(rad), -s + 232 * rad * sin(a)]
  m.mat = 1
  let prev
  for (let rad of [0, 0.22, 0.53, 0.7, 0.8, 0.84, 0.88, 0.92, 0.94, 0.96, 0.98, 1, 1.024]) {
    let row = []
    for (let j = 0; j <= 96; j++) {
      let a = (TAU * j) / 96,
        p = circle(rad, a)
      row.push(p)
      if (j && prev) {
        m.mat = rad > 0.915 ? 2 : 1
        m.quad(prev[j - 1], prev[j], row[j], row[j - 1], rad > 0.915 ? 0xffd790 : slate)
      }
    }
    prev = row
  }
  // Windsocks, hangars and a painted landing circle.
  m.mat = 3
  for (let k = 0; k < 96; k++) {
    const v = (i, r) => [x + r * cos((i * TAU) / 96), 5.52, -s + r * sin((i * TAU) / 96)]
    for (const [inner, outer, c] of [
      [0.01, 5, 0xff450b],
      [5, 10.4, 0xf6f0da],
      [10.4, 16, 0xee4714],
      [16, 19, 0xf6f0da],
    ])
      m.quad(v(k, inner), v(k, outer), v(k + 1, outer), v(k + 1, inner), c)
  }
  for (const d of [-1, 1]) {
    const pole = [x + 31 * d, 5.4, -s + 6]
    m.tube(pole, shift(pole, up, 9), 0.087, 0.065, 0xd4d5c8)
    let a = shift(pole, up, 9)
    for (let i = 0; i < 5; i++) {
      let b = [a[0] + 0.74, a[1] - 0.057 * i, a[2] + 0.21]
      m.tube(a, b, 0.53 - i * 0.064, 0.53 - (i + 1) * 0.064, i % 2 ? 0xf3ecd8 : 0xff4c14, 9)
      a = b
    }
  }
  for (let i = 0; i < 9; i++)
    cabin(m, x - 89 + 8 * sin(i), 5.38, -s + 90 - i * 21, 1.1 + r() * 0.48, i % 3 ? 0xa2321a : 0xf4daae)
  for (let i = 0; i < (mobile ? 250 : 535); i++) {
    const a = r() * TAU,
      rad = 0.5 + 0.35 * r()
    const [u, y, z] = circle(rad, a)
    if (Math.abs(u - x) > 67 && Math.abs(z + s) < 144 && u < x + 81) continue
    if (u > x + 56 || z < -s - 110 || u < x - 92) pine(m, u, y - 2, z, 6 + 18 * r(), r)
  }
  for (const [dx, dz, w] of [
    [-310, -575, 122],
    [171, -539, 94],
    [520, -803, 195],
    [-126, -949, 268],
    [137, -1352, 190],
    [-665, -1269, 300],
  ]) {
    m.mat = 1
    let base
    for (let i = 0; i <= 9; i++) {
      const row = []
      for (let j = 0; j <= 41; j++) {
        const a = (j * TAU) / 41,
          q = w * (1 - i / 9) * (0.88 + 0.13 * sin(6 * a) + 0.04 * cos(9 * a))
        let p = [
          x + dx + q * cos(a),
          -9 + w * 0.29 * (i / 9) * (0.91 + 0.13 * sin(2 * a) + r() * 0.16),
          -s + dz + q * 0.65 * sin(a),
        ]
        row.push(p)
        if (base && j) m.quad(base[j - 1], base[j], row[j], row[j - 1], slate)
      }
      base = row
    }
  }
  return m
}

// The individual marks lead into the ring, leaving the flying line clear.
export function trail(i, mobile) {
  const m = new Mesh(mobile)
  const [s, x, y, r] = gates[i],
    [s0, x0, y0] = gates[i - 1] ?? [20, 0, 515]
  m.mat = 13.25
  for (let n = 1; n < 8; n++) {
    const k = n / 8,
      d = mix(s0, s, k),
      center = passCenter(d) * 0.72 + mix(x0, x, k) * 0.28
    const altitude = mix(y0, y, k) - 0.44 * r
    const ahead = passCenter(d + 1) - passCenter(d - 1)
    const dx = 1 / Math.hypot(1, ahead * 0.5),
      dz = dx * ahead * 0.5
    const v = (w, h) => [center + w * dx, altitude + h, -d + w * dz]
    const c = i === 5 ? 0x6affd3 : 0xffc561
    for (let sign of [-1, 1]) m.quad(v(0, 0.75), v(sign * 2.05, -0.28), v(sign * 2.05, -0.93), v(0, 0.02), c)
  }
  return m
}
