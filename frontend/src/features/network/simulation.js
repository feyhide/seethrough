import { qualities } from '../../data/catalog.js'

export function simulateNetwork(profile) {
  let time = 0
  let buffer = 6
  let quality = 1
  let estimate = 1400
  let switches = 0
  let stalls = 0
  let lastDecision = 0
  const history = []

  while (time < 60) {
    const available = profile.bandwidth(time) * (1 + (Math.random() - 0.5) * 0.12)
    const effective = available * (1 - Math.min(0.9, profile.loss / 100 * 8)) / (1 + profile.delay / 1200)
    estimate = estimate * 0.72 + effective * 0.28
    const ratio = effective / qualities[quality].bitrate
    buffer = Math.max(0, Math.min(30, buffer + 0.25 * (ratio - 1)))
    if (buffer === 0) stalls += 1

    if (time - lastDecision >= 1) {
      lastDecision = time
      let target = 0
      qualities.forEach((item, index) => { if (item.bitrate <= estimate * 0.85) target = index })
      if (target < quality && (buffer < 12 || target < quality - 1)) {
        quality -= 1
        switches += 1
      } else if (target > quality && buffer > 10) {
        quality += 1
        switches += 1
      }
    }

    time += 0.25
    history.push({ time, available: effective, bitrate: qualities[quality].bitrate, quality, buffer })
  }

  return {
    history,
    switches,
    stalls,
    averageBitrate: history.reduce((total, point) => total + point.bitrate, 0) / history.length,
    timeAtTopQuality: history.filter(point => point.quality === 2).length / history.length * 100,
  }
}
