import { clamp, mix, smooth } from './mesh.js'

// Longitudinal distance, lateral offset, elevation and radius, in metres.
export const gates = [
  [126, 18, 388, 30],
  [235, 42, 330, 27],
  [354, 0, 282, 26],
  [475, -40, 245, 26],
  [590, -5, 206, 26],
  [718, 39, 224, 29],
  [833, 4, 187, 28],
  [955, -37, 116, 28],
  [1050, -10, 73, 30],
]
export const quota = 6
export const penalty = 3
export const passCenter = (s) =>
  mix(50 * Math.sin((s - 103) * 0.0128) * smooth((s - 52) / 118), 24, smooth((s - 970) / 230))
export const passWidth = (s) =>
  33 +
  6 * Math.cos(s * 0.026) +
  28 * (1 - smooth((s - 90) / 130)) -
  8 * Math.exp(-(((s - 472) / 62) ** 2)) -
  9 * Math.exp(-(((s - 720) / 58) ** 2)) +
  (80 + Math.max(0, s - 1040) * 0.6) * smooth((s - 966) / 138)
export const ridge = (s) => 208 * Math.exp(-(((s - 695) / 44) ** 2))
export const updraft = (s) => 0.39 * Math.exp(-(((s - 770) / 67) ** 2))
export const gateTime = (f) => f.time + penalty * (gates.length - f.gates)
export const qualified = (f) => f.end === 'Landed' && f.gates >= quota

// Aim through the next bend instead of turning at a gate's centre.
// Only the HUD reads this value. It never steers either pilot.
export function steering(f) {
  const look = f.deployed ? 100 : 78
  const target = f.s > 1060 ? 24 : passCenter(f.s + look)
  const error = Math.atan2(target - f.x, look) - f.yaw
  return clamp(3.5 * error - 0.35 * f.bank, -1, 1)
}
export function directions(f) {
  const gate = gates[f.next],
    turn = steering(f)
  const distance = Math.max(0, Math.round((gate?.[0] ?? 1380) - f.s))
  let label = 'Straight',
    arrow = 'ahead'
  if (Math.abs(turn) > 0.28) {
    arrow = turn < 0 ? 'left' : 'right'
    label = turn < 0 ? 'Bank left' : 'Bank right'
  }
  let advice = '',
    urgent = false
  if (f.deployed) {
    if (f.opening < 1.65) advice = 'Opening chute'
    else if (f.clearance < 11) advice = 'Brake for landing'
    else if (f.s < 1050) advice = 'Steer through the gap'
    else advice = 'Aim for the island'
  } else if (f.s >= 1000 || (f.s > 833 && f.y < 76)) {
    advice = 'Open your parachute'
    urgent = true
  } else if (f.climbQueued) advice = 'Climb starts at 140 km/h'
  else if (f.s >= 555 && f.s < 685 && f.y < 222 && !f.pullTime && f.pitch < 0.5 && f.verticalSpeed < 2) {
    advice = 'Climb over the ridge'
    urgent = true
  } else if (f.pullTime > 0) advice = f.verticalSpeed > 0 ? 'Climbing' : 'Pulling up'
  else if (f.s > 665 && f.s < 820 && f.y > 199) advice = 'Ridge lift'
  else if (f.time < 2.2) advice = 'Free fall'
  else if (gate && f.s > 140 && distance > 45 && f.s < 960) {
    const delta = f.y - (distance * Math.tan(f.gamma)) / Math.max(0.6, Math.cos(f.yaw)) - gate[2]
    if (delta > gate[3] * 1.3 && f.s < 530) advice = 'Dive gently'
    if (delta < -gate[3] && f.s < 510) advice = 'Pull up gently'
  }
  return { turn, label, arrow, distance, advice, urgent }
}
