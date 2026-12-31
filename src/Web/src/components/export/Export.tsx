import { useState } from 'react'
import { Download } from 'lucide-react'
import type { Comparison } from '../../data'
import { HeaderButton } from '../layout/HeaderButton'
import { exportInput, renderComparison } from './render'

export const Export = ({ comparison, ready }: { comparison?: Comparison; ready: boolean }) => {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const input = comparison && ready ? exportInput(comparison) : undefined
  const handleExport = async () => {
    if (!comparison || !ready || busy) return
    setBusy(true)
    setError('')
    try {
      const rendered = await renderComparison(comparison)
      const url = URL.createObjectURL(rendered.blob)
      const link = document.createElement('a')
      link.href = url
      link.download = rendered.filename
      link.click()
      URL.revokeObjectURL(url)
    } catch {
      setError('Could not export the image.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="relative">
      <HeaderButton
        onClick={handleExport}
        disabled={!ready || busy}
        aria-label="Export image"
        data-export-input={input ? JSON.stringify(input) : undefined}
      >
        <Download size={16} />
        Export image
      </HeaderButton>
      {error && (
        <p role="alert" className="panel absolute top-full right-0 z-30 mt-2 w-56 p-3 text-sm text-amber-200">
          {error}
        </p>
      )}
    </div>
  )
}
