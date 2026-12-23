import { accountApi } from '../../../shared/lib/api'

/**
 * The numbers of the platform: `GET /admin/statistics`. They are those of the moment the screen
 * is opened (docs/specs/0035-platform-statistics.md, S2), so none is kept as fresh, nor kept at all
 * once the screen is left: the next visit would show it first as if it were the present.
 */
export const statisticsOptions = () =>
  accountApi.admin.statistics.queryOptions({ staleTime: 0, gcTime: 0 })
