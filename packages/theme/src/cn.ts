import { createCn } from 'cn/config'

/**
 * The steps of the type scale of `theme.css`, by the names of its `--text-*` tokens. The
 * applications resolve `cn` to the merge below (their `tsconfig.json`, `paths`), so a step merges
 * as a size and never as a color.
 */
export const typeScale = [
  'display',
  'title',
  'section',
  'heading',
  'month',
  'subheading',
  'body',
  'label',
  'caption',
]

export const cn = createCn({ extend: { classGroups: { 'font-size': [{ text: typeScale }] } } })
