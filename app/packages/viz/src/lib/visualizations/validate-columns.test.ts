import { describe, expect, it } from 'vitest'
import type { QueryResultData } from '../../types/viz-data'
import { missingMappedColumns, missingNamedColumns } from './validate-columns'

const data: QueryResultData = {
  columns: [
    { name: 'name', friendly_name: 'name', type: 'string' },
    { name: 'num_bikes_available', friendly_name: 'num_bikes_available', type: 'integer' },
  ],
  rows: [{ name: 'a', num_bikes_available: 1 }],
}

describe('missingNamedColumns', () => {
  const keys = [
    { key: 'latColName', label: 'latitude' },
    { key: 'lonColName', label: 'longitude' },
  ]

  it('reports a column the result does not have', () => {
    expect(missingNamedColumns({ latColName: 'lat' }, keys, data)).toEqual([
      'The latitude column "lat" is not in this query result.',
    ])
  })

  it('says nothing about a column that exists', () => {
    expect(missingNamedColumns({ latColName: 'name' }, keys, data)).toEqual([])
  })

  it('treats unset and empty as unconfigured rather than broken', () => {
    expect(missingNamedColumns({}, keys, data)).toEqual([])
    expect(missingNamedColumns({ latColName: '' }, keys, data)).toEqual([])
  })

  it('reports each bad key separately', () => {
    expect(missingNamedColumns({ latColName: 'a', lonColName: 'b' }, keys, data)).toHaveLength(2)
  })

  describe('a key that only applies in some modes', () => {
    const gated = [
      { key: 'valueColumn', label: 'value' },
      {
        key: 'geometryColumn',
        label: 'geometry',
        appliesTo: (options: Record<string, unknown>) => options.boundarySource === 'column',
      },
    ]

    it('checks the gated key when its mode is on', () => {
      expect(missingNamedColumns({ boundarySource: 'column', geometryColumn: 'ghost' }, gated, data)).toEqual([
        'The geometry column "ghost" is not in this query result.',
      ])
    })

    it('says nothing about the gated key when its mode is off', () => {
      expect(missingNamedColumns({ geometryColumn: 'ghost' }, gated, data)).toEqual([])
      expect(missingNamedColumns({ boundarySource: 'map', geometryColumn: 'ghost' }, gated, data)).toEqual([])
    })

    it('still checks the ungated keys in either mode', () => {
      expect(missingNamedColumns({ valueColumn: 'ghost' }, gated, data)).toEqual([
        'The value column "ghost" is not in this query result.',
      ])
      expect(missingNamedColumns({ boundarySource: 'column', valueColumn: 'ghost' }, gated, data)).toEqual([
        'The value column "ghost" is not in this query result.',
      ])
    })
  })
})

describe('missingMappedColumns', () => {
  it('reports a mapped column the result does not have', () => {
    expect(missingMappedColumns({ columnMapping: { capacity: 'y' } }, data)).toEqual([
      'The y column "capacity" is not in this query result.',
    ])
  })

  it('says nothing about a mapping that resolves', () => {
    expect(
      missingMappedColumns({ columnMapping: { name: 'x', num_bikes_available: 'y' } }, data)
    ).toEqual([])
  })

  it('ignores entries that do not carry a real role', () => {
    expect(missingMappedColumns({ columnMapping: { gone: 'unused' } }, data)).toEqual([])
  })

  it('reports a missing sankey source or target', () => {
    expect(missingMappedColumns({ columnMapping: { old_origin: 'source' } }, data)).toEqual([
      'The source column "old_origin" is not in this query result.',
    ])
    expect(missingMappedColumns({ columnMapping: { old_dest: 'target' } }, data)).toHaveLength(1)
  })

  it('reports a stale bubble size column now that a renderer reads it', () => {
    expect(missingMappedColumns({ columnMapping: { old_weight: 'size' } }, data)).toEqual([
      'The size column "old_weight" is not in this query result.',
    ])
  })

  it('says nothing about a size column the result still has', () => {
    expect(
      missingMappedColumns({ columnMapping: { name: 'x', num_bikes_available: 'size' } }, data)
    ).toEqual([])
  })

  it('tolerates a missing or malformed mapping', () => {
    expect(missingMappedColumns({}, data)).toEqual([])
    expect(missingMappedColumns({ columnMapping: 'nonsense' }, data)).toEqual([])
  })
})
