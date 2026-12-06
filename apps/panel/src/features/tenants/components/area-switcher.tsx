import { Trans, useLingui } from '@lingui/react/macro'
import { type Membership } from '@opos/contract'
import { useQuery } from '@tanstack/react-query'
import { Building2Icon, CalendarDaysIcon, ChevronsUpDownIcon, Settings2Icon } from 'lucide-react'
import { type ReactNode } from 'react'
import { Link, useMatch } from 'react-router'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  LogoMark,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '../../../shared/ui'
import { editionListOptions } from '../api/tenants'
import { usePermissionStore } from '../model/permissions'
import { useCurrentTenant } from './tenant-context'

/**
 * The switcher at the head of the sidebar: the logo's opossum, what is open and what it belongs to,
 * then the choices. The opossum alone stays in a sidebar collapsed to its icons.
 */
function Switcher({
  title,
  subtitle,
  children,
}: {
  title: ReactNode
  subtitle?: ReactNode
  children: ReactNode
}) {
  const { isMobile } = useSidebar()
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton
                size="lg"
                className="data-open:bg-sidebar-accent data-open:text-sidebar-accent-foreground"
              />
            }
          >
            {/* The button sizes every drawing in it as an icon of the set: the opossum is twice that. */}
            <LogoMark className="size-8!" />
            <div className="grid flex-1 text-left text-sm leading-tight">
              <span className="truncate font-medium">{title}</span>
              {subtitle && <span className="truncate text-xs">{subtitle}</span>}
            </div>
            <ChevronsUpDownIcon className="ml-auto" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-fit"
            align="start"
            side={isMobile ? 'bottom' : 'right'}
            sideOffset={4}
          >
            {children}
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}

/** A block of the switcher's text while it waits: a `span`, as a `div` is not allowed in its button. */
function TextBlock({ className }: { className: string }) {
  return (
    <span
      data-slot="skeleton"
      aria-hidden="true"
      className={`bg-muted block animate-pulse rounded-md motion-reduce:animate-none ${className}`}
    />
  )
}

/** A choice of the switcher, opening its page. */
function Choice({ to, icon, children }: { to: string; icon: ReactNode; children: ReactNode }) {
  return (
    <DropdownMenuItem render={<Link to={to} />} className="gap-2 p-2">
      <div className="flex size-6 items-center justify-center rounded-md border">{icon}</div>
      {children}
    </DropdownMenuItem>
  )
}

/** A convention the admin suspended, as the list of conventions names it. */
function SuspendedName({ name }: { name: string }) {
  return (
    <Trans comment="A convention in a list of conventions, with the note that the admin suspended it">
      {name} (suspended)
    </Trans>
  )
}

/** The conventions to switch to, each opening on the member's edition. */
function Conventions({ memberships }: { memberships: Membership[] }) {
  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel className="text-xs text-muted-foreground">
        <Trans>Conventions</Trans>
      </DropdownMenuLabel>
      {memberships.map((m) => (
        <Choice key={m.tenant.id} to={`/${m.tenant.slug}`} icon={<Building2Icon />}>
          {m.tenant.suspended ? <SuspendedName name={m.tenant.name} /> : m.tenant.name}
        </Choice>
      ))}
    </DropdownMenuGroup>
  )
}

/**
 * The switcher inside a convention: the area of the page, an edition or the convention settings,
 * under the convention's name. It offers the editions the member sees, each on its dashboard, the
 * convention settings to a member who may open them, and the member's other conventions. The
 * levels stay apart (docs/PRODUCT.md, Business model — tenant and edition): the menu below holds one area only.
 */
export function AreaSwitcher() {
  const { t } = useLingui()
  const { tenant, access, api } = useCurrentTenant()
  const memberships = usePermissionStore((state) => state.memberships) ?? []
  const editionSlug = useMatch('/:tenantSlug/editions/:editionSlug/*')?.params.editionSlug
  const inSettings = Boolean(useMatch('/:tenantSlug/settings/*'))
  const editions = useQuery(editionListOptions(api))

  const seen = editions.data?.filter((edition) => access.seesEdition(edition.id)) ?? []
  const edition = seen.find((other) => other.slug === editionSlug)
  const others = memberships.filter((m) => m.tenant.slug !== tenant.slug)

  const shown =
    editionSlug && editions.isPending
      ? {
          title: <TextBlock className="h-4 w-24" />,
          subtitle: <TextBlock className="mt-1 h-3 w-16" />,
        }
      : edition
        ? { title: edition.name, subtitle: tenant.name }
        : inSettings
          ? { title: t`Convention settings`, subtitle: tenant.name }
          : { title: tenant.name }

  return (
    <Switcher {...shown}>
      {seen.length > 0 && (
        <DropdownMenuGroup>
          <DropdownMenuLabel className="text-xs text-muted-foreground">
            <Trans>Editions</Trans>
          </DropdownMenuLabel>
          {seen.map((other) => (
            <Choice
              key={other.id}
              to={`/${tenant.slug}/editions/${other.slug}`}
              icon={<CalendarDaysIcon />}
            >
              {other.name}
            </Choice>
          ))}
        </DropdownMenuGroup>
      )}
      {access.seesConventionSettings && (
        <>
          {seen.length > 0 && <DropdownMenuSeparator />}
          <DropdownMenuGroup>
            <Choice
              to={`/${tenant.slug}/settings${access.settingsEntry ?? ''}`}
              icon={<Settings2Icon />}
            >
              <Trans>Convention settings</Trans>
            </Choice>
          </DropdownMenuGroup>
        </>
      )}
      {others.length > 0 && (
        <>
          <DropdownMenuSeparator />
          <Conventions memberships={others} />
        </>
      )}
    </Switcher>
  )
}

/** The switcher above any convention, on the convention picker and the account page. */
export function ConventionSwitcher() {
  const memberships = usePermissionStore((state) => state.memberships) ?? []
  return (
    <Switcher title={<Trans>OPOS panel</Trans>} subtitle={<Trans>Choose a convention</Trans>}>
      <Conventions memberships={memberships} />
    </Switcher>
  )
}
