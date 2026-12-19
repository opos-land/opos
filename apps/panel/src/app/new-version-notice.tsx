import { Trans } from '@lingui/react/macro'
import { useEffect, useState } from 'react'
import { useMatch } from 'react-router'
import { watchForNewVersion } from '../shared/lib/new-version'
import { toast } from '../shared/ui'

const reloadPage = () => window.location.reload()

/**
 * Tells a member whose panel was opened before a deployment that a new version is out, with a
 * button that refreshes the page; it never refreshes by itself, which would lose a form being
 * filled. The scanner is left alone.
 */
export function NewVersionNotice({ reload = reloadPage }) {
  const [outdated, setOutdated] = useState(false)
  const scanner = useMatch('/scanner') !== null

  useEffect(() => watchForNewVersion({ onNewVersion: () => setOutdated(true) }), [])

  useEffect(() => {
    if (!outdated || scanner) return
    const id = toast.add({
      type: 'info',
      title: <Trans>A new version of the panel is out.</Trans>,
      description: <Trans>Refresh the page to use it.</Trans>,
      timeout: 0,
      actionProps: { children: <Trans>Refresh</Trans>, onClick: reload },
    })
    return () => toast.close(id)
  }, [outdated, scanner, reload])

  return null
}
