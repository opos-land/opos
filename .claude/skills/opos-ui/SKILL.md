---
name: opos-ui
description: What the panel, the portal and the admin application already have in shared/ui, the files copied between them, and the rules a screen follows - the tokens, cn(), and the compositions for lists, forms, irreversible actions, messages and page titles. Use before creating or changing a component, a page, a screen's markup or its styling in apps/panel, apps/portal or apps/admin.
user-invocable: false
allowed-tools: Bash(node .claude/skills/opos-ui/scripts/exports.mjs)
---

# opos-ui

The rules live in [AGENTS.md](../../../AGENTS.md) and
[docs/ARCHITECTURE.md, Frontends](../../../docs/ARCHITECTURE.md#frontends); this skill is the
procedure that keeps a screen consistent with what the applications already hold. For the shadcn/ui
components themselves and their CLI, the `shadcn` skill holds the rules.

## What each application has

What `src/shared/ui` of each application exports, file by file, read when this skill loads:

```text
!`node .claude/skills/opos-ui/scripts/exports.mjs`
```

## 1. Find it before you write it

Before any new component, composition or styled `div`, look in this order and take the first that
fits:

1. **The application's own `shared/ui`**, listed above. A page header is `PageHeader` or `Page` with
   `Section`, a wait is `Loading` around a shape of `skeletons.tsx`, a failed read is a view of
   `messages.tsx`, a field is `FormField` or
   `CheckboxField`, a callout is `Alert`, a rule is `Separator`.
2. **Another application.** The same screen often exists elsewhere: search
   `apps/*/src/features/*/components` and `apps/*/src/shared/ui` for the name and for the words of
   its copy. Take its shape, its props and its messages rather than designing a second one.
3. **The shadcn/ui registry**, through the `shadcn` skill and the CLI the application pins. A
   component it adds goes to `src/shared/ui` as the CLI writes it.
4. Only then a composition of your own: in the application's `src/shared/ui` when more than one
   feature uses it, otherwise in the feature's `components/`. A class string two files use, such as
   the portal's `linkClass`, is defined once in `shared/ui` and imported.

## 2. Files copied between the applications

The applications share no UI package yet, and some files are copies of each other: the sign-in and
account screens (`two-factor-card`, `reauthenticate-form`, `email-only-form`, `sign-in-form`,
`choose-password-form`, `confirm-page`, `mfa-page`, `require-session`, `theme-toggle`,
`language-switcher`, `account-locale`, `account-theme`), the session code of `src/shared/lib`
(`session`, `session-store`, `api-fetch`, `errors`, `notify`, `theme`, `i18n`) and its
`error-tracking`, the root route's `route-error` and the build's `source-maps.test` of `src/app`,
and the compositions `irreversible-action`, `toast`, `form-field`, `messages`, `link-row`, the
`chart` of the panel and the admin application, and the `logo` of the panel and the portal with its
drawings, `logo.svg` and `logo-white.svg`.

- Before changing one of them, find its copies:
  `ls apps/*/src/features/*/components/<name>.tsx apps/*/src/features/*/pages/<name>.tsx apps/*/src/shared/*/<name>.ts* apps/*/src/app/<name>.ts*`
  and compare them with `diff`.
- A fix or a change of behaviour lands in every copy in the same commit, with the test of each copy;
  where the copies differ on purpose (a layout, a link class, the application's name), keep that
  difference and nothing else.
- A component a second application needs is copied whole, never written again: the new copy keeps
  the shape, the props and the messages of the first and differs only where the applications differ
  on purpose. What the second application needs beyond that goes into every copy. Name the new copy
  to the user and in the PR: the copies are what a shared package will take over.

## 3. Style through the tokens

The look is held in the tokens of `packages/theme/src/theme.css`, which each application's
`src/styles.css` imports. In a screen
(`src/features/**`, `src/app/**`):

- no arbitrary value (`text-[0.9375rem]`, `rounded-[7px]`, `gap-[0.3125rem]`, `min-[420px]`): a
  size, a radius or a breakpoint the tokens lack becomes a token in `theme.css`, and a spacing
  or a size takes the numeric scale (`gap-1.25`, `min-h-120`);
- no palette colour (`bg-white`, `text-red-600`) and no `dark:` variant: a semantic token
  (`bg-background`, `text-muted-foreground`, `text-destructive`) or a new one defined in `:root`
  and `.dark`;
- no font, palette or radius of the screen's own;
- class names joined with `cn()`, never a template literal; `cn` is the theme's, which knows the
  steps of the type scale;
- type through the steps of the type scale (`text-display`, `text-title`, `text-section`,
  `text-heading`, `text-month`, `text-subheading`, `text-body`, `text-label`, `text-caption`), each
  a size, a line height and a weight; a new step goes into `theme.css` and the list of
  `packages/theme/src/cn.ts`;
- `className` for layout; a component's colours and typography come from its variants
  (`variant="outline"`, `size="sm"`) before any class;
- `flex` with `gap-*`, never `space-y-*`; `size-*` when width and height are equal.

`src/shared/ui` may keep a class the tokens cannot say. The theme is one for the three
applications: a change of a token changes all three. The portal is mobile-first:
360 px first, one column, no horizontal scrolling.

## 4. The compositions that carry a rule

| The screen has                                  | It uses                                                                                                                                                                            | Refused by                                   |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| a title in the browser tab                      | `usePageTitle` of `src/shared/lib/page-title.ts`, before the page's first `return`                                                                                                 | `src/app/pages.test.ts`                      |
| a list of entities                              | `Table`, each row a `LinkRow` and the entity's name a `RowLink` (panel, admin)                                                                                                     | `src/app/tables.test.ts`                     |
| an entity added or changed                      | a page of its own at `new` and at its id, under the list's address; never a form in the list                                                                                       | `src/app/pages.test.ts` (panel, admin)       |
| an action no screen can undo                    | `IrreversibleAction`, naming what goes, what goes with it and that it cannot be undone                                                                                             | nothing: the reviewer                        |
| a write                                         | a mutation, its success named in `meta.success` when "The changes are saved." says too little; outside a mutation `notifySuccess` or `notifyFailure` of `src/shared/lib/notify.ts` | nothing: the reviewer                        |
| a read loading                                  | `Loading` around a shape of `skeletons.tsx`, or of the feature for its own content; what the page knows before its data, such as its title, drawn for real                         | nothing: the reviewer                        |
| a read failing or refused                       | `ErrorMessage`, `UnavailableView`, `NotFoundView`, `NoPermissionView` (panel)                                                                                                      | nothing: the reviewer                        |
| a date or a time entered                        | `DateField` or `DateTimeField` of the panel's `shared/ui`, never the browser's own field                                                                                           | `src/app/date-fields.test.ts` (panel)        |
| an icon in a screen                             | the Material Symbols of `shared/ui/icons.tsx` (portal), the set of the designer's brief, never Lucide                                                                              | `src/app/icons.test.ts` (portal)             |
| a size, a ratio or a breakpoint in a screen     | a step of Tailwind's scales or a token of `theme.css`, never a number of the screen's own; a grid's or a flex item's template may be its own                                       | `src/app/arbitrary-values.test.ts` (portal)  |
| type in a screen                                | a step of the type scale (`text-title`, `text-body`, ...), never a size of its own or Tailwind's                                                                                   | `src/app/type-scale.test.ts` (portal)        |
| text a user reads                               | a Lingui macro, its `pl` translation in the same commit                                                                                                                            | `pnpm i18n:check`, the `i18n-reviewer` agent |
| a route of the portal                           | its head in `apps/portal/src/server/routes.ts`                                                                                                                                     | `src/server/routes.router.test.ts`           |
| a script, an iframe or a file of another origin | nothing outside the consent feature of the portal                                                                                                                                  | `src/app/third-party.test.ts`                |

## 5. Before you finish

1. Run the application's tests and lint: `pnpm --filter @opos/<app> test`,
   `pnpm --filter @opos/<app> lint`. The convention tests above fail on a broken rule.
2. Click through the screen; the portal on a 360 px viewport as well.
3. Run the `ui-consistency-reviewer` agent on the diff, and fix what it finds.
