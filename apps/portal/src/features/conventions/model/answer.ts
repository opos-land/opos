// An answer of an edition's FAQ as its page shows it (docs/specs/0019-edition-faq.md, A1-A2):
// plain text, whose empty lines start paragraphs and whose http and https addresses become links.
// Nothing in it is read as markup.

/** A run of an answer's text, or an address it links. */
export type AnswerPiece = { text: string } | { url: string }

/** An http or https address up to the first space or character no address holds as it is. */
const ADDRESS = /https?:\/\/[^\s<>"]+/g

/** The punctuation that closes a sentence after an address rather than belonging to it. */
const CLOSING = new Set(['.', ',', ';', ':', '!', '?', "'", '"', '’', '”', ')', ']', '}'])

const count = (text: string, char: string) => text.split(char).length - 1

/** The address without the punctuation after it; a closing parenthesis it opened stays. */
function trimmed(address: string) {
  let end = address.length
  while (end > 0 && CLOSING.has(address[end - 1]!)) {
    const kept = address.slice(0, end)
    if (address[end - 1] === ')' && count(kept, '(') >= count(kept, ')')) break
    end -= 1
  }
  return address.slice(0, end)
}

/** Whether an address names a host, as a link needs. */
const named = (url: string) => /^https?:\/\/[^/?#]/.test(url)

function pieces(paragraph: string): AnswerPiece[] {
  const found: AnswerPiece[] = []
  let at = 0
  for (const match of paragraph.matchAll(ADDRESS)) {
    const url = trimmed(match[0])
    if (!named(url)) continue
    if (match.index > at) found.push({ text: paragraph.slice(at, match.index) })
    found.push({ url })
    at = match.index + url.length
  }
  if (at < paragraph.length) found.push({ text: paragraph.slice(at) })
  return found
}

/** The paragraphs of an answer, each as its runs of text and its links. */
export function answerParagraphs(answer: string): AnswerPiece[][] {
  return answer
    .split(/\n[^\S\n]*\n\s*/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0)
    .map(pieces)
}
