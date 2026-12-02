'use client'

import type { KeyboardEvent } from 'react'
import { ChevronLeft, ChevronRight, XIcon } from 'lucide-react'
import type { ImageCell } from '../../lib/visualizations/column-display'
import { Button } from '../ui/button'
import { Dialog, DialogClose, DialogContent, DialogTitle } from '../ui/dialog'
import { IconButton } from '../shared/icon-button'

interface ImageViewerProps {
  images: ImageCell[]
  index: number | null
  onIndexChange: (index: number) => void
  onClose: () => void
}

export function ImageViewer({ images, index, onIndexChange, onClose }: ImageViewerProps) {
  const image = index == null ? undefined : images[index]
  const position = index ?? 0
  const hasPrevious = position > 0
  const hasNext = position < images.length - 1

  const step = (by: number) => {
    const next = position + by
    if (next >= 0 && next < images.length) onIndexChange(next)
  }

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      step(-1)
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      step(1)
    }
  }

  return (
    <Dialog open={!!image} onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent
        data-veodyn-part="image-viewer"
        className="flex w-[95vw] flex-col gap-3"
        onKeyDown={handleKeyDown}
      >
        {image && (
          <>
            <div className="flex items-center gap-2">
              <DialogTitle className="min-w-0 flex-1 truncate">{image.title || image.alt || 'Image'}</DialogTitle>
              <span className="text-xs text-muted-foreground tabular-nums">
                {position + 1} of {images.length}
              </span>
              <DialogClose render={<Button variant="ghost" size="icon-sm" aria-label="Close" />}>
                <XIcon />
              </DialogClose>
            </div>
            <div className="relative flex min-h-0 items-center justify-center">
              <IconButton
                tooltip="Previous image"
                variant="secondary"
                size="icon-lg"
                className="absolute left-0"
                disabled={!hasPrevious}
                onClick={() => step(-1)}
              >
                <ChevronLeft />
              </IconButton>
              <img
                src={image.src}
                alt={image.alt}
                className="max-h-[80vh] max-w-full object-contain"
              />
              <IconButton
                tooltip="Next image"
                variant="secondary"
                size="icon-lg"
                className="absolute right-0"
                disabled={!hasNext}
                onClick={() => step(1)}
              >
                <ChevronRight />
              </IconButton>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
