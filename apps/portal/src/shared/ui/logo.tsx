import { cn } from 'cn'
import type { SVGProps } from 'react'
import LogoWhiteDrawing from './logo-white.svg?react'
import LogoDrawing from './logo.svg?react'

/** The drawings of the logo are pictures alone, which may reach past their box. */
const drawn = { overflow: 'visible', 'aria-hidden': true, focusable: false } as const

/**
 * The OPOS logo as the designer drew it: the opossum first, then the letters. It takes the colour
 * of the text around it, so it follows the theme; in the dark theme, light on a dark ground, its
 * opossum is the designer's white version, its body open. It is a drawing alone: whatever holds it
 * gives the name. Its letters touch the edges of its box, so the box does not clip them where it
 * ends within a pixel.
 */
export function Logo({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <>
      <LogoDrawing {...drawn} {...props} className={cn('dark:hidden', className)} />
      <LogoWhiteDrawing {...drawn} {...props} className={cn('hidden dark:block', className)} />
    </>
  )
}
