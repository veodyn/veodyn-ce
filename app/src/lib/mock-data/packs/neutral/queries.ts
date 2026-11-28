import type { MockQuery } from '../types/query-types'
import { mockQueriesSetA } from './queries-set-a'
import { mockQueriesSetB } from './queries-set-b'
import { vizQueriesC } from './viz-fixtures-c'
import { vizQueriesD } from './viz-fixtures-d'
import { vizQueriesE } from './viz-fixtures-e'
import { vizQueriesF } from './viz-fixtures-f'

export const mockQueries: MockQuery[] = [
  ...mockQueriesSetA,
  ...mockQueriesSetB,
  ...vizQueriesC,
  ...vizQueriesD,
  ...vizQueriesE,
  ...vizQueriesF,
]
