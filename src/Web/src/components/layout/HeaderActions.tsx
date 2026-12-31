import type { Comparison } from '../../data'
import { Export } from '../export/Export'
import { Share } from '../share/Share'

export const HeaderActions = ({
  url,
  comparison,
  ready
}: {
  url: string
  comparison?: Comparison
  ready: boolean
}) => (
  <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
    <Export comparison={comparison} ready={ready} />
    <Share url={url} key={url} />
  </div>
)
