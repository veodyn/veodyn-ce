import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ConfigProvider } from '@/components/config/config-provider'
import { toClientConfig, NEUTRAL_CONFIG } from '@/lib/config-schema'
import { AssistantWidget } from './assistant-widget'

function renderWidget(widgetUrl: string | null) {
  const config = toClientConfig({
    ...NEUTRAL_CONFIG,
    assistant: { ...NEUTRAL_CONFIG.assistant, widget_url: widgetUrl },
  })
  return render(
    <ConfigProvider value={config}>
      <AssistantWidget />
    </ConfigProvider>
  )
}

const TRIGGER = { name: /Research Veodyn data with AI/i }

describe('AssistantWidget (config-driven overlay)', () => {
  it('renders nothing when no assistant is configured (widget_url null)', () => {
    const { container } = renderWidget(null)
    expect(container).toBeEmptyDOMElement()
  })

  it('renders the trigger when an assistant widget_url is configured', () => {
    renderWidget('https://chat.example.com')
    expect(screen.getByRole('button', TRIGGER)).toBeInTheDocument()
    expect(screen.getByText(/Research Veodyn data with AI/)).toBeInTheDocument()
  })

  it('exposes the panel as a dialog, seals the page behind it, and closes on Escape', async () => {
    const user = userEvent.setup()
    renderWidget('https://chat.example.com')

    await user.click(screen.getByRole('button', TRIGGER))

    await screen.findByRole('dialog')

    expect(document.querySelector('script[src*="luka_embed.js"]')).toBeInTheDocument()

    expect(screen.queryByRole('button', TRIGGER)).not.toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    expect(document.querySelector('script[src*="luka_embed.js"]')).not.toBeInTheDocument()

    expect(screen.getByRole('button', TRIGGER)).toHaveFocus()
  })
})
