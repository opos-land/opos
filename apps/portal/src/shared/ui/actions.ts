import { cn } from 'cn'
import { buttonVariants } from './button'

/** The size and type of an action on the paper: 40 px high, its label in the theme's label type. */
const action = 'h-10 gap-2 px-4 text-label font-semibold'

/**
 * The one action a page invites to, such as creating an account: the mustard, which means a
 * choice, as a gradient from its deep end.
 */
export const callToActionClass = cn(
  buttonVariants(),
  action,
  'border-highlight from-highlight-deep to-highlight text-highlight-foreground bg-linear-[3.75deg] from-[-45.64%] to-[50.63%] hover:brightness-95',
)

/** Another action beside it, outlined in the muted ink in both themes. */
export const secondaryActionClass = cn(
  buttonVariants({ variant: 'outline' }),
  action,
  'border-muted-foreground bg-transparent dark:border-muted-foreground dark:bg-transparent',
)

/** The size and type of an action of the header: 32 px high. */
const barAction = 'h-8 gap-1.5 px-3 text-label font-semibold'

/** A place to go from the header, such as signing in or the account's orders. */
export const barLinkClass = cn(buttonVariants({ variant: 'ghost' }), barAction)

/** The header's one action, such as creating an account: outlined. */
export const barActionClass = cn(
  buttonVariants({ variant: 'outline' }),
  barAction,
  'border-input/50 bg-transparent dark:border-input/50 dark:bg-transparent',
)
