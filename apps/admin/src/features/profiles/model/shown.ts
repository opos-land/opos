import { type Avatar, type AvatarVariant } from '@opos/contract'
import { formatDateTime } from '@opos/i18n'
import { activeLocale } from '../../../shared/lib/i18n'
import { browserTimeZone } from '../../../shared/lib/time-zone'

/** The address an avatar is served from, in one of its sizes: public, as everyone reads it. */
export const avatarUrl = (apiUrl: string, avatar: Avatar, variant: AvatarVariant) =>
  `${apiUrl.replace(/\/+$/, '')}/public/avatar-files/${avatar.fileId}/${variant}`

/**
 * An account's first and last name, which only orgs and admins see and which never stand in its
 * public name; nothing when it gave neither (docs/specs/0017-public-name.md, F1 and F2).
 */
export const privateName = (account: { firstName: string | null; lastName: string | null }) =>
  [account.firstName, account.lastName]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(' ') || null

/** A moment of the platform's own record, which names no tenant's time zone: the browser's. */
export const shownMoment = (moment: string) =>
  formatDateTime(new Date(moment), activeLocale(), browserTimeZone())
