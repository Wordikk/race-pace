import { seconds, sourceLabel, time, type Comparison, type Series } from '../../data'
import { tyreColors } from '../tyres/tyres'

export const EXPORT_WIDTH = 1200
export const EXPORT_PAD = 36
export const EXPORT_SECTION_GAP = 48
export const SYNTHETIC_LABEL = 'Synthetic data'
export const SYNTHETIC_NOTE = 'Simulated timing and tyre strategies, not race results.'
const DISCLAIMER = 'Independent motorsport analysis. Not affiliated with Formula 1 or the FIA.'

export type ExportDriver = {
  code: string
  name: string
  team: string
  median: string
  stints: { from: number; to: number; compound: string }[]
  pits: number[]
}

export type ExportInput = {
  race: string
  year: number
  drivers: [ExportDriver, ExportDriver]
  from: number
  to: number
  range: string
  filtered: boolean
  sampleSize: number
  rangeSize: number
  lapCounts: string
  medians: [string, string]
  delta: string
  strategy: string
  sourceLabel: string
  sourceNote: string
}

const raceTitle = (comparison: Comparison) =>
  comparison.race.name.includes(String(comparison.race.year))
    ? comparison.race.name
    : `${comparison.race.name} ${comparison.race.year}`

const visibleStints = (series: Series, from: number, to: number) =>
  series.stints
    .filter((stint) => stint.to >= from && stint.from <= to)
    .map((stint) => ({
      from: Math.max(stint.from, from),
      to: Math.min(stint.to, to),
      compound: stint.compound || 'Unknown'
    }))

const driverInput = (series: Series, from: number, to: number): ExportDriver => ({
  code: series.code,
  name: series.name,
  team: series.team,
  median: time(series.medianMs),
  stints: visibleStints(series, from, to),
  pits: series.pits.filter((pit) => pit.lap >= from && pit.lap <= to).map((pit) => pit.lap)
})

const deltaText = (comparison: Comparison) => {
  const { deltaMs, driverA, driverB } = comparison
  if (deltaMs === null) return 'No common laps'
  if (deltaMs === 0) return 'Equal pace'
  const faster = deltaMs < 0 ? driverA : driverB
  return `${faster.code} ${seconds(Math.abs(deltaMs))} faster`
}

export const exportInput = (comparison: Comparison): ExportInput => {
  const rangeSize = comparison.to - comparison.from + 1
  const driverA = driverInput(comparison.driverA, comparison.from, comparison.to)
  const driverB = driverInput(comparison.driverB, comparison.from, comparison.to)
  const strategy = [driverA, driverB]
    .map((driver) => {
      const stints = driver.stints.map((stint) => `${stint.compound} ${stint.from}–${stint.to}`).join(', ')
      const pits = driver.pits.length ? `pits ${driver.pits.join(', ')}` : 'no pits'
      return `${driver.code}: ${stints || 'no stints'} · ${pits}`
    })
    .join(' | ')
  return {
    race: raceTitle(comparison),
    year: comparison.race.year,
    drivers: [driverA, driverB],
    from: comparison.from,
    to: comparison.to,
    range: `Laps ${comparison.from}–${comparison.to}`,
    filtered: comparison.filtered,
    sampleSize: comparison.sampleSize,
    rangeSize,
    lapCounts: `${comparison.sampleSize} of ${rangeSize} laps included`,
    medians: [driverA.median, driverB.median],
    delta: deltaText(comparison),
    strategy,
    sourceLabel: sourceLabel(comparison.race.source),
    sourceNote: comparison.race.source === 'synthetic' ? SYNTHETIC_NOTE : 'Data provided by OpenF1.'
  }
}

export const exportFilename = (comparison: Comparison) =>
  `race-pace-${comparison.race.id}-${comparison.driverA.code.toLowerCase()}-${comparison.driverB.code.toLowerCase()}-laps-${comparison.from}-${comparison.to}.png`

const wrap = (ctx: CanvasRenderingContext2D, text: string, maxWidth: number) => {
  const words = text.split(' ')
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width <= maxWidth) line = next
    else {
      if (line) lines.push(line)
      line = word
    }
  }
  if (line) lines.push(line)
  return lines
}

const drawStrategy = (
  ctx: CanvasRenderingContext2D,
  driver: ExportDriver,
  from: number,
  to: number,
  x: number,
  y: number,
  width: number
) => {
  ctx.fillStyle = '#f4f6fb'
  ctx.font = '700 28px "Barlow Condensed", sans-serif'
  ctx.fillText(driver.code, x, y + 28)
  const barX = x + 72
  const barW = width - 72
  const span = Math.max(1, to - from + 1)
  ctx.fillStyle = '#0d0f13'
  ctx.fillRect(barX, y, barW, 40)
  for (const stint of driver.stints) {
    const left = barX + ((stint.from - from) / span) * barW
    const stintW = ((stint.to - stint.from + 1) / span) * barW
    ctx.fillStyle = tyreColors[stint.compound] ?? '#99a1af'
    ctx.fillRect(left, y, Math.max(2, stintW), 40)
    if (stintW > 48) {
      ctx.fillStyle = '#0d0f13'
      ctx.font = '700 18px "Inter Variable", sans-serif'
      ctx.fillText(stint.compound === 'Unknown' ? '?' : stint.compound[0], left + 10, y + 27)
    }
  }
  for (const lap of driver.pits) {
    const px = barX + ((lap - from + 0.5) / span) * barW
    ctx.save()
    ctx.translate(px, y + 20)
    ctx.rotate(Math.PI / 4)
    ctx.fillStyle = '#0d0f13'
    ctx.fillRect(-6, -6, 12, 12)
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 2
    ctx.strokeRect(-6, -6, 12, 12)
    ctx.restore()
  }
}

export const renderComparison = async (comparison: Comparison) => {
  const input = exportInput(comparison)
  await document.fonts.ready
  const measure = document.createElement('canvas').getContext('2d')
  if (!measure) throw new Error('Canvas is unavailable')

  measure.font = '700 56px "Barlow Condensed", sans-serif'
  const raceLines = wrap(measure, input.race.toUpperCase(), EXPORT_WIDTH - 160)
  measure.font = '500 20px "Inter Variable", sans-serif'
  const strategyLines = wrap(measure, input.strategy, EXPORT_WIDTH - 144)

  const afterRace = 200 + raceLines.length * 60
  const cardY = afterRace + 80
  const strategyTextY = cardY + 548
  const footerY = strategyTextY + strategyLines.length * 28 + EXPORT_SECTION_GAP
  const lastBaseline = footerY + 68
  measure.font = '500 16px "Inter Variable", sans-serif'
  const metrics = measure.measureText(DISCLAIMER)
  const descent = Math.max(metrics.actualBoundingBoxDescent || 0, 6)
  const lastTextBottom = lastBaseline + descent
  // Outer margin matches the frame inset; keep the same pad inside the frame under the last line.
  const height = Math.ceil(lastTextBottom + EXPORT_PAD + EXPORT_PAD)

  const canvas = document.createElement('canvas')
  canvas.width = EXPORT_WIDTH
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas is unavailable')

  ctx.fillStyle = '#0d0f13'
  ctx.fillRect(0, 0, EXPORT_WIDTH, height)
  ctx.fillStyle = '#16191f'
  ctx.fillRect(EXPORT_PAD, EXPORT_PAD, EXPORT_WIDTH - EXPORT_PAD * 2, height - EXPORT_PAD * 2)
  ctx.strokeStyle = '#30343e'
  ctx.lineWidth = 2
  ctx.strokeRect(EXPORT_PAD, EXPORT_PAD, EXPORT_WIDTH - EXPORT_PAD * 2, height - EXPORT_PAD * 2)

  ctx.fillStyle = '#c0fa54'
  ctx.font = '700 28px "Barlow Condensed", sans-serif'
  ctx.fillText('RACEPACE', 72, 96)
  ctx.fillStyle = '#a4acbb'
  ctx.font = '600 22px "Inter Variable", sans-serif'
  ctx.fillText('Driver comparison', 72, 132)

  ctx.fillStyle = '#f4f6fb'
  ctx.font = '700 56px "Barlow Condensed", sans-serif'
  raceLines.forEach((line, index) => ctx.fillText(line, 72, 200 + index * 60))

  ctx.fillStyle = '#a4acbb'
  ctx.font = '600 24px "Inter Variable", sans-serif'
  ctx.fillText(`${input.range} · ${input.filtered ? 'Clean laps' : 'All laps'}`, 72, afterRace + 8)
  ctx.fillText(input.lapCounts, 72, afterRace + 44)

  const cardW = (EXPORT_WIDTH - 168) / 2
  input.drivers.forEach((driver, index) => {
    const x = 72 + index * (cardW + 24)
    ctx.fillStyle = '#0d0f13'
    ctx.fillRect(x, cardY, cardW, 220)
    ctx.fillStyle = comparison[index ? 'driverB' : 'driverA'].color
    ctx.fillRect(x, cardY, cardW, 8)
    ctx.fillStyle = '#f4f6fb'
    ctx.font = '700 48px "Barlow Condensed", sans-serif'
    ctx.fillText(driver.code, x + 24, cardY + 68)
    ctx.fillStyle = '#a4acbb'
    ctx.font = '500 22px "Inter Variable", sans-serif'
    ctx.fillText(driver.name, x + 24, cardY + 104)
    ctx.fillText(driver.team, x + 24, cardY + 134)
    ctx.fillStyle = '#f4f6fb'
    ctx.font = '700 40px "Barlow Condensed", sans-serif'
    ctx.fillText(driver.median, x + 24, cardY + 188)
    ctx.fillStyle = '#a4acbb'
    ctx.font = '500 18px "Inter Variable", sans-serif'
    ctx.fillText('Median lap', x + 200, cardY + 186)
  })

  ctx.fillStyle = '#c0fa54'
  ctx.font = '700 42px "Barlow Condensed", sans-serif'
  ctx.fillText(input.delta, 72, cardY + 280)
  ctx.fillStyle = '#a4acbb'
  ctx.font = '500 22px "Inter Variable", sans-serif'
  ctx.fillText(`Medians ${input.medians[0]} · ${input.medians[1]}`, 72, cardY + 318)

  ctx.fillStyle = '#f4f6fb'
  ctx.font = '700 32px "Barlow Condensed", sans-serif'
  ctx.fillText('TYRE STRATEGY', 72, cardY + 380)
  drawStrategy(ctx, input.drivers[0], input.from, input.to, 72, cardY + 408, EXPORT_WIDTH - 144)
  drawStrategy(ctx, input.drivers[1], input.from, input.to, 72, cardY + 468, EXPORT_WIDTH - 144)
  ctx.fillStyle = '#a4acbb'
  ctx.font = '500 20px "Inter Variable", sans-serif'
  strategyLines.forEach((line, index) => {
    ctx.fillText(line, 72, strategyTextY + index * 28)
  })

  ctx.fillStyle = comparison.race.source === 'synthetic' ? '#fcd34d' : '#a4acbb'
  ctx.font = '700 28px "Inter Variable", sans-serif'
  ctx.fillText(input.sourceLabel, 72, footerY)
  ctx.fillStyle = '#a4acbb'
  ctx.font = '500 20px "Inter Variable", sans-serif'
  ctx.fillText(input.sourceNote, 72, footerY + 36)
  ctx.fillStyle = '#6b7280'
  ctx.font = '500 16px "Inter Variable", sans-serif'
  ctx.fillText(DISCLAIMER, 72, lastBaseline)

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('PNG encoding failed')
  return { blob, input, filename: exportFilename(comparison), height, footerY, lastTextBottom }
}
