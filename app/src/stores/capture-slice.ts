import type { StateCreator } from 'zustand'
import { mockCaptures } from '@/lib/mock-data'
import { cadenceLabel } from '@/lib/capture-status'
import type { Capture } from '@/types/capture'
import type { MockDataState } from './mock-data-store'

export interface CaptureSlice {
  captures: Capture[]
  setCaptureExpectation: (captureId: string, seconds: number | null) => void
  setCaptureAlert: (captureId: string, armed: boolean) => void
}

export const createCaptureSlice: StateCreator<MockDataState, [], [], CaptureSlice> = (set) => ({
  captures: [...mockCaptures],

  setCaptureExpectation: (captureId, seconds) =>
    set((s) => ({
      captures: s.captures.map((capture) =>
        capture.id === captureId
          ? {
              ...capture,
              cadence: seconds == null ? 'not scheduled' : cadenceLabel(seconds),
              cadenceSource: seconds == null ? 'none' : 'declared',
              expectedIntervalSeconds: seconds,
            }
          : capture
      ),
    })),

  setCaptureAlert: (captureId, armed) =>
    set((s) => ({
      captures: s.captures.map((capture) =>
        capture.id === captureId ? { ...capture, alertId: armed ? 1 : null } : capture
      ),
    })),
})
