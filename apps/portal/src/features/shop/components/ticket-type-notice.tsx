import { useLingui } from '@lingui/react/macro'
import { type NoticeKind } from '@opos/contract'
import {
  Alert,
  AlertDescription,
  CautionIcon,
  FormattedText,
  type Icon,
  InfoIcon,
  WarningIcon,
} from '../../../shared/ui'

const ICONS: Record<NoticeKind, Icon> = {
  info: InfoIcon,
  warning: WarningIcon,
  caution: CautionIcon,
}

/**
 * What a ticket type says to its buyers before they buy it
 * (docs/specs/0033-ticket-type-notice.md, N3 to N5): a box of the kind its org chose, with no
 * title, its colour and icon telling the kind, and the kind's name for a screen reader. An empty
 * notice draws nothing.
 */
export function TicketTypeNotice({ notice, kind }: { notice: string; kind: NoticeKind }) {
  const { t } = useLingui()
  if (notice === '') return null
  const names: Record<NoticeKind, string> = {
    info: t`Information`,
    warning: t`Warning`,
    caution: t`Caution`,
  }
  const KindIcon = ICONS[kind]
  return (
    <Alert role="note" aria-label={names[kind]} variant={kind}>
      <KindIcon className="size-5" />
      {/* The description may shrink below its longest word, so that a long link wraps in the box
          rather than widening it, and FormattedText alone spaces its paragraphs. */}
      <AlertDescription className="min-w-0 text-body [&_p:not(:last-child)]:mb-0">
        <FormattedText text={notice} />
      </AlertDescription>
    </Alert>
  )
}
