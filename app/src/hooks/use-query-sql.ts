'use client'

import { useMemo } from 'react'
import { useAllQueries } from '@/hooks/use-queries'

export function useQuerySqlById(): Map<number, string> {
  const { data } = useAllQueries()
  return useMemo(() => {
    const map = new Map<number, string>()
    for (const query of data?.results ?? []) {
      if (typeof query.query === 'string') map.set(query.id, query.query)
    }
    return map
  }, [data])
}
