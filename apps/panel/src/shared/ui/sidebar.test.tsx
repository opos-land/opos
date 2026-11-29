import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
} from './sidebar'

afterEach(cleanup)

const view = () =>
  render(
    <SidebarProvider>
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton isActive>Orders</SidebarMenuButton>
        </SidebarMenuItem>
        <SidebarMenuItem>
          <SidebarMenuButton>Programme</SidebarMenuButton>
          <SidebarMenuSub>
            <SidebarMenuSubItem>
              <SidebarMenuSubButton isActive href="/ticket-types">
                Ticket types
              </SidebarMenuSubButton>
            </SidebarMenuSubItem>
            <SidebarMenuSubItem>
              <SidebarMenuSubButton href="/add-ons">Add-ons</SidebarMenuSubButton>
            </SidebarMenuSubItem>
          </SidebarMenuSub>
        </SidebarMenuItem>
      </SidebarMenu>
    </SidebarProvider>,
  )

/** The classes that draw the open entry as the paper's tab, attached to the page beside it. */
const TAB = [
  'data-active:bg-sidebar-accent',
  'data-active:font-bold',
  // Beside the page it reaches the sidebar's edge, square there, with a hairline on its other sides.
  'group-data-[state=expanded]:data-active:rounded-r-none',
]

describe('the sidebar menu', () => {
  it('marks the open entry, and no other', () => {
    view()

    expect(screen.getByRole('button', { name: 'Orders' }).hasAttribute('data-active')).toBe(true)
    expect(screen.getByRole('button', { name: 'Programme' }).hasAttribute('data-active')).toBe(
      false,
    )
    expect(screen.getByRole('link', { name: 'Ticket types' }).hasAttribute('data-active')).toBe(
      true,
    )
    expect(screen.getByRole('link', { name: 'Add-ons' }).hasAttribute('data-active')).toBe(false)
  })

  it('draws the open entry as the paper’s tab that reaches the page beside the sidebar', () => {
    view()

    for (const entry of [
      screen.getByRole('button', { name: 'Orders' }),
      screen.getByRole('link', { name: 'Ticket types' }),
    ]) {
      for (const className of TAB) expect(entry.classList.contains(className), className).toBe(true)
      // The hairline is a shadow inside the entry, so the entry keeps its size.
      expect(
        [...entry.classList].some((name) => name.startsWith('data-active:shadow-[inset_')),
      ).toBe(true)
      expect(
        [...entry.classList].some((name) =>
          name.startsWith('group-data-[state=expanded]:data-active:w-[calc(100%+'),
        ),
      ).toBe(true)
    }
  })
})
