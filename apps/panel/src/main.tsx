import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { Providers } from './app/providers'
import { router } from './app/router'
import { onUncaughtError, startErrorTracking } from './shared/lib/error-tracking'
import { loadLocale, signedOutLocale } from './shared/lib/i18n'
import { reloadOnStaleChunk } from './shared/lib/new-version'
import { startSession } from './shared/lib/session'
import { applyTheme, signedOutTheme } from './shared/lib/theme'
import './styles.css'

// Errors go to the error tracker through the API, in a production build only.
startErrorTracking()
// A part of the build gone with a deployment since the page loaded reloads it to the new build.
reloadOnStaleChunk()
// The theme chosen in this browser, else the system's, until a signed-in account's is known
// (AccountTheme).
applyTheme(signedOutTheme())
// The language chosen in this browser, else Polish, until the account's is known; the session is restored meanwhile and the
// pages show a loading view until it is.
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
