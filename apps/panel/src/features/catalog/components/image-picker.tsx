import { useLingui } from '@lingui/react/macro'
import {
  MAX_MERCHANDISE_IMAGE_SIZE,
  MERCHANDISE_IMAGE_TYPES,
  type UploadedFile,
} from '@opos/contract'
import { type ReactNode, useState } from 'react'
import { toUpload } from '../../../shared/lib/file-upload'
import { notifyFailure } from '../../../shared/lib/notify'
import { Button, FormField, Input } from '../../../shared/ui'
import { imageProblem } from '../model/merchandise'

/**
 * Chooses an image for an item, a picture or a size chart, or a partner's logo under its own
 * `limit`, and hands it over as a route carries it. A file of another type or over the limit is
 * told beside the field and never sent.
 */
export function ImagePicker({
  label,
  submitLabel,
  pending,
  limit = MAX_MERCHANDISE_IMAGE_SIZE,
  onSubmit,
}: {
  label: string
  submitLabel: ReactNode
  pending: boolean
  /** The largest file, in bytes. */
  limit?: number
  onSubmit: (file: UploadedFile) => Promise<unknown>
}) {
  const { t, i18n } = useLingui()
  const megabytes = i18n.number(limit / (1024 * 1024), { maximumFractionDigits: 1 })
  const [file, setFile] = useState<File | null>(null)
  const [problem, setProblem] = useState<'type' | 'size' | null>(null)
  // A new key empties the field once its file is sent.
  const [field, setField] = useState(0)
  // From the press until the file is read and written: a second press sends nothing.
  const [sending, setSending] = useState(false)

  const choose = (chosen: File | undefined) => {
    const found = chosen ? imageProblem(chosen, limit) : null
    setProblem(found)
    setFile(chosen && !found ? chosen : null)
  }
  /** Reading the file comes before the write, so a file that cannot be read is told here. */
  const send = async () => {
    if (!file || sending) return
    setSending(true)
    let upload: UploadedFile
    try {
      upload = await toUpload(file)
    } catch (error) {
      notifyFailure(error)
      setSending(false)
      return
    }
    try {
      await onSubmit(upload)
      setFile(null)
      setField((key) => key + 1)
    } catch {
      // The write told its own failure; the chosen file stays, to be sent again.
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="flex max-w-lg flex-col gap-3">
      <FormField
        label={label}
        hint={t`A JPEG, PNG or WebP image of up to ${megabytes} MB.`}
        error={
          problem === 'type'
            ? t`Choose a JPEG, PNG or WebP image.`
            : problem === 'size' && t`The image is over ${megabytes} MB. Choose a smaller one.`
        }
      >
        {(control) => (
          <Input
            key={field}
            {...control}
            type="file"
            accept={MERCHANDISE_IMAGE_TYPES.join(',')}
            onChange={(event) => choose(event.target.files?.[0])}
          />
        )}
      </FormField>
      <div>
        <Button
          variant="outline"
          disabled={!file || pending || sending}
          onClick={() => void send()}
        >
          {submitLabel}
        </Button>
      </div>
    </div>
  )
}
