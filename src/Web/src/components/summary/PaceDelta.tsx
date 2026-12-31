import { seconds } from '../../data'

export const paceDeltaText = (deltaMs: number | null, codeA: string, codeB: string) => {
  if (deltaMs === null) return 'No common laps'
  if (deltaMs === 0) return 'Equal pace'
  const faster = deltaMs < 0 ? codeA : codeB
  return `${faster} ${seconds(Math.abs(deltaMs))} faster`
}

export const PaceDelta = ({
  deltaMs,
  codeA,
  codeB
}: {
  deltaMs: number | null
  codeA: string
  codeB: string
}) => {
  if (deltaMs === null) return 'No common laps'
  if (deltaMs === 0) return 'Equal pace'
  const faster = deltaMs < 0 ? codeA : codeB
  return (
    <>
      <span className="text-xl">{faster}</span>
      {seconds(Math.abs(deltaMs))}
      <span className="text-lg">faster</span>
    </>
  )
}
