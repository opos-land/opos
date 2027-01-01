import { admission } from './admission'
import { allocation } from './allocation'
import { participation } from './participation'
import { publication } from './publication'

export const journeys = [...publication, ...participation, ...admission, ...allocation].sort(
  (a, b) => a.id.localeCompare(b.id),
)
