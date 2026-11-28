'use client'

import { useEffect, useMemo, useState } from 'react'
import cloud from 'd3-cloud'
import type { MockVisualization, QueryResultData } from '../../types/viz-data'
import type { RedashWordCloudOptions } from '../../services/redash/visualization-options'
import { resolveSeriesColor } from '../../lib/chart-colors'
import { FILLABLE_PANEL_HEIGHT } from '../../lib/chart-marks'
import { buildWordCloudModel, type WordDatum } from './word-cloud-model'

const SIZE = 480

interface WordCloudRendererProps {
  visualization: MockVisualization
  data: QueryResultData
}

interface CloudWord extends WordDatum {
  x?: number
  y?: number
  rotate?: number
}

export function WordCloudRenderer({ visualization, data }: WordCloudRendererProps) {
  const options = useMemo(() => (visualization.options ?? {}) as RedashWordCloudOptions, [visualization.options])
  const model = useMemo(() => buildWordCloudModel(options, data), [options, data])
  const [placedWords, setPlacedWords] = useState<CloudWord[]>([])

  useEffect(() => {
    if (model.words.length === 0) return
    let cancelled = false
    try {
      const layout = cloud<CloudWord>()
        .size([SIZE, SIZE])
        .padding(2)
        .font('sans-serif')
        .rotate((w) => w.angle)
        .fontSize((w) => w.fontSize)
        .random(() => 0.5)
        .words(model.words.map((w) => ({ ...w })))
        .on('end', (words) => {
          if (cancelled) return
          setPlacedWords(words)
        })
      layout.start()
      return () => {
        cancelled = true
        layout.stop()
      }
    } catch {
      return () => {
        cancelled = true
      }
    }
  }, [model])

  if (!options.column) {
    return <div data-veodyn-part="empty" className="p-4 text-sm text-muted-foreground">Word cloud requires a word column.</div>
  }
  if (model.words.length === 0) {
    return <div data-veodyn-part="empty" className="p-4 text-sm text-muted-foreground">No words to display.</div>
  }

  return (
    <div className="p-4 flex" style={{ height: FILLABLE_PANEL_HEIGHT }}>
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="Word cloud"
      >
        <g transform={`translate(${SIZE / 2}, ${SIZE / 2})`}>
          {placedWords.map((word) => (
            <text
              key={word.text}
              textAnchor="middle"
              fill={resolveSeriesColor(word.text, word.rank)}
              fontSize={word.fontSize}
              transform={`translate(${word.x ?? 0}, ${word.y ?? 0}) rotate(${word.rotate ?? 0})`}
            >
              {word.text}
            </text>
          ))}
        </g>
      </svg>
    </div>
  )
}
