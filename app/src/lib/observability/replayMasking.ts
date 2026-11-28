export const UNMASK_CLASS = 'ph-unmask'

function maskTextFn(text: string, element?: HTMLElement): string {
  if (!element) return '*'.repeat(text.length)
  if (element.closest(`.${UNMASK_CLASS}`) !== null) return text
  return '*'.repeat(text.length)
}

export const sessionRecordingOptions = {
  maskAllInputs: true,
  maskTextSelector: '*',
  maskTextFn,
} as const
