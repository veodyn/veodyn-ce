'use client'

import { useMemo, useState, useCallback } from 'react'
import { useThemeScope } from '../theme/theme-scope'
import Map, { Marker, Popup } from 'react-map-gl/maplibre'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { MockVisualization, QueryResultData } from '../../types/viz-data'
import type { RedashMapOptions } from '../../services/redash/visualization-options'
import { resolveSeriesColor } from '../../lib/chart-colors'
import { BASEMAP_DARK_STYLE, BASEMAP_LIGHT_STYLE } from '../../lib/visualizations/basemap-styles'

function renderTemplate(template: string, row: Record<string, unknown>): string {
  return template.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, key: string) => {
    const value = row[key]
    return value != null ? String(value) : ''
  })
}

function defaultPopupContent(row: Record<string, unknown>, data: QueryResultData): string {
  return data.columns.map((c) => `${c.friendly_name}: ${row[c.name] ?? ''}`).join('\n')
}

function zoomForSpan(span: number): number {
  if (!Number.isFinite(span) || span <= 0) return 11
  return Math.min(15, Math.max(2, Math.round(Math.log2(360 / span) - 1)))
}

interface MapRendererProps {
  visualization: MockVisualization
  data: QueryResultData
}

interface MarkerData {
  lat: number
  lon: number
  popupContent: string
  group?: string
  index: number
}

export function MapRenderer({ visualization, data }: MapRendererProps) {
  const options = (visualization.options ?? {}) as RedashMapOptions
  const latCol = options.latColName || 'lat'
  const lonCol = options.lonColName || 'lon'
  const classifyCol = options.classify || undefined
  const popupTemplate = options.popup?.template
  const popupEnabled = options.popup?.enabled !== false
  const [selectedMarker, setSelectedMarker] = useState<MarkerData | null>(null)
  const isDark = useThemeScope() === 'dark'

  const hasLatLon = data.columns.some((c) => c.name === latCol) && data.columns.some((c) => c.name === lonCol)

  const markers = useMemo(() => {
    if (!hasLatLon) return []
    return data.rows
      .map((row, i) => {
        const lat = Number(row[latCol])
        const lon = Number(row[lonCol])
        if (isNaN(lat) || isNaN(lon)) return null
        return {
          lat,
          lon,
          popupContent: popupTemplate ? renderTemplate(popupTemplate, row) : defaultPopupContent(row, data),
          group: classifyCol ? String(row[classifyCol] ?? '') : undefined,
          index: i,
        }
      })
      .filter(Boolean) as MarkerData[]
  }, [data, hasLatLon, latCol, lonCol, popupTemplate, classifyCol])

  const groups = classifyCol ? [...new Set(markers.map((m) => m.group ?? ''))] : []

  const view = useMemo(() => {
    if (markers.length === 0) return { lat: 20, lon: 0, zoom: 1 }
    const lats = markers.map((m) => m.lat)
    const lons = markers.map((m) => m.lon)
    const minLat = Math.min(...lats)
    const maxLat = Math.max(...lats)
    const minLon = Math.min(...lons)
    const maxLon = Math.max(...lons)
    return {
      lat: (minLat + maxLat) / 2,
      lon: (minLon + maxLon) / 2,
      zoom: zoomForSpan(Math.max(maxLat - minLat, maxLon - minLon)),
    }
  }, [markers])

  const handleMarkerClick = useCallback((marker: MarkerData) => {
    if (popupEnabled) setSelectedMarker(marker)
  }, [popupEnabled])

  if (!hasLatLon) {
    return (
      <div data-veodyn-part="empty" className="p-4 text-sm text-muted-foreground">
        Configure latitude and longitude columns to display map.
      </div>
    )
  }

  return (
    <div data-veodyn-part="map" className="relative h-full min-h-[400px] w-full">
      <Map
        initialViewState={{
          latitude: view.lat,
          longitude: view.lon,
          zoom: view.zoom,
        }}
        style={{ position: 'absolute', inset: 0 }}
        mapStyle={isDark ? BASEMAP_DARK_STYLE : BASEMAP_LIGHT_STYLE}
      >
        {markers.map((m) => (
          <Marker
            key={m.index}
            latitude={m.lat}
            longitude={m.lon}
            anchor="bottom"
            onClick={(e) => {
              e.originalEvent.stopPropagation()
              handleMarkerClick(m)
            }}
          >
            <div
              className="w-3 h-3 rounded-full border-2 border-white shadow cursor-pointer"
              style={{ backgroundColor: m.group != null ? resolveSeriesColor(m.group, groups.indexOf(m.group)) : 'var(--primary)' }}
            />
          </Marker>
        ))}
        {selectedMarker && (
          <Popup
            latitude={selectedMarker.lat}
            longitude={selectedMarker.lon}
            onClose={() => setSelectedMarker(null)}
            closeButton
            closeOnClick={false}
            anchor="bottom"
            offset={12}
            className="[&_.maplibregl-popup-content]:bg-popover! [&_.maplibregl-popup-content]:text-popover-foreground [&_.maplibregl-popup-tip]:border-t-popover!"
          >
            <div data-veodyn-part="map-popup" className="text-sm p-1 whitespace-pre-line">{selectedMarker.popupContent}</div>
          </Popup>
        )}
      </Map>
    </div>
  )
}
