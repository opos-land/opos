import { RuleTester } from 'eslint'
import tseslint from 'typescript-eslint'
import { describe, expect, it } from 'vitest'
import screenClasses from './screen-classes.js'

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

const ruleTester = new RuleTester({
  languageOptions: {
    parser: tseslint.parser,
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
})

/** A report of `className` under `messageId`. */
const error = (messageId, className) => ({
  messageId,
  ...(className === undefined ? {} : { data: { className } }),
})

describe('screen-classes', () => {
  ruleTester.run('screen-classes', screenClasses, {
    valid: [
      // Tokens, the numeric scale, fractions and the stylesheet's own utilities.
      '<p className="bg-card text-muted-foreground text-2md gap-1.25 aspect-4/3 index-card" />',
      '<p className="xs:grid-cols-2 lg:grow-999 lg:basis-140 max-sm:hidden bg-qr bg-primary/15" />',
      // A variant that picks an element or a state, written as a selector.
      '<p className="has-[:checked]:bg-muted [&>svg]:size-4 data-[state=open]:opacity-100" />',
      '<p className="group-has-data-[collapsible=icon]/sidebar-wrapper:h-12" />',
      '<p className="not-first:border-t in-data-[state=open]:flex group-[.is-open]:flex @sm:flex" />',
      "<p className={cn('flex', open && 'bg-accent', size)} />",
      // A key named dark that holds no class: a chart's color in either theme.
      "const CHART = { soFar: { theme: { light: 'var(--chart-3)', dark: 'var(--chart-1)' } } }",
      // A string that is not a class.
      "const label = 'min-[420px] dark: text-[13px] bg-white'",
      '<a href="https://example.com/[id]" title="dark:" />',
      // A variant of a component takes the variant's name.
      "<p className={buttonVariants({ variant: 'dark' })} />",
      // A template literal with nothing in it joins nothing.
      '<p className={`flex gap-2`} />',
    ],
    invalid: [
      {
        code: '<p className="text-[0.9375rem]" />',
        errors: [error('arbitraryValue', 'text-[0.9375rem]')],
      },
      {
        code: '<p className="lg:flex-[999_1_35rem] [overflow-wrap:anywhere] bg-primary/[0.15]" />',
        errors: [
          error('arbitraryValue', 'lg:flex-[999_1_35rem]'),
          error('arbitraryValue', '[overflow-wrap:anywhere]'),
          error('arbitraryValue', 'bg-primary/[0.15]'),
        ],
      },
      {
        // A value read from a CSS variable is as much a value of its own.
        code: '<p className="bg-(--tint) p-(--x) bg-primary/(--alpha) fill-(color:--mark)" />',
        errors: [
          error('arbitraryValue', 'bg-(--tint)'),
          error('arbitraryValue', 'p-(--x)'),
          error('arbitraryValue', 'bg-primary/(--alpha)'),
          error('arbitraryValue', 'fill-(color:--mark)'),
        ],
      },
      {
        code: '<ul className="grid min-[420px]:grid-cols-2 max-[30rem]:hidden @min-[20rem]:flex" />',
        errors: [
          error('arbitraryBreakpoint', 'min-[420px]:grid-cols-2'),
          error('arbitraryBreakpoint', 'max-[30rem]:hidden'),
          error('arbitraryBreakpoint', '@min-[20rem]:flex'),
        ],
      },
      {
        code: '<ul className="@[20rem]:grid @max-[40rem]:hidden" />',
        errors: [
          error('arbitraryBreakpoint', '@[20rem]:grid'),
          error('arbitraryBreakpoint', '@max-[40rem]:hidden'),
        ],
      },
      {
        code: '<p className="bg-tint dark:border-transparent hover:dark:bg-card" />',
        errors: [error('dark', 'dark:border-transparent'), error('dark', 'hover:dark:bg-card')],
      },
      {
        // The dark theme read however a variant is written.
        code: '<p className="not-dark:bg-card in-[.dark]:bg-card [.dark_&]:bg-card [&:is(.dark_*)]:p-2" />',
        errors: [
          error('dark', 'not-dark:bg-card'),
          error('dark', 'in-[.dark]:bg-card'),
          error('dark', '[.dark_&]:bg-card'),
          error('dark', '[&:is(.dark_*)]:p-2'),
        ],
      },
      {
        code: '<p className="[@media(prefers-color-scheme:dark)]:bg-card" />',
        errors: [error('dark', '[@media(prefers-color-scheme:dark)]:bg-card')],
      },
      {
        // Classes in an array joined into one string.
        code: "<p className={['flex', open && 'bg-white'].join(' ')} />",
        errors: [error('palette', 'bg-white')],
      },
      {
        code: '<p className="bg-white text-red-500 border-x-slate-200/50 fill-black ring-mauve-300" />',
        errors: [
          error('palette', 'bg-white'),
          error('palette', 'text-red-500'),
          error('palette', 'border-x-slate-200/50'),
          error('palette', 'fill-black'),
          error('palette', 'ring-mauve-300'),
        ],
      },
      {
        code: '<p className={`${linkClass} text-sm`} />',
        errors: [error('templateLiteral')],
      },
      {
        // In what joins classes: cn(), cva() and the like, their conditions and their arrays.
        code: "<p className={cn('flex', open ? 'bg-white' : 'gap-[3px]', [ok && 'dark:flex'])} />",
        errors: [
          error('palette', 'bg-white'),
          error('arbitraryValue', 'gap-[3px]'),
          error('dark', 'dark:flex'),
        ],
      },
      {
        code: "cn('flex', `gap-2 ${size}`)",
        errors: [error('templateLiteral')],
      },
      {
        code: "clsx({ 'bg-white': on })",
        errors: [error('palette', 'bg-white')],
      },
      {
        code: "const tag = cva('rounded-[7px]', { variants: { tone: { plain: 'bg-white' } } })",
        errors: [error('arbitraryValue', 'rounded-[7px]'), error('palette', 'bg-white')],
      },
      {
        // In a constant a class names, reported once however often it is named.
        code: [
          "const card = 'rounded-[0.875rem] border'",
          'const a = <p className={card} />',
          "const b = <p className={cn(card, 'p-4')} />",
        ].join('\n'),
        errors: [error('arbitraryValue', 'rounded-[0.875rem]')],
      },
      {
        code: [
          "const TONE = { free: 'text-[0.8125rem]', paid: 'text-sm' } as const",
          'const c = <p className={TONE[kind]} />',
        ].join('\n'),
        errors: [error('arbitraryValue', 'text-[0.8125rem]')],
      },
      {
        // In a property named as a class is.
        code: "toast('Saved', { className: 'bg-white', classNames: { title: 'dark:font-bold' } })",
        errors: [error('palette', 'bg-white'), error('dark', 'dark:font-bold')],
      },
      {
        code: "function Card({ className = 'bg-white' }) { return className }",
        errors: [error('palette', 'bg-white')],
      },
      {
        code: '<Dialog contentClassName="max-h-[calc(100dvh-2rem)]" />',
        errors: [error('arbitraryValue', 'max-h-[calc(100dvh-2rem)]')],
      },
    ],
  })
})

// A message says what to write instead, the exceptions the rules hold included.
describe('screen-classes messages', () => {
  const { messages } = screenClasses.meta

  it('names a new token by its role, and a type size by its step on the scale', () => {
    expect(messages.arbitraryValue).toMatch(/named by its role/)
    expect(messages.arbitraryValue).toMatch(
      /type size .*step on the scale.*cn\(\) reads it as a size/,
    )
  })

  it('passes classes to cn() as separate arguments rather than in a template literal', () => {
    expect(messages.templateLiteral).toMatch(/to cn\(\) as separate arguments/)
    expect(messages.templateLiteral).not.toMatch(/past cn\(\)/)
  })
})
