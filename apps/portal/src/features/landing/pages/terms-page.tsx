import { Trans, useLingui } from '@lingui/react/macro'
import { CONTACT_EMAIL } from '@opos/contract'
import { type ReactNode } from 'react'
import { Link } from 'react-router'
import { PRIVACY_PATH } from '../../../shared/config/routes'
import { usePageTitle } from '../../../shared/lib/page-title'
import { linkClass, Page } from '../../../shared/ui'
import { OPERATOR, TERMS_IN_FORCE_FROM } from '../operator'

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

/**
 * The platform's terms (docs/specs/0016-public-profile.md, M1-M5), linked from the registration
 * form, from where a profile is published and from the footer: who runs OPOS and what it offers,
 * who may have an account, how the contract is entered and ended, who sells a ticket, what a name,
 * a profile and a review may not hold, how content is reported, what an administrator may do about
 * it, how a decision is contested and a complaint made, and how the terms change.
 */
export function TermsPage() {
  const { t, i18n } = useLingui()
  usePageTitle(t`Terms`)
  const { person, business, street, city, nip } = OPERATOR
  const inForceFrom = i18n.date(new Date(`${TERMS_IN_FORCE_FROM}T12:00:00Z`), {
    dateStyle: 'long',
    timeZone: 'Europe/Warsaw',
  })
  return (
    <Page
      title={<Trans>Terms</Trans>}
      lead={<Trans>The rules of using OPOS. By creating an account you accept them.</Trans>}
    >
      <Part title={<Trans>Who runs OPOS</Trans>}>
        <p>
          <Trans>
            OPOS is run by {person}, who runs a business as {business}, {street}, {city}, NIP {nip}.
            Write to us at {CONTACT_EMAIL}.
          </Trans>
        </p>
      </Part>

      <Part title={<Trans>What OPOS is</Trans>}>
        <p>
          <Trans>
            OPOS is a platform for conventions. One account works at every convention that uses it.
            On OPOS you may:
          </Trans>
        </p>
        <Points>
          <li>
            <Trans>
              browse the coming conventions and find those near you, with no account too;
            </Trans>
          </li>
          <li>
            <Trans>create an account and keep a profile;</Trans>
          </li>
          <li>
            <Trans>
              sign up for editions of conventions, put together your schedule and like programme
              items;
            </Trans>
          </li>
          <li>
            <Trans>review programme items;</Trans>
          </li>
          <li>
            <Trans>buy tickets for conventions and receive them by email;</Trans>
          </li>
          <li>
            <Trans>
              as a member of a convention’s team, run the convention in the organizers’ panel.
            </Trans>
          </li>
        </Points>
        <p>
          <Trans>
            An account and the use of OPOS are free. You pay only for tickets, and you pay the
            convention, not OPOS.
          </Trans>
        </p>
        <p>
          <Trans>
            The list shows the coming editions by the day they start, the earliest first, and past
            ones by the day they ended, the latest first. Conventions do not pay for a higher place
            on the list.
          </Trans>
        </p>
      </Part>

      <Part title={<Trans>Your account</Trans>}>
        <p>
          <Trans>
            An account is for a person who is 16 or older. A younger attendee needs no account: a
            ticket names its holder, whoever ordered it.
          </Trans>
        </p>
        <p>
          <Trans>
            How OPOS handles your personal data is in the{' '}
            <Link to={PRIVACY_PATH} className={linkClass}>
              privacy policy
            </Link>
            .
          </Trans>
        </p>
      </Part>

      <Part title={<Trans>Entering and ending the contract</Trans>}>
        <p>
          <Trans>
            Browsing OPOS without an account, you use it under these terms until you close the page.
            By creating an account, you enter a contract with OPOS for an indefinite period.
          </Trans>
        </p>
        <p>
          <Trans>
            You delete your account at any time, free and without giving a reason, in the account
            settings. Deleting it ends the contract. The tickets you bought stay valid. The last
            head organizer of a convention first hands that role over to someone else.
          </Trans>
        </p>
        <p>
          <Trans>OPOS may end the contract:</Trans>
        </p>
        <Points>
          <li>
            <Trans>with 30 days’ notice, when it closes the platform;</Trans>
          </li>
          <li>
            <Trans>
              at once, when you break these terms seriously or repeatedly, despite an earlier
              takedown of your profile or clearing of your public name, or when you use OPOS for
              something unlawful.
            </Trans>
          </li>
        </Points>
        <p>
          <Trans>
            When we end the contract, we write to you by email: what we did, on what grounds and how
            to contest it. As with the administrators’ other decisions, a person decides.
          </Trans>
        </p>
      </Part>

      <Part title={<Trans>Technical requirements</Trans>}>
        <p>
          <Trans>
            To use OPOS you need a device with internet access and a current version of a browser,
            such as Chrome, Firefox, Safari or Edge, with JavaScript and cookies turned on. To
            create an account and receive tickets you need an email address. For two-factor
            authentication you need an authenticator app.
          </Trans>
        </p>
      </Part>

      <Part title={<Trans>Buying tickets</Trans>}>
        <p>
          <Trans>
            Tickets are sold by the convention, not by OPOS. When you buy one, your contract is with
            the convention’s organizer named in the edition’s shop. OPOS provides the platform where
            it happens and is not a party to that contract.
          </Trans>
        </p>
        <p>
          <Trans>Before you place an order, you see:</Trans>
        </p>
        <Points>
          <li>
            <Trans>who the organizer is and how to reach them;</Trans>
          </li>
          <li>
            <Trans>whether the organizer is a business;</Trans>
          </li>
          <li>
            <Trans>
              the convention’s terms of sale: the prices and the rules of refunds, withdrawal from
              the contract and complaints.
            </Trans>
          </li>
        </Points>
        <p>
          <Trans>
            If the organizer is not a business, for example an association that runs no business
            activity, the law on consumer rights does not apply to your contract with it.
          </Trans>
        </p>
        <p>
          <Trans>Who answers for what:</Trans>
        </p>
        <Points>
          <li>
            <Trans>
              The convention: carrying out the contract, the ticket, entry to the convention and
              merchandise; prices, refunds, withdrawal from the contract, complaints about tickets
              and merchandise; sales documents.
            </Trans>
          </li>
          <li>
            <Trans>
              The convention’s payment provider: taking the payment and returning it on the
              convention’s instructions.
            </Trans>
          </li>
          <li>
            <Trans>
              OPOS: the platform working, placing and recording the order, sending the tickets by
              email on the convention’s behalf; complaints about how the platform works.
            </Trans>
          </li>
        </Points>
      </Part>

      <Part title={<Trans>Your public name, your avatar and your profile</Trans>}>
        <p>
          <Trans>
            Your public name is shown wherever your account is named to everyone, and your avatar is
            public from the moment you upload it. Your profile is private until you publish it. What
            you show there is yours to choose, within these rules:
          </Trans>
        </p>
        <Points>
          <li>
            <Trans>
              A profile and a public name are your own. They hold no picture, name or identity of
              someone else.
            </Trans>
          </li>
          <li>
            <Trans>Nothing offensive, hateful or unlawful.</Trans>
          </li>
          <li>
            <Trans>No spam and no advertising.</Trans>
          </li>
          <li>
            <Trans>
              An avatar is a picture you have the right to show: of yourself, or one whose rights
              are yours.
            </Trans>
          </li>
        </Points>
      </Part>

      <Part title={<Trans>Reviews and their comments</Trans>}>
        <p>
          <Trans>
            The rules for your public name, avatar and profile also hold in reviews and their
            comments. A review is about the programme item. It holds no one else’s data and nothing
            offensive, hateful or unlawful, no spam and no advertising.
          </Trans>
        </p>
      </Part>

      <Part title={<Trans>Reports</Trans>}>
        <p>
          <Trans>
            Anyone, with no account too, may report content on OPOS they consider unlawful or
            against these terms. Anyone may report a published profile, from its page. A review, a
            comment and anything else you report by email to {CONTACT_EMAIL}.
          </Trans>
        </p>
        <p>
          <Trans>A report of unlawful content holds:</Trans>
        </p>
        <Points>
          <li>
            <Trans>why you consider it unlawful;</Trans>
          </li>
          <li>
            <Trans>the web address of the page with the content, or another way to find it;</Trans>
          </li>
          <li>
            <Trans>
              your first and last name and your email address, unless you report content related to
              the sexual abuse of children;
            </Trans>
          </li>
          <li>
            <Trans>
              a statement that you believe in good faith that the report is accurate and complete.
            </Trans>
          </li>
        </Points>
        <p>
          <Trans>
            If you give an email address, we confirm that the report arrived. The administrators of
            OPOS read every report and decide what follows. We tell who reported and the author of
            the content of the decision.
          </Trans>
        </p>
        <p>
          <Trans>
            When content points to a crime that threatens the life or safety of people, we tell the
            police or the prosecutor.
          </Trans>
        </p>
      </Part>

      <Part title={<Trans>What the administrators may do</Trans>}>
        <Points>
          <li>
            <Trans>
              They may take a profile down: it stops being public, its avatar is removed and it
              cannot be published until they restore it.
            </Trans>
          </li>
          <li>
            <Trans>
              They may clear the public name of an account. You may enter a public name again that
              keeps these rules.
            </Trans>
          </li>
          <li>
            <Trans>They change nothing else of what a profile says.</Trans>
          </li>
          <li>
            <Trans>
              They may hide a review or its comment, if it is unlawful or against these terms.
            </Trans>
          </li>
        </Points>
        <p>
          <Trans>Each time they write to you by email, saying:</Trans>
        </p>
        <Points>
          <li>
            <Trans>what was done and what it concerns;</Trans>
          </li>
          <li>
            <Trans>
              the facts and circumstances the decision rests on, including whether it followed a
              report;
            </Trans>
          </li>
          <li>
            <Trans>
              whether they found the content unlawful, and on what legal ground, or against these
              terms, and which rule of these terms;
            </Trans>
          </li>
          <li>
            <Trans>how to contest it.</Trans>
          </li>
        </Points>
        <p>
          <Trans>
            A person decides, never a program. Whatever you ask of us, you may also pursue your
            rights in court.
          </Trans>
        </p>
      </Part>

      <Part title={<Trans>Complaints</Trans>}>
        <p>
          <Trans>
            If OPOS does not work as these terms describe, write to {CONTACT_EMAIL}. Give the email
            address of your account, if you have one, say what happened and what you expect. We
            answer by email within 14 days of receiving the complaint.
          </Trans>
        </p>
        <p>
          <Trans>
            Complaints about tickets, merchandise and payments are handled by the convention, under
            its terms of sale. If you send one to us, we pass it on to the organizer and tell you
            so.
          </Trans>
        </p>
        <p>
          <Trans>
            How to contest an administrator’s decision is in “If you do not agree with a decision”.
          </Trans>
        </p>
      </Part>

      <Part title={<Trans>If you do not agree with a decision</Trans>}>
        <p>
          <Trans>
            Change your profile and ask for a review on its page, or write to {CONTACT_EMAIL} and
            say why.
          </Trans>
        </p>
      </Part>

      <Part title={<Trans>Contact</Trans>}>
        <p>
          <Trans>
            Write to the people who run OPOS at {CONTACT_EMAIL}. It is our point of contact for
            users and for the authorities of the Member States of the European Union, the European
            Commission and the European Board for Digital Services. We write in Polish and in
            English.
          </Trans>
        </p>
      </Part>

      <Part title={<Trans>Changes to these terms and the law that applies</Trans>}>
        <p>
          <Trans>These terms are on this page, free of charge. You may save or print them.</Trans>
        </p>
        <p>
          <Trans>
            We may change these terms for an important reason: a change of the law, a feature of
            OPOS added or withdrawn, or the need to protect the safety of users. We publish the
            changed terms on this page with the day they apply from. If you do not agree with a
            change, you may delete your account. A change does not apply to orders placed before it.
          </Trans>
        </p>
        <p>
          <Trans>
            The contract is governed by Polish law. If you are a consumer, that does not take from
            you the protection that the mandatory law of the country you live in gives you. Disputes
            go to the court that the general rules of law name.
          </Trans>
        </p>
        <p>
          <Trans>These terms are in force from {inForceFrom}.</Trans>
        </p>
      </Part>
    </Page>
  )
}
