import { type CreatePartner, type Partner, type PartnerSize } from '@opos/contract'

// What the forms of the partners hold and send (docs/specs/0018-edition-partners.md, S1, P1-P2).
// The API checks every field again.

/** The fields of a partner as a form holds them: text, as a person types it. */
export interface PartnerFields {
  sectionId: string
  name: string
  size: PartnerSize
  url: string
  description: string
}

export type PartnerProblem = 'section' | 'name' | 'url' | 'description'

/** A new partner of the section it is added to: medium, with nothing typed. */
export const emptyPartner = (sectionId: string): PartnerFields => ({
  sectionId,
  name: '',
  size: 'medium',
  url: '',
  description: '',
})

export const partnerFields = (partner: Partner): PartnerFields => ({
  sectionId: partner.sectionId,
  name: partner.name,
  size: partner.size,
  url: partner.url ?? '',
  description: partner.description ?? '',
})

/** An http or https address, as the API takes a link. */
function isWebAddress(text: string) {
  try {
    return ['http:', 'https:'].includes(new URL(text).protocol)
  } catch {
    return false
  }
}

/** The body the fields make, a field left empty sent as none, or what is wrong with them. */
export function partnerBody(
  fields: PartnerFields,
): { body: Required<CreatePartner> } | { problems: PartnerProblem[] } {
  const name = fields.name.trim()
  const url = fields.url.trim()
  const description = fields.description.trim()
  const problems: PartnerProblem[] = []
  if (!fields.sectionId) problems.push('section')
  if (!name || name.length > 120) problems.push('name')
  if (url && (url.length > 2000 || !isWebAddress(url))) problems.push('url')
  if (description.length > 300 || /[\r\n]/.test(description)) problems.push('description')
  if (problems.length > 0) return { problems }
  return {
    body: {
      sectionId: fields.sectionId,
      name,
      size: fields.size,
      url: url || null,
      description: description || null,
    },
  }
}

/** The name of a section as it is sent, or what is wrong with it. */
export function sectionBody(text: string): { body: { name: string } } | { problems: ['name'] } {
  const name = text.trim()
  return name && name.length <= 80 ? { body: { name } } : { problems: ['name'] }
}
