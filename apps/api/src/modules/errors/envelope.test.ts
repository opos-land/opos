import { describe, expect, it } from 'vitest'
import { parseEnvelope, serializeEnvelope } from './envelope'

const bytes = (text: string) => Buffer.from(text, 'utf8')

describe('parseEnvelope', () => {
  it('reads a payload by its length, newlines and all, and one by its line', () => {
    const envelope = parseEnvelope(
      bytes(
        '{"event_id":"e"}\n{"type":"attachment","length":7}\nab\ncdé\n{"type":"event"}\n{"a":1}\n',
      ),
    )
    expect(envelope?.header).toEqual({ event_id: 'e' })
    expect(envelope?.items.map(({ header, payload }) => [header.type, payload.toString()])).toEqual(
      [
        ['attachment', 'ab\ncdé'],
        ['event', '{"a":1}'],
      ],
    )
  })

  it('reads an envelope with a header alone', () => {
    expect(parseEnvelope(bytes('{}'))).toEqual({ header: {}, items: [] })
  })

  it('refuses what is no envelope', () => {
    for (const text of [
      '',
      'not json',
      '[1]',
      '{}\nnot json\n{}',
      '{}\n{"no":"type"}\n{}',
      '{}\n{"type":"attachment","length":99}\nshort',
      '{}\n{"type":"attachment","length":-1}\n',
    ]) {
      expect(parseEnvelope(bytes(text)), text).toBeNull()
    }
  })

  it('writes back what it read', () => {
    const text = '{"event_id":"e"}\n{"type":"event"}\n{"a":1}'
    const envelope = parseEnvelope(bytes(text))
    expect(envelope && serializeEnvelope(envelope).toString()).toBe(text)
  })
})
