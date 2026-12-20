// PENDING LEGAL REVIEW. This privacy policy is written from PRODUCT.md 10 and the GDPR's Art. 13
// and 14, and has not been reviewed by a lawyer: a legal review approves the text in both
// languages.

import { Trans, useLingui } from '@lingui/react/macro'
import { CONTACT_EMAIL } from '@opos/contract'
import { type ReactNode } from 'react'
import { usePageTitle } from '../../../shared/lib/page-title'
import { linkClass, Page } from '../../../shared/ui'
import { OPERATOR, PRIVACY_POLICY_IN_FORCE_FROM } from '../operator'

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
  const { t, i18n } = useLingui()
  usePageTitle(t`Privacy policy`)
  const { person, business, street, city, nip } = OPERATOR
  const inForceFrom = i18n.date(new Date(`${PRIVACY_POLICY_IN_FORCE_FROM}T12:00:00Z`), {
    dateStyle: 'long',
    timeZone: 'Europe/Warsaw',
  })
  return (
    <Page
      title={<Trans>Privacy policy</Trans>}
      lead={<Trans>How OPOS handles your personal data.</Trans>}
    >
      <Part title={<Trans>Who controls your data</Trans>}>
        <p>
          <Trans>
            The controller of your account’s data and of what you do on the platform is {person},
            who runs a business as {business}, {street}, {city}, NIP {nip}. Write to {CONTACT_EMAIL}{' '}
            about your personal data.
          </Trans>
        </p>
        <p>
          <Trans>
            The exception is the data of orders: the controller of the data of an order is the
            convention that sells its tickets, as “Buying tickets” says.
          </Trans>
        </p>
      </Part>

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
              When you buy tickets: the email address given with the order, the ticket holder’s
              name, as the buyer gives it, and age band, the answers to the edition’s custom fields,
              the consents accepted, what the order holds and what its emails said. Payment details
              stay with the convention’s payment provider; OPOS keeps only the amount, the time and
              the provider’s reference of the payment.
            </Trans>
          </li>
          <li>
            <Trans>
              When you help organize a convention: your membership in its team and your permissions.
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

      <Part title={<Trans>On what legal basis</Trans>}>
        <p>
          <Trans>Each purpose rests on Article 6(1) of the GDPR:</Trans>
        </p>
        <Points>
          <li>
            <Trans>
              Running your account and signing you in, with Google and two-factor authentication
              included: point (b): the contract, which is the platform’s terms.
            </Trans>
          </li>
          <li>
            <Trans>
              Your profile, public name and avatar, your edition sign-ups, your schedule, likes and
              reviews: point (b): the contract.
            </Trans>
          </li>
          <li>
            <Trans>The emails your account needs: point (b): the contract.</Trans>
          </li>
          <li>
            <Trans>
              Your membership in a convention’s team and your permissions: point (b): the contract.
            </Trans>
          </li>
          <li>
            <Trans>
              Orders, which we process on the convention’s behalf: the convention’s own basis, point
              (b), the contract of sale, and point (c), its tax and accounting duties.
            </Trans>
          </li>
          <li>
            <Trans>
              Handling reports of profiles: point (f): our legitimate interest in keeping users safe
              and profiles within the terms.
            </Trans>
          </li>
          <li>
            <Trans>
              Server logs, error reports, backups and the record of a used recovery code: point (f):
              our legitimate interest in the security and continuity of the platform.
            </Trans>
          </li>
          <li>
            <Trans>Maps: point (f), as “Maps” says.</Trans>
          </li>
          <li>
            <Trans>
              Answering the messages sent to {CONTACT_EMAIL}: point (f): our legitimate interest in
              handling your matter.
            </Trans>
          </li>
          <li>
            <Trans>Establishing, pursuing and defending claims: point (f).</Trans>
          </li>
        </Points>
        <p>
          <Trans>
            Giving your data is voluntary. Without an email address and a public name you cannot
            create an account, though, and without the details of an order a convention cannot sell
            you a ticket. Your profile, with its pronouns and interests, and your avatar are
            entirely optional: you need not put anything in them that reveals, for example, your
            beliefs, your religion or your health.
          </Trans>
        </p>
      </Part>

      <Part title={<Trans>Buying tickets</Trans>}>
        <p>
          <Trans>
            When you buy a ticket, your contract is with the convention, not with OPOS, and the
            controller of the data of the order is the convention, whose seller’s details are named
            on every page of its shop and in the emails of the order. That covers everything an
            order holds, as “What we store” lists. OPOS stores and processes this data on the
            convention’s behalf and on its instructions.
          </Trans>
        </p>
        <p>
          <Trans>
            The payment goes through the payment provider the convention chose: Przelewy24 or
            Stripe. You give your card or account details to the provider directly. The provider is
            a separate controller of that data, under its own privacy policy.
          </Trans>
        </p>
        <p>
          <Trans>
            About the data of an order you may write to the convention or to us; we pass your
            request on to the convention.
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
              The number of likes of a programme item is public. Who liked it is never shown to
              anyone.
            </Trans>
          </li>
          <li>
            <Trans>
              A review shows your public name, or “anonymous” if you choose so. Anonymity holds
              towards organizers, speakers and other users: only the administrators of OPOS check
              who wrote it, when a report needs it. Its comment is public or visible only to the
              speakers of the programme item, as you choose.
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
              Emails leave the platform for Scaleway’s Transactional Email only over an encrypted
              connection.
            </Trans>
          </li>
        </Points>
      </Part>

      <Part title={<Trans>Who we pass it to</Trans>}>
        <p>
          <Trans>
            We do not sell your data and do not pass it to advertisers. It reaches only:
          </Trans>
        </p>
        <Points>
          <li>
            <Trans>the conventions, as “Who sees it” says;</Trans>
          </li>
          <li>
            <Trans>
              Scaleway SAS, France, on whose servers in the EU OPOS runs: they hold the uploaded
              files, the server logs and the backups, and send our emails;
            </Trans>
          </li>
          <li>
            <Trans>
              Supabase, in its data centre in Frankfurt, which holds the database and runs our
              sign-in service, the secret of your authenticator app included;
            </Trans>
          </li>
          <li>
            <Trans>
              OVH SAS, France, whose server holds a second copy of the encrypted backups, without
              the key that opens it;
            </Trans>
          </li>
          <li>
            <Trans>Google, when you sign in with Google;</Trans>
          </li>
          <li>
            <Trans>the conventions’ payment providers, when you pay for an order;</Trans>
          </li>
          <li>
            <Trans>OpenFreeMap, when a map loads;</Trans>
          </li>
          <li>
            <Trans>Discord, when the team is told of a new error, as “Errors” says;</Trans>
          </li>
          <li>
            <Trans>public authorities, when the law requires it.</Trans>
          </li>
        </Points>
        <p>
          <Trans>
            Scaleway, Supabase and OVH process the data only on our instructions, under data
            processing agreements. Google, the payment providers, OpenFreeMap and Discord are
            separate controllers of their data.
          </Trans>
        </p>
      </Part>

      <Part title={<Trans>Outside the European Economic Area</Trans>}>
        <p>
          <Trans>
            We keep the data in the European Economic Area. It leaves it only in these cases:
          </Trans>
        </p>
        <Points>
          <li>
            <Trans>
              Supabase may pass data to its teams in the United States and Singapore, for support
              and the running of its service, under the European Commission’s standard contractual
              clauses.
            </Trans>
          </li>
          <li>
            <Trans>
              When you sign in with Google, we exchange data with Google LLC in the United States,
              under the European Commission’s decision on the EU-US Data Privacy Framework.
            </Trans>
          </li>
          <li>
            <Trans>
              When the team is told of a new error, its name and message reach Discord Inc. in the
              United States, under the same EU-US Data Privacy Framework.
            </Trans>
          </li>
        </Points>
      </Part>

      <Part title={<Trans>Server logs</Trans>}>
        <p>
          <Trans>
            When you open OPOS, the server records in its logs your IP address, the date and time,
            the web address you asked for and the response code. The logs serve only to find errors
            and to guard against abuse, such as attacks on sign-in, and we keep them for 14 days.
            Our sign-in service records each sign-in and each change of your sign-in methods with
            your email address and, where it has one, your IP address. Those records stay until you
            delete your account.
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
              Orders are the conventions’ sales records: we keep them on the conventions’ behalf for
              at least five years from the end of their edition, and they stay after the account
              with the same email address is deleted.
            </Trans>
          </li>
          <li>
            <Trans>
              An invitation to a convention’s team stores nothing until it is accepted: the invited
              email address travels only in the link sent to it.
            </Trans>
          </li>
          <li>
            <Trans>
              Backups of the database and of the uploaded files contain personal data. They are
              encrypted and kept for up to six months, so data you delete leaves them at the latest
              after that.
            </Trans>
          </li>
          <li>
            <Trans>Server logs: 14 days.</Trans>
          </li>
          <li>
            <Trans>
              Messages sent to {CONTACT_EMAIL}: until the matter is closed, then at most 12 months,
              in case it comes back.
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
            edition sign-ups and memberships in convention teams go with it. The last head organizer
            of a convention hands that role over first, so the convention keeps an owner.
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

      <Part title={<Trans>Your rights</Trans>}>
        <p>
          <Trans>Under the GDPR you have the right:</Trans>
        </p>
        <Points>
          <li>
            <Trans>to access your data and receive a copy of it;</Trans>
          </li>
          <li>
            <Trans>to have it corrected;</Trans>
          </li>
          <li>
            <Trans>to have it deleted;</Trans>
          </li>
          <li>
            <Trans>to restrict its processing;</Trans>
          </li>
          <li>
            <Trans>
              to receive the data we process under a contract in a machine-readable format, and to
              take it elsewhere;
            </Trans>
          </li>
          <li>
            <Trans>
              to object to processing based on our legitimate interest: the logs, the backups, the
              reports of profiles and the maps.
            </Trans>
          </li>
        </Points>
        <p>
          <Trans>
            You correct your public name and your first and last name, and delete your account,
            yourself in the account settings. For anything else write to {CONTACT_EMAIL}, best from
            the email address of your account. We answer within a month. If we are not sure it is
            you who writes, we ask you to confirm it. About the data of an order you may also write
            to the convention.
          </Trans>
        </p>
        <p>
          <Trans>
            We make no automated decisions about you and do not profile you. A person always decides
            whether a profile is taken down.
          </Trans>
        </p>
        <p>
          <Trans>
            You may also lodge a complaint with the supervisory authority; in Poland that is the
            President of the Personal Data Protection Office, ul. Stawki 2, 00-193 Warszawa,{' '}
            <a href="https://uodo.gov.pl" className={linkClass} target="_blank" rel="noreferrer">
              uodo.gov.pl
            </a>
            .
          </Trans>
        </p>
      </Part>

      <Part title={<Trans>Children and ticket holders</Trans>}>
        <p>
          <Trans>
            An account is for a person of 16 or older. Anyone may order a ticket for someone else, a
            younger person included, and gives the ticket holder’s name, as they choose, and age
            band in the order.
          </Trans>
        </p>
        <p>
          <Trans>
            Whoever orders should tell the ticket holder that their data goes to the convention and
            to OPOS, and may show them this policy. The ticket holder, or for a child a parent or
            guardian, may use the rights above: writing to the convention or to {CONTACT_EMAIL} is
            enough.
          </Trans>
        </p>
      </Part>

      <Part title={<Trans>Changes to this policy</Trans>}>
        <p>
          <Trans>
            This policy is in force from {inForceFrom}. When we change it, we change this date.
          </Trans>
        </p>
      </Part>
    </Page>
  )
}
