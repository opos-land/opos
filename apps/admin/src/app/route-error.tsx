import { useEffect } from 'react'
import { useRouteError } from 'react-router'
import { reportError } from '../shared/lib/error-tracking'
import { ErrorView } from '../shared/ui'

/** The root route's error element: reports what a screen threw and shows the error view. */
export function RouteError() {
  const error = useRouteError()
  useEffect(() => {
    reportError(error)
  }, [error])
  return <ErrorView />
}
