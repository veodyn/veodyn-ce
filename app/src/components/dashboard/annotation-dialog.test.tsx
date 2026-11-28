import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ConfigProvider } from '@/components/config/config-provider'
import { Button } from '@/components/ui/button'
import { NEUTRAL_CONFIG, toClientConfig } from '@/lib/config-schema'
import { renderWithProviders } from '@/test/utils'
import { AnnotationDialog } from './annotation-dialog'
import type { Annotation } from '@veodyn/viz/types/annotation'
import type { FeatureDescriptor } from '@/features/types'

function SuggestPanelStub() {
  return <Button variant="outline">Suggest annotations</Button>
}

vi.mock('@/features/generated-registry', () => {
  const FEATURES: Record<string, FeatureDescriptor> = {
    drafts: {
      id: 'drafts',
      nav: [],
      routes: [],
      slots: { 'dashboard.annotationSuggest': async () => ({ default: SuggestPanelStub }) },
    },
  }
  return { FEATURES }
})

const existingAnnotations: Annotation[] = [
  {
    id: 1,
    dashboard_id: 1,
    widget_id: null,
    start: '2026-03-05T00:00:00Z',
    end: null,
    label: 'K Line extension opens to the public',
    source: 'manual',
    created_at: '2026-03-05T09:00:00Z',
  },
]

const createMutate = vi.fn()
const deleteMutate = vi.fn()

vi.mock('@/hooks/use-annotations', () => ({
  useAnnotations: () => ({ data: existingAnnotations, isLoading: false }),
  useCreateAnnotation: () => ({ mutate: createMutate }),
  useDeleteAnnotation: () => ({ mutate: deleteMutate }),
}))

beforeEach(() => {
  createMutate.mockReset()
  deleteMutate.mockReset()
})

function createRejects(message: string) {
  createMutate.mockImplementation(
    (_payload: unknown, opts?: { onError?: (e: unknown) => void }) => {
      opts?.onError?.(new Error(message))
    }
  )
}

async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>, label: string) {
  await user.type(screen.getByLabelText(/label/i), label)
  fireEvent.change(screen.getByLabelText('Start (UTC)*'), { target: { value: '2026-04-01T09:00' } })
  await user.click(screen.getByRole('button', { name: /add annotation/i }))
}

function renderDialog(aiEnabled = false) {
  const config = {
    ...toClientConfig(NEUTRAL_CONFIG),
    ai: { enabled: aiEnabled },
  }
  return renderWithProviders(
    <ConfigProvider value={config}>
      <AnnotationDialog open onClose={() => {}} dashboardId={1} widgetId={7} />
    </ConfigProvider>
  )
}

describe('AnnotationDialog', () => {
  it('lists existing annotations for the dashboard', () => {
    renderDialog()
    expect(screen.getByText('K Line extension opens to the public')).toBeInTheDocument()
  })

  it('labels the start and end fields as UTC and explains the convention', () => {
    renderDialog()

    expect(screen.getByLabelText('Start (UTC)*')).toBeInTheDocument()
    expect(screen.getByLabelText('End (UTC)')).toBeInTheDocument()
    expect(screen.getByText(/times are utc, matching the chart axis/i)).toBeInTheDocument()
  })

  it('marks Label and Start required, and leaves End unmarked', () => {
    renderDialog()

    expect(screen.getByText('Label').querySelector('[data-slot="required-marker"]')).not.toBeNull()
    expect(screen.getByLabelText(/label/i)).toBeRequired()
    expect(screen.getByText('Start (UTC)').querySelector('[data-slot="required-marker"]')).not.toBeNull()
    expect(screen.getByLabelText('Start (UTC)*')).toBeRequired()
    expect(screen.getByText('End (UTC)').querySelector('[data-slot="required-marker"]')).toBeNull()
  })

  it('deleting a listed annotation calls delete with its id', async () => {
    const user = userEvent.setup()
    renderDialog()

    await user.click(screen.getByRole('button', { name: /delete annotation/i }))

    expect(deleteMutate).toHaveBeenCalledWith(1)
  })

  it('gives each delete button an accessible name that includes the annotation label', () => {
    renderDialog()

    expect(
      screen.getByRole('button', { name: 'Delete annotation K Line extension opens to the public' })
    ).toBeInTheDocument()
  })

  it('submitting the form calls create with the right payload', async () => {
    const user = userEvent.setup()
    renderDialog()

    await user.type(screen.getByLabelText(/label/i), 'Signal outage')
    fireEvent.change(screen.getByLabelText('Start (UTC)*'), { target: { value: '2026-04-01T09:00' } })

    await user.click(screen.getByRole('button', { name: /add annotation/i }))

    expect(createMutate.mock.calls[0][0]).toEqual({
      dashboard_id: 1,
      widget_id: null,
      start: '2026-04-01T09:00',
      end: null,
      label: 'Signal outage',
      source: 'manual',
    })
  })

  it('pins the annotation to the widget when the toggle is checked', async () => {
    const user = userEvent.setup()
    renderDialog()

    await user.type(screen.getByLabelText(/label/i), 'Sensor recalibration')
    fireEvent.change(screen.getByLabelText('Start (UTC)*'), { target: { value: '2026-04-02T08:30' } })
    await user.click(screen.getByRole('checkbox', { name: /pin to this widget only/i }))

    await user.click(screen.getByRole('button', { name: /add annotation/i }))

    expect(createMutate.mock.calls[0][0]).toMatchObject({ widget_id: 7 })
  })

  it('says so when the write is refused, instead of clearing as though it saved', async () => {
    const user = userEvent.setup()
    createRejects('Method Not Allowed')
    renderDialog()

    await fillAndSubmit(user, 'Signal outage')

    expect(screen.getByText(/was not saved/i)).toBeInTheDocument()
    expect(screen.getByText(/Method Not Allowed/)).toBeInTheDocument()
    expect(screen.getByLabelText(/label/i)).toHaveValue('Signal outage')
  })

  it('clears the form once the write is accepted', async () => {
    const user = userEvent.setup()
    createMutate.mockImplementation(
      (_payload: unknown, opts?: { onSuccess?: () => void }) => opts?.onSuccess?.()
    )
    renderDialog()

    await fillAndSubmit(user, 'Signal outage')

    expect(screen.getByLabelText(/label/i)).toHaveValue('')
    expect(screen.queryByText(/was not saved/i)).not.toBeInTheDocument()
  })

  it('does not create an annotation when the label is empty', async () => {
    const user = userEvent.setup()
    renderDialog()

    fireEvent.change(screen.getByLabelText('Start (UTC)*'), { target: { value: '2026-04-01T09:00' } })
    await user.click(screen.getByRole('button', { name: /add annotation/i }))

    expect(createMutate).not.toHaveBeenCalled()
  })

  it('does not create an annotation when start is missing', async () => {
    const user = userEvent.setup()
    renderDialog()

    await user.type(screen.getByLabelText(/label/i), 'No start time')
    await user.click(screen.getByRole('button', { name: /add annotation/i }))

    expect(createMutate).not.toHaveBeenCalled()
  })

  it('flags an empty label as the invalid field, links its message and moves focus to it', async () => {
    const user = userEvent.setup()
    renderDialog()

    fireEvent.change(screen.getByLabelText('Start (UTC)*'), { target: { value: '2026-04-01T09:00' } })
    await user.click(screen.getByRole('button', { name: /add annotation/i }))

    const label = screen.getByLabelText(/label/i)
    expect(label).toHaveAttribute('aria-invalid', 'true')
    expect(label).toHaveAccessibleDescription('Label is required.')
    expect(label).toHaveFocus()
    expect(screen.getByLabelText('Start (UTC)*')).not.toHaveAttribute('aria-invalid', 'true')
  })

  it('flags a missing start as the invalid field and moves focus to it', async () => {
    const user = userEvent.setup()
    renderDialog()

    await user.type(screen.getByLabelText(/label/i), 'No start time')
    await user.click(screen.getByRole('button', { name: /add annotation/i }))

    const start = screen.getByLabelText('Start (UTC)*')
    expect(start).toHaveAttribute('aria-invalid', 'true')
    expect(start).toHaveAccessibleDescription('Start must be a valid date and time.')
    expect(start).toHaveFocus()
    expect(screen.getByLabelText(/label/i)).not.toHaveAttribute('aria-invalid', 'true')
  })

  it('announces a refused write as an alert without blaming a field', async () => {
    const user = userEvent.setup()
    createRejects('Method Not Allowed')
    renderDialog()

    await fillAndSubmit(user, 'Signal outage')

    expect(screen.getByRole('alert')).toHaveTextContent(/was not saved/i)
    expect(screen.getByLabelText(/label/i)).not.toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Start (UTC)*')).not.toHaveAttribute('aria-invalid', 'true')
  })

  it('mounts the suggestion affordance only when AI is enabled', async () => {
    const disabled = renderDialog(false)
    expect(
      screen.queryByRole('button', { name: 'Suggest annotations' })
    ).not.toBeInTheDocument()
    expect(screen.getByLabelText(/label/i)).toBeInTheDocument()
    expect(screen.getByText('K Line extension opens to the public')).toBeInTheDocument()
    disabled.unmount()

    renderDialog(true)
    expect(
      await screen.findByRole('button', { name: 'Suggest annotations' })
    ).toBeInTheDocument()
  })
})
