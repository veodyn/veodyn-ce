import type { Geometry } from 'geojson'

const COORDINATE_DEPTH: Record<string, number> = {
  Point: 0,
  MultiPoint: 1,
  LineString: 1,
  MultiLineString: 2,
  Polygon: 2,
  MultiPolygon: 3,
}

function isPosition(value: unknown): boolean {
  if (!Array.isArray(value) || value.length < 2) return false
  return value.every((entry) => typeof entry === 'number' && Number.isFinite(entry))
}

function isNested(value: unknown, depth: number): boolean {
  if (depth === 0) return isPosition(value)
  if (!Array.isArray(value) || value.length === 0) return false
  return value.every((entry) => isNested(entry, depth - 1))
}

function isGeometry(value: unknown): value is Geometry {
  if (value == null || typeof value !== 'object' || Array.isArray(value)) return false
  const { type, coordinates, geometries } = value as {
    type?: unknown
    coordinates?: unknown
    geometries?: unknown
  }
  if (typeof type !== 'string') return false
  if (type === 'GeometryCollection') {
    return Array.isArray(geometries) && geometries.length > 0 && geometries.every(isGeometry)
  }
  const depth = COORDINATE_DEPTH[type]
  return depth !== undefined && isNested(coordinates, depth)
}

export function parseGeometryCell(cell: unknown): Geometry | null {
  if (cell == null || cell === '') return null

  let parsed: unknown = cell
  if (typeof cell === 'string') {
    try {
      parsed = JSON.parse(cell)
    } catch {
      return null
    }
  }

  if (parsed == null || typeof parsed !== 'object' || Array.isArray(parsed)) return null
  if ((parsed as { type?: unknown }).type === 'Feature') {
    const geometry = (parsed as { geometry?: unknown }).geometry
    return isGeometry(geometry) ? geometry : null
  }
  return isGeometry(parsed) ? parsed : null
}
