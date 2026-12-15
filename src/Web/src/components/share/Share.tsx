import { useEffect, useState } from 'react'
import { Check, Link2 } from 'lucide-react'

export const Share = ({ url }: { url: string }) => {
  const [status, setStatus] = useState<'idle' | 'copied' | 'manual'>('idle')
  useEffect(() => {
    if (status !== 'copied') return
    const timeout = setTimeout(() => setStatus('idle'), 2500)
    return () => clearTimeout(timeout)
  }, [status])
  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setStatus('copied')
    } catch {
      setStatus('manual')
    }
  }
  return (
    <div className="relative">
      <button className="action" onClick={handleShare} aria-live="polite">
        {status === 'copied' ? (
          <>
            <Check size={16} />
            Copied
          </>
        ) : (
          <>
            <Link2 size={16} />
            Share view
          </>
        )}
      </button>
      {status === 'manual' && (
        <input
          readOnly
          autoFocus
          aria-label="Copy view URL"
          value={url}
          onFocus={(event) => event.target.select()}
          onBlur={() => setStatus('idle')}
          className="panel absolute top-full right-0 z-30 mt-2 w-64 p-3 text-sm"
        />
      )}
    </div>
  )
}
