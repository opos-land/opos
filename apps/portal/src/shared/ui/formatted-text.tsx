import { cn } from 'cn'
import Markdown, { type Components } from 'react-markdown'
import remarkBreaks from 'remark-breaks'
import remarkGfm from 'remark-gfm'
import { linkClass } from './page'

/** The elements a text an organizer wrote may hold; any other is replaced by its text. */
const ALLOWED = ['p', 'br', 'strong', 'em', 'ul', 'ol', 'li', 'a']

/** A node of the Markdown tree, as far as the plugin below reads it. */
interface MarkdownNode {
  type: string
  value?: string
  children?: MarkdownNode[]
}

/** The parents that hold blocks, where a text stands in a paragraph of its own. */
const FLOW = new Set(['root', 'listItem', 'blockquote', 'footnoteDefinition'])

/**
 * HTML stands as the text it was typed as, never as markup: a tag alone on a line opens a block
 * of HTML that runs to the next empty line, and the lines under it stay, as a paragraph.
 */
function htmlAsText() {
  const walk = (parent: MarkdownNode) => {
    parent.children = parent.children?.map((child) => {
      if (child.type !== 'html') {
        walk(child)
        return child
      }
      const text = { type: 'text', value: child.value ?? '' }
      return FLOW.has(parent.type) ? { type: 'paragraph', children: [text] } : text
    })
  }
  return walk
}

/** A link goes to a web page or an email address and nowhere else. */
const urlTransform = (url: string) => (/^(https?|mailto):/i.test(url) ? url : '')

const link: Components['a'] = ({ href, children }) =>
  href ? (
    <a href={href} className={linkClass} target="_blank" rel="noreferrer">
      {children}
    </a>
  ) : (
    <span>{children}</span>
  )

const strong: Components['strong'] = ({ children }) => (
  <strong className="font-bold">{children}</strong>
)

const BLOCK: Components = {
  a: link,
  strong,
  ul: ({ children }) => <ul className="list-disc pl-5">{children}</ul>,
  ol: ({ children, start }) => (
    <ol start={start} className="list-decimal pl-5">
      {children}
    </ol>
  ),
}

/**
 * The same, of phrasing content alone: a paragraph or a list stands in a span shown as one, a list
 * read as one by its role. A span counts no items of its own: each list starts a count of its own,
 * a numbered one at its first number, so that the items of one inside another leave the count of
 * the outer one as it is.
 */
const INLINE: Components = {
  a: link,
  strong,
  p: ({ children }) => <span className="block">{children}</span>,
  ul: ({ children }) => (
    <span role="list" className="block list-disc pl-5" style={{ counterReset: 'list-item' }}>
      {children}
    </span>
  ),
  ol: ({ children, start }) => (
    <span
      role="list"
      className="block list-decimal pl-5"
      style={{ counterReset: `list-item ${(start ?? 1) - 1}` }}
    >
      {children}
    </span>
  ),
  li: ({ children }) => (
    <span role="listitem" className="list-item">
      {children}
    </span>
  ),
}

/**
 * A text an organizer wrote, such as a description or an answer, in the subset of Markdown the
 * shop and the edition page read (docs/adr/0174-write-the-texts-of-the-organizers-in-a-subset-of-markdown.md):
 * paragraphs and line breaks, bold, italics, lists and links, which open in a new tab. Nothing else
 * is read as markup: HTML stands as the text it was typed as and any other element as its text. Inline, it holds
 * phrasing content alone, for a text that stands in a label.
 */
export function FormattedText({
  text,
  inline = false,
  className,
}: {
  text: string
  inline?: boolean
  className?: string
}) {
  const markdown = (
    <Markdown
      // The HTML turns into text before the line breaks are read, so that its lines keep theirs.
      remarkPlugins={[remarkGfm, htmlAsText, remarkBreaks]}
      allowedElements={ALLOWED}
      unwrapDisallowed
      urlTransform={urlTransform}
      components={inline ? INLINE : BLOCK}
    >
      {text}
    </Markdown>
  )
  return inline ? (
    <span className={cn('flex flex-col gap-1 break-words', className)}>{markdown}</span>
  ) : (
    <div className={cn('flex flex-col gap-3 break-words', className)}>{markdown}</div>
  )
}
