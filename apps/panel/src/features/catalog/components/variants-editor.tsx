import { msg } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { type MerchandiseItem } from '@opos/contract'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { notifySuccess } from '../../../shared/lib/notify'
import {
  Button,
  Checkbox,
  Input,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../shared/ui'
import { useCurrentTenant } from '../../tenants'
import { catalogKey, putStockOptions, putVariantsOptions } from '../api/catalog'
import {
  knownVariants,
  refusedStock,
  stockWrites,
  type VariantRow,
  variantGrid,
  variantsPlan,
} from '../model/merchandise'

// Only an item of more than 100 combinations, far past what a convention sells, gets pages.
const PAGE_SIZE = 100

const SAVED = { success: msg`The variants and their stock are saved.` }

/**
 * The variants of an item and the stock of each: the combinations of its axes, a page of them at a
 * time, each ticked while it exists. Saving sets which variants exist, then the stock of each one
 * whose number was changed here; the outcome is told once, when all of it is done. A stock saving
 * refuses opens its page and marks its field. The save names the variants the rows were filled
 * with: where someone changed them since, the API refuses it, the refusal is told as every failed
 * write is, and the rows are filled anew with the variants as they are.
 */
export function VariantsEditor({ item, canWrite }: { item: MerchandiseItem; canWrite: boolean }) {
  const { t, i18n } = useLingui()
  const { api } = useCurrentTenant()
  const queryClient = useQueryClient()
  const grid = useMemo(() => variantGrid(item), [item])
  const [draft, setDraft] = useState(() => grid.stored)
  const [offset, setOffset] = useState(0)
  const end = Math.min(offset + PAGE_SIZE, grid.count)
  const rows = Array.from({ length: end - offset }, (_, at) => {
    const index = offset + at
    return draft.get(index) ?? grid.rowAt(index)
  })
  const [problem, setProblem] = useState<'stock' | 'limit' | null>(null)
  const [pending, setPending] = useState(false)
  const params = { editionId: item.editionId, itemId: item.id }
  // Each write stays quiet: the editor tells one outcome for all of them.
  const putVariants = useMutation({ ...putVariantsOptions(api), meta: { success: false } })
  const putStock = useMutation({ ...putStockOptions(api), meta: { success: false } })
  const bare = item.axes.length === 0
  const change = (index: number, changes: Partial<VariantRow>) =>
    setDraft((current) =>
      new Map(current).set(index, { ...(current.get(index) ?? grid.rowAt(index)), ...changes }),
    )

  const save = async () => {
    // Include stored variants and edits on every page: the API replaces the whole list.
    const ordered = [...draft].sort(([left], [right]) => left - right)
    const plan = variantsPlan(ordered.map(([, row]) => row))
    setProblem('problem' in plan ? plan.problem : null)
    if ('problem' in plan) {
      if (plan.problem === 'stock') {
        const invalid = ordered.find(([, row]) => row === plan.row)
        if (invalid) setOffset(Math.floor(invalid[0] / PAGE_SIZE) * PAGE_SIZE)
      }
      return
    }
    setPending(true)
    try {
      // An item without axes keeps its one variant: only its stock is set.
      const saved = bare
        ? item
        : await putVariants.mutateAsync({
            params,
            body: { variants: plan.variants, known: knownVariants(item) },
          })
      for (const { variantId, stock } of stockWrites(item, saved, plan.stocks)) {
        await putStock.mutateAsync({ params: { ...params, variantId }, body: { stock } })
      }
      notifySuccess(SAVED, undefined)
    } catch {
      // The failed write told its own failure; what was saved before it is read again below.
    } finally {
      // The save stays off until the item is read again: one sent before would name the variants
      // as they were, and be refused for the change this one made.
      await queryClient
        .invalidateQueries({ queryKey: catalogKey(api) })
        .finally(() => setPending(false))
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="max-w-2xl text-sm">
        <Trans>
          A combination that is not ticked does not exist and cannot be bought. A variant at zero
          stock shows as unavailable. An unlimited variant sells only until the pre-order deadline
          of the edition.
        </Trans>
      </p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">
              <Trans>Variant</Trans>
            </TableHead>
            {!bare && (
              <TableHead scope="col">
                <Trans>Exists</Trans>
              </TableHead>
            )}
            <TableHead scope="col">
              <Trans>Stock</Trans>
            </TableHead>
            <TableHead scope="col">
              <Trans>Unlimited</Trans>
            </TableHead>
            {!bare && (
              <TableHead scope="col">
                <Trans context="a variant">Hidden</Trans>
              </TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row, at) => {
            const index = offset + at
            const name = bare ? t`The item itself` : row.labels.join(' · ')
            const off = !canWrite || !row.exists
            return (
              <TableRow key={row.valueIds.join(' ')}>
                <TableHead scope="row">{name}</TableHead>
                {!bare && (
                  <TableCell>
                    <Checkbox
                      aria-label={t`${name}: exists`}
                      checked={row.exists}
                      disabled={!canWrite}
                      onCheckedChange={(exists) => change(index, { exists })}
                    />
                  </TableCell>
                )}
                <TableCell>
                  <Input
                    aria-label={t`${name}: stock`}
                    aria-invalid={(problem === 'stock' && refusedStock(row)) || undefined}
                    inputMode="numeric"
                    className="w-24"
                    value={row.unlimited ? '' : row.stock}
                    disabled={off || row.unlimited}
                    onChange={(event) => change(index, { stock: event.target.value })}
                  />
                </TableCell>
                <TableCell>
                  <Checkbox
                    aria-label={t`${name}: unlimited`}
                    checked={row.unlimited}
                    disabled={off}
                    onCheckedChange={(unlimited) =>
                      change(index, { unlimited, stock: unlimited ? '' : row.stock || '0' })
                    }
                  />
                </TableCell>
                {!bare && (
                  <TableCell>
                    <Checkbox
                      aria-label={t`${name}: hidden`}
                      checked={row.hidden}
                      disabled={off}
                      onCheckedChange={(hidden) => change(index, { hidden })}
                    />
                  </TableCell>
                )}
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      {grid.count > PAGE_SIZE && (
        <div className="flex items-center gap-3 text-sm">
          <Button
            variant="outline"
            disabled={offset === 0}
            onClick={() => setOffset(offset - PAGE_SIZE)}
          >
            <Trans>Previous page</Trans>
          </Button>
          <Button variant="outline" disabled={end === grid.count} onClick={() => setOffset(end)}>
            <Trans>Next page</Trans>
          </Button>
          <p aria-live="polite">
            <Trans>
              Combinations {i18n.number(offset + 1)}–{i18n.number(end)} of {i18n.number(grid.count)}
            </Trans>
          </p>
        </div>
      )}
      {problem === 'stock' && (
        <p className="text-destructive text-sm">
          <Trans>
            Enter the stock of every variant that exists as a whole number from 0, or mark it
            unlimited.
          </Trans>
        </p>
      )}
      {problem === 'limit' && (
        <p className="text-destructive text-sm">
          <Trans>An item holds at most 100 variants. Untick some of the combinations.</Trans>
        </p>
      )}
      {canWrite && (
        <div>
          <Button disabled={pending} onClick={() => void save()}>
            <Trans>Save the variants and their stock</Trans>
          </Button>
        </div>
      )}
    </div>
  )
}
