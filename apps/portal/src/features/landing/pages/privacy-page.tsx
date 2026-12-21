// DRAFT, PENDING LEGAL REVIEW. This privacy policy is a working draft written from PRODUCT.md 10
// and has not been reviewed by a lawyer. Before the production launch a legal review must approve
// the text in both languages and add what a draft cannot state: the data controller's name and
// contact address, the legal basis of each purpose and the list of processors.

import { Trans, useLingui } from '@lingui/react/macro'
import { type ReactNode } from 'react'
import { usePageTitle } from '../../../shared/lib/page-title'
import { linkClass, Page } from '../../../shared/ui'

function Part({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-heading">{title}</h2>
      {children}
    </section>
  )
}

function Points({ children }: { children: ReactNode }) {
  return <ul className="flex list-disc flex-col gap-2 pl-5">{children}</ul>
}

/** The privacy policy (PRODUCT.md 10), linked from the registration form and the footer. */
export function PrivacyPage() {
  const { t } = useLingui()
  usePageTitle(t`Privacy policy`)
  return (
    <Page
      title={<Trans>Privacy policy</Trans>}
      lead={<Trans>How OPOS handles your personal data.</Trans>}
    >
      <Part title={<Trans>What we store</Trans>}>
        <Points>
          <li>
            <Trans>
              Your account: your first and last name, your public name, your email address and the
              interface language you choose. Only the organizers of the conventions you buy from or
              work with, and the administrators of OPOS, see your first and last name; your public
              name is read by anyone.
            </Trans>
          </li>
          <li>
            <Trans>
              Your profile, if you fill it in: a description, pronouns, a city or region, links and
              interests, and your avatar. The profile is private until you publish it, and you
              withdraw it whenever you like.
            </Trans>
          </li>
          <li>
            <Trans>
              If you turn on two-factor authentication: the secret of your authenticator app, kept
              by our sign-in service, and ten one-time recovery codes, of which we keep only their
              hashes: nobody can read a code back, you included.
            </Trans>
          </li>
          <li>
            <Trans>
              What you do on the platform: the editions you sign up for, the programme items you
              like and the reviews you write.
            </Trans>
          </li>
          <li>
            <Trans>
              When you buy tickets: the email address, first name and last name given with the
              order, and the tickets in it. Payment details stay with the convention’s payment
              provider; OPOS keeps only the provider’s reference of the payment.
            </Trans>
          </li>
          <li>
            <Trans>
              When you help organize a convention: your membership in its team and your permissions.
            </Trans>
          </li>
          <li>
            <Trans>
              When you are invited to a convention’s team: your email address and the permissions
              offered to you.
            </Trans>
          </li>
        </Points>
      </Part>

      <Part title={<Trans>Why we store it</Trans>}>
        <p>
          <Trans>
            To run your account and sign you in; to let conventions sell you tickets, send them to
            you and check them at the venue; to keep your edition sign-ups, your personal schedule
            and your reviews; and to send the emails your account needs: email address confirmation,
            password reset, the notice that two-factor authentication is turned off, tickets and
            invitations to a convention’s team.
          </Trans>
        </p>
      </Part>

      <Part title={<Trans>Who sees it</Trans>}>
        <Points>
          <li>
            <Trans>
              A convention sees the sign-ups for its editions and the orders placed for them.
              Conventions are isolated from each other: none of them sees another one’s data.
            </Trans>
          </li>
          <li>
            <Trans>
              The organizers who may view a convention’s team see its invitations. Whoever opens the
              link of an invitation sees the email address it was sent to.
            </Trans>
          </li>
          <li>
            <Trans>
              The number of likes of a programme item is public. Who liked it is never shown to
              anyone.
            </Trans>
          </li>
          <li>
            <Trans>
              A review shows your name, or “anonymous” if you choose so; anonymity holds towards
              everyone, organizers included. Its comment is public or visible only to the speakers
              of the programme item, as you choose.
            </Trans>
          </li>
          <li>
            <Trans>
              A published profile is read by anyone, with no sign-in: your public name, your avatar
              and what the profile holds. Your avatar is public from the moment you upload it,
              whether or not your profile is published. Your public name is shown on your profile
              and, when you are a speaker, in the programme; your first and last name never are.
            </Trans>
          </li>
          <li>
            <Trans>
              If you report a profile: the reason, your note and the email address, if you give one.
              Only the administrators of OPOS read them.
            </Trans>
          </li>
          <li>
            <Trans>
              If you sign in with Google, Google confirms your email address and gives us your first
              and last name, which never become your public name.
            </Trans>
          </li>
          <li>
            <Trans>
              Emails leave the platform for the mail provider only over an encrypted connection.
            </Trans>
          </li>
        </Points>
      </Part>

      <Part title={<Trans>How long we keep it</Trans>}>
        <Points>
          <li>
            <Trans>
              Your account and what you did on the platform: until you delete the account.
            </Trans>
          </li>
          <li>
            <Trans>Your unused recovery codes: until you turn off two-factor authentication.</Trans>
          </li>
          <li>
            <Trans>
              The hash of a recovery code you have used: as a record, until you delete the account.
            </Trans>
          </li>
          <li>
            <Trans>
              A report of a profile: until twelve months after it was closed, or until the account
              whose profile it was about is deleted.
            </Trans>
          </li>
          <li>
            <Trans>
              Orders are the conventions’ sales records: they stay after the account with the same
              email address is deleted.
            </Trans>
          </li>
          <li>
            <Trans>
              An invitation to a convention’s team, with the email address it was sent to and the
              permissions it offers: until it is accepted or withdrawn, or 30 days after it expires.
              An invitation of a suspended convention may stay longer: until the convention is
              restored or deleted.
            </Trans>
          </li>
          <li>
            <Trans>
              Database backups contain personal data. They are encrypted and kept under the same
              rules as the data itself.
            </Trans>
          </li>
        </Points>
      </Part>

      <Part title={<Trans>Deleting your account</Trans>}>
        <p>
          <Trans>
            You delete your account yourself in the account settings, after confirming it is you:
            with your password or with Google, again. Your sign-in methods, sessions, two-factor
            authentication with its recovery codes, your profile with its avatar, likes, reviews,
            edition sign-ups, memberships in convention teams and the invitations you sent that
            nobody has accepted yet go with it. The last head organizer of a convention hands that
            role over first, so the convention keeps an owner.
          </Trans>
        </p>
      </Part>

      <Part title={<Trans>Your browser</Trans>}>
        <p>
          <Trans>
            OPOS uses no tracking or advertising cookies. Your sign-in session is kept in cookies
            that your browser sends to OPOS alone, which no script of the page can read. Signing out
            removes them.
          </Trans>
        </p>
      </Part>

      <Part title={<Trans>Maps</Trans>}>
        <p>
          <Trans>
            The maps of the portal, on the home page and on an edition’s page, and the map in the
            panel on which organizers set the way to their venue are drawn from the tiles of
            OpenFreeMap, a service of Hyperknot Software Kft. in Hungary. When a map loads, your
            browser asks OpenFreeMap for them, which hands it your IP address and what your browser
            says of itself, as any website you open does. OpenFreeMap sets no cookie and keeps no IP
            address in its access logs; its error logs keep one for 7 days, and for at most 30
            during a security incident. We use it on our legitimate interest in showing you where
            the conventions take place and in letting organizers set it. How OpenFreeMap handles the
            data is in{' '}
            <a
              href="https://openfreemap.org/privacy/"
              className={linkClass}
              target="_blank"
              rel="noreferrer"
            >
              its privacy policy
            </a>
            .
          </Trans>
        </p>
      </Part>

      <Part title={<Trans>Errors</Trans>}>
        <p>
          <Trans>
            When a page of OPOS or the server behind it fails, the error is reported to us: what
            failed, where in the code of OPOS and in which version. The report of a page goes
            through our server, which takes out email addresses and anything that looks like a
            password, a token or a key. A report holds no cookie, no form or request you sent and
            nothing of your account, though the message of an error may quote a value it failed on,
            such as one typed into a field. Error reports stay in our infrastructure in the EU, only
            the team that runs OPOS reads them, and they are kept for 14 days. The team learns of a
            new error by email and in its channel on Discord, a service outside the EU; both name
            the error and quote its message. We use them on our legitimate interest in keeping the
            platform working.
          </Trans>
        </p>
      </Part>

      <Part title={<Trans>Your rights</Trans>}>
        <p>
          <Trans>
            Under the GDPR you have the right to access your data, to correct it, to have it
            deleted, to restrict or object to its processing, and to lodge a complaint with the
            supervisory authority; in Poland that is the President of the Personal Data Protection
            Office (UODO). You correct your public name and your first and last name, and delete
            your account yourself, in the account settings.
          </Trans>
        </p>
      </Part>
    </Page>
  )
}
