/** What a control's hint and error say: the text of the elements its `aria-describedby` names. */
export const hintOf = (control: HTMLElement) =>
  (control.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => (id ? (document.getElementById(id)?.textContent ?? '') : ''))
    .join(' ')
    .trim()

/** How the panel says a text is formatted where the portal shows it formatted. */
export const FORMATTING = /\*\*bold\*\*.*\*italics\*.*a web address becomes a link/
