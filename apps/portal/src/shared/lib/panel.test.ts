import { describe, expect, it } from 'vitest'
import { panelUrl } from './panel'

describe('panelUrl', () => {
  it('is the start of the panel the portal was built with', () => {
    expect(panelUrl()).toBe('http://panel.opos.localhost:5173/')
  })

  it('joins a path to the address with one slash, whatever the address ends with', () => {
    expect(panelUrl('/convention-a', 'https://panel.opos.land')).toBe(
      'https://panel.opos.land/convention-a',
    )
    expect(panelUrl('/', 'https://panel.opos.land//')).toBe('https://panel.opos.land/')
  })
})
