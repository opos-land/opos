import { accountApi } from '../../../shared/lib/api'

/**
 * The numbers of the platform: `GET /admin/statistics`. They are those of the moment the screen
 * is opened (docs/specs/0035-platform-statistics.md, S2), so none is kept as fresh.
 */
export const statisticsOptions = () => accountApi.admin.statistics.queryOptions({ staleTime: 0 })
