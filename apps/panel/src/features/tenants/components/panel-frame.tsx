import { type ReactNode, useEffect } from 'react'
import { useLocation } from 'react-router'
import { cn } from 'cn'
import {
  FRAME_BAR_CLASSES,
  FRAME_BODY_CLASSES,
  PageBreadcrumb,
  Separator,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarInset,
  SidebarTrigger,
  useSidebar,
} from '../../../shared/ui'
import { NavUser } from '../../account'
import { LanguageSwitcher } from '../../language'
import { ThemeToggle } from '../../theme'

/**
 * The frame of every signed-in page, shadcn/ui's `sidebar-07` block: the sidebar, collapsing to
 * icons, with the switcher at its head, the menu of the area and the account at its foot; beside
 * it the page, under a bar that toggles the sidebar, says where the page stands and switches the
 * theme. The bar's button alone toggles the sidebar: its edge has no rail, whose cursor would
 * offer to resize it. Whether the
 * sidebar is open lives in the `SidebarProvider` above, so it survives a change of area.
 */
export function PanelFrame({
  switcher,
  menu,
  children,
}: {
  switcher: ReactNode
  /** The menu of the area; left out where there is none. */
  menu?: ReactNode
  children: ReactNode
}) {
  // On a narrow screen the sidebar is a sheet over the page: a new page closes it.
  const { pathname } = useLocation()
  const { setOpenMobile } = useSidebar()
  useEffect(() => setOpenMobile(false), [pathname, setOpenMobile])

  return (
    <>
      <Sidebar collapsible="icon">
        <SidebarHeader>{switcher}</SidebarHeader>
        <SidebarContent>{menu}</SidebarContent>
        <SidebarFooter>
          <NavUser />
        </SidebarFooter>
      </Sidebar>
      {/* A wide table scrolls in its own box: it never widens the page beside the sidebar. */}
      <SidebarInset className="min-w-0">
        <header
          className={cn(
            FRAME_BAR_CLASSES,
            'flex items-center gap-2 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12',
          )}
        >
          <div className="flex items-center gap-2 px-4">
            <SidebarTrigger className="-ml-1" />
            <Separator
              orientation="vertical"
              className="mr-2 data-vertical:h-4 data-vertical:self-auto"
            />
            <PageBreadcrumb />
          </div>
          <div className="ml-auto flex items-center gap-2 px-4">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
        </header>
        {/* Room under the page, so its last blocks scroll up from the window's foot. */}
        <div className={cn(FRAME_BODY_CLASSES, 'flex-1 pb-50')}>{children}</div>
      </SidebarInset>
    </>
  )
}
