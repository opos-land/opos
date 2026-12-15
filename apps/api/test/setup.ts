import { describedFirst } from '@opos/db'
import { afterEach, expect } from 'vitest'

// Every statement the API sends goes in one round trip. One holding a value postgres.js writes
// only by the type the server describes is described first: a round trip more, and the statements
// issued behind it on its connection wait for it
// (docs/adr/0178-send-every-statement-drizzle-sends-in-one-round-trip.md). A test whose statements
// include one fails here and names it.
afterEach(() => {
  const { count, last } = describedFirst
  describedFirst.count = 0
  describedFirst.last = undefined
  expect({ count, last }, 'statements sent described first').toEqual({
    count: 0,
    last: undefined,
  })
})
