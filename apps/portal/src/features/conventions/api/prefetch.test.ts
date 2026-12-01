import { QueryClient } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { accountApi } from '../../../shared/lib/api'
import {
  conventionOptions,
  editionOptions,
  editionsOptions,
  partnersOptions,
  questionsOptions,
  gettingThereOptions,
  programItemOptions,
  programItemsOptions,
} from './conventions'
import { prefetchEdition, prefetchProgram, prefetchProgramItem } from './prefetch'

const client = new QueryClient()
const asked = vi.spyOn(client, 'prefetchQuery').mockResolvedValue(undefined)

/** The keys of the queries asked for ahead, in the order they were asked. */
const keys = () => asked.mock.calls.map(([options]) => JSON.stringify(options.queryKey))

const key = (options: { queryKey: unknown }) => JSON.stringify(options.queryKey)

beforeEach(() => {
  asked.mockClear()
})

// What each page reads, asked ahead by the links that lead to it: the same queries it asks itself.
describe('prefetch', () => {
  it("asks for what an edition's page reads, its partners, its questions, its way there and its shop's offer too", () => {
    prefetchEdition(client, 'convention-a', '2027')

    expect(keys()).toEqual([
      key(conventionOptions('convention-a')),
      key(editionOptions('convention-a', '2027')),
      key(editionsOptions('convention-a')),
      key(programItemsOptions('convention-a', '2027')),
      key(partnersOptions('convention-a', '2027')),
      key(questionsOptions('convention-a', '2027')),
      key(gettingThereOptions('convention-a', '2027')),
      JSON.stringify(
        accountApi.public.shop.queryKey({
          input: { params: { slug: 'convention-a', editionSlug: '2027' } },
        }),
      ),
    ])
  })

  it("asks for what an edition's programme reads", () => {
    prefetchProgram(client, 'convention-a', '2027')

    expect(keys()).toEqual([
      key(conventionOptions('convention-a')),
      key(editionOptions('convention-a', '2027')),
      key(programItemsOptions('convention-a', '2027')),
    ])
  })

  it("asks for what a programme item's page reads", () => {
    prefetchProgramItem(client, 'convention-a', '2027', 'item-1')

    expect(keys()).toEqual([
      key(conventionOptions('convention-a')),
      key(programItemOptions('convention-a', '2027', 'item-1')),
      key(editionOptions('convention-a', '2027')),
    ])
  })
})
