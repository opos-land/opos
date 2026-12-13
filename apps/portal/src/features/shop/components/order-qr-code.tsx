import { plural } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { toDataURL } from 'qrcode'
import { useEffect, useId, useState } from 'react'

/**
 * The QR code of paid orders, drawn in the browser from its text: the picture a scanner reads,
 * and under it the code itself, which a desk types by hand when no camera reads it. One code
 * carries an order and those bought onto it with "Buy more"; `numbers` names them all, and a code
 * that carries several is `captioned` with them.
 */
export function OrderQrCode({
  numbers,
  code,
  captioned = false,
}: {
  numbers: string[]
  code: string
  captioned?: boolean
}) {
  const { i18n } = useLingui()
  const captionId = useId()
  const [picture, setPicture] = useState<string>()
  useEffect(() => {
    let shown = true
    void toDataURL(code, { errorCorrectionLevel: 'M', margin: 2, width: 480 }).then((url) => {
      if (shown) setPicture(url)
    })
    return () => {
      shown = false
    }
  }, [code])

  const [number] = numbers
  const listed = new Intl.ListFormat(i18n.locale, { type: 'conjunction' }).format(numbers)
  const count = numbers.length
  const name = plural(count, {
    one: `QR code of the order ${number}`,
    other: `QR code of the orders ${listed}`,
  })
  const Frame = captioned ? 'figure' : 'div'

  return (
    <Frame
      aria-labelledby={captioned ? captionId : undefined}
      className="flex flex-col items-start gap-3"
    >
      {captioned && (
        <figcaption id={captionId} className="font-medium">
          {name}
        </figcaption>
      )}
      {picture ? (
        <img
          src={picture}
          alt={name}
          width={240}
          height={240}
          // A QR code is black on white whatever the theme: a scanner reads nothing else.
          className="size-60 rounded-md bg-white"
        />
      ) : (
        // Drawn a moment after the page: its place is kept, so nothing under it moves.
        <div aria-hidden="true" data-slot="qr-place" className="size-60 rounded-md bg-white" />
      )}
      <p className="font-mono text-body break-all">{code}</p>
      <p className="text-muted-foreground text-body">
        <Trans>
          Show this code at the entrance and when you pick up your merchandise. Whoever holds it can
          use it, so keep it to yourself.
        </Trans>
      </p>
    </Frame>
  )
}
