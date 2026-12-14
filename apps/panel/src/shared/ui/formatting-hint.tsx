import { Trans } from '@lingui/react/macro'

/**
 * What the hint of a field says of a text the portal shows formatted, after what the field itself
 * says (docs/adr/0174-write-the-texts-of-the-organizers-in-a-subset-of-markdown.md).
 */
export function FormattingHint() {
  return (
    <Trans>
      Write **bold** and *italics* between asterisks, start a line of a list with “- ” and leave an
      empty line before a new paragraph; a web address becomes a link.
    </Trans>
  )
}
