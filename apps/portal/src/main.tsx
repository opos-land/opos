import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router/dom'
import { Providers } from './app/providers'
import { router } from './app/router'
import { forgetDraftsAtSignOut } from './features/shop'
import { onUncaughtError, startErrorTracking } from './shared/lib/error-tracking'
import { loadLocale, signedOutLocale } from './shared/lib/i18n'
import { dropServerHeadOnLeaving } from './shared/lib/server-head'
import { startSession, useSession } from './shared/lib/session'
import { applyTheme, signedOutTheme } from './shared/lib/theme'
import './styles.css'

// Errors go to the error tracker through the API, in a production build only.
startErrorTracking()
// The theme chosen in this browser, else the system's, until a signed-in account's is known
// (AccountTheme).
applyTheme(signedOutTheme())
// The language chosen in this browser, else Polish, until the account's is known; the session is restored
// meanwhile, and a page that needs it shows a loading view until it is.
// An unfinished checkout lives in the tab and is cleared when its account signs out.
forgetDraftsAtSignOut((listener) => useSession.subscribe(listener))
// The head the server wrote names the page the document opened at, and goes with that page.
dropServerHeadOnLeaving(router)
void startSession()
void loadLocale(signedOutLocale()).then(() => {
  createRoot(document.getElementById('root')!, { onUncaughtError }).render(
    <StrictMode>
      <Providers>
        <RouterProvider router={router} />
      </Providers>
    </StrictMode>,
  )
})
