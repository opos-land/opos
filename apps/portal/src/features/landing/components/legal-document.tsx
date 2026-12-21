import { useId } from 'react'
import Markdown, { type Components } from 'react-markdown'
import { Link } from 'react-router'
import { linkClass } from '../../../shared/ui'

/**
 * A document's text with each `{{name}}` replaced by its value. A name with no value throws, so
 * that no placeholder reaches a reader.
 */
export function fillDocument(text: string, values: Record<string, string>): string {
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = values[name]
    if (value === undefined) throw new Error(`A legal document names {{${name}}} with no value`)
    return value
  })
}

/** A link to a page of the portal stays in it; one to another site opens in a new tab. */
const link: Components['a'] = ({ href = '', children }) =>
  href.startsWith('/') ? (
    <Link to={href} className={linkClass}>
      {children}
    </Link>
  ) : (
    <a href={href} className={linkClass} target="_blank" rel="noreferrer">
      {children}
    </a>
  )

/**
 * A legal document as it binds: one Markdown file in Polish, approved and changed as a whole, never
 * cut into messages of the catalogs
 * (docs/adr/0201-bind-the-legal-documents-in-polish-under-a-summary-in-plain-language.md). Its own
 * title stands under the page's, and its parts one level lower.
 */
export function LegalDocument({ text, values }: { text: string; values: Record<string, string> }) {
  const titleId = useId()
  const components: Components = {
    h1: ({ children }) => (
      <h2 id={titleId} className="text-section">
        {children}
      </h2>
    ),
    h2: ({ children }) => <h3 className="text-heading pt-3">{children}</h3>,
    ul: ({ children }) => <ul className="flex list-disc flex-col gap-2 pl-5">{children}</ul>,
    a: link,
  }
  return (
    <section lang="pl" aria-labelledby={titleId} className="flex flex-col gap-3">
      <Markdown allowedElements={['h1', 'h2', 'p', 'ul', 'li', 'a']} components={components}>
        {fillDocument(text, values)}
      </Markdown>
    </section>
  )
}
