'use client'

import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { VisualizationRenderer } from '@veodyn/viz/components/visualizations/visualization-renderer'
import type { MockVisualization, QueryResultData } from '@/lib/mock-data'
import type { PlacedAnnotation } from '@veodyn/viz/lib/annotation-overlay'

interface ExpandedWidgetDialogProps {
  open: boolean
  onClose: () => void
  title: string
  visualization: MockVisualization
  data: QueryResultData
  annotations?: PlacedAnnotation[]
}

export function ExpandedWidgetDialog({
  open,
  onClose,
  title,
  visualization,
  data,
  annotations,
}: ExpandedWidgetDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogContent size="full" fill>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="h-full">
            <VisualizationRenderer visualization={visualization} data={data} annotations={annotations} />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
