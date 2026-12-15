import type { Series } from '../../data'

export const tyreColors: Record<string, string> = {
  HARD: '#f1f4fa',
  MEDIUM: '#ffd354',
  SOFT: '#ff636b',
  INTERMEDIATE: '#60d893',
  WET: '#65b4ff'
}

export const compoundAt = (series: Series, lap: number) =>
  series.stints.find((stint) => stint.from <= lap && stint.to >= lap)?.compound || 'Unknown'
