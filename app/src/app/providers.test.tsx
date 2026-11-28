import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { useQuery } from '@tanstack/react-query'
import { toClientConfig, NEUTRAL_CONFIG } from '@/lib/config-schema'
import type { TelemetryClientConfig } from '@/lib/observability/telemetryConfig'
import { useAuthStore } from '@/stores/auth-store'
import { Providers } from './providers'

const config = toClientConfig(NEUTRAL_CONFIG)

const telemetryOff: TelemetryClientConfig = {
  key: '',
  host: '',
  release: '',
  commit: '',
  org: '',
  disabled: false,
  consoleForwarding: false,
}

function signInAs(id: number) {
  useAuthStore.setState({
    currentUser: { id, name: `User ${id}` } as never,
    isAuthenticated: true,
    isLoading: false,
  })
}

function signOut() {
  useAuthStore.setState({ currentUser: null, isAuthenticated: false, isLoading: false })
}

afterEach(() => {
  signOut()
  vi.restoreAllMocks()
})

function SecretList({ fetcher }: { fetcher: () => Promise<string> }) {
  const { data } = useQuery({ queryKey: ['queries'], queryFn: fetcher })
  return <div data-testid="rows">{data ?? 'loading'}</div>
}

describe('the query cache across an identity change', () => {
  it('does not serve one account the rows fetched for another', async () => {
    const fetcher = vi
      .fn<() => Promise<string>>()
      .mockResolvedValueOnce("alice's queries")
      .mockResolvedValueOnce("bob's queries")

    signInAs(1)
    const { rerender } = render(
      <Providers config={config} telemetry={telemetryOff} initialSession={null}>
        <SecretList fetcher={fetcher} />
      </Providers>
    )
    await waitFor(() => expect(screen.getByTestId('rows')).toHaveTextContent("alice's queries"))

    signInAs(2)
    rerender(
      <Providers config={config} telemetry={telemetryOff} initialSession={null}>
        <SecretList fetcher={fetcher} />
      </Providers>
    )

    await waitFor(() => expect(screen.getByTestId('rows')).toHaveTextContent("bob's queries"))
    expect(screen.queryByText("alice's queries")).not.toBeInTheDocument()
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('drops the cache on sign-out, not merely on the next sign-in', async () => {
    const fetcher = vi
      .fn<() => Promise<string>>()
      .mockResolvedValueOnce("alice's queries")
      .mockResolvedValueOnce("alice's queries again")

    signInAs(1)
    const { rerender } = render(
      <Providers config={config} telemetry={telemetryOff} initialSession={null}>
        <SecretList fetcher={fetcher} />
      </Providers>
    )
    await waitFor(() => expect(screen.getByTestId('rows')).toHaveTextContent("alice's queries"))

    signOut()
    rerender(
      <Providers config={config} telemetry={telemetryOff} initialSession={null}>
        <SecretList fetcher={fetcher} />
      </Providers>
    )

    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2))
  })

  it('keeps the cache while the identity is unchanged', async () => {
    const fetcher = vi.fn<() => Promise<string>>().mockResolvedValue("alice's queries")

    signInAs(1)
    const { rerender } = render(
      <Providers config={config} telemetry={telemetryOff} initialSession={null}>
        <SecretList fetcher={fetcher} />
      </Providers>
    )
    await waitFor(() => expect(screen.getByTestId('rows')).toHaveTextContent("alice's queries"))

    rerender(
      <Providers config={config} telemetry={telemetryOff} initialSession={null}>
        <SecretList fetcher={fetcher} />
      </Providers>
    )

    expect(fetcher).toHaveBeenCalledTimes(1)
  })
})

let mounts = 0

function Fragile() {
  const [instance] = useState(() => (mounts += 1))
  return <div data-testid="instance">{instance}</div>
}

describe('what survives the transition into a session', () => {
  beforeEach(() => {
    mounts = 0
  })

  it('does not tear down the tree when an anonymous visitor signs in', async () => {
    signOut()

    const { rerender } = render(
      <Providers config={config} telemetry={telemetryOff} initialSession={null}>
        <Fragile />
      </Providers>
    )
    await waitFor(() => expect(screen.getByTestId('instance')).toHaveTextContent('1'))

    signInAs(1)
    rerender(
      <Providers config={config} telemetry={telemetryOff} initialSession={null}>
        <Fragile />
      </Providers>
    )

    expect(screen.getByTestId('instance')).toHaveTextContent('1')
    expect(mounts).toBe(1)
  })

  it('still tears it down when one account replaces another', async () => {
    signInAs(1)

    const { rerender } = render(
      <Providers config={config} telemetry={telemetryOff} initialSession={null}>
        <Fragile />
      </Providers>
    )
    await waitFor(() => expect(screen.getByTestId('instance')).toHaveTextContent('1'))

    signInAs(2)
    rerender(
      <Providers config={config} telemetry={telemetryOff} initialSession={null}>
        <Fragile />
      </Providers>
    )

    await waitFor(() => expect(screen.getByTestId('instance')).toHaveTextContent('2'))
  })

  it('still tears it down on the way out', async () => {
    signInAs(1)

    const { rerender } = render(
      <Providers config={config} telemetry={telemetryOff} initialSession={null}>
        <Fragile />
      </Providers>
    )
    await waitFor(() => expect(screen.getByTestId('instance')).toHaveTextContent('1'))

    signOut()
    rerender(
      <Providers config={config} telemetry={telemetryOff} initialSession={null}>
        <Fragile />
      </Providers>
    )

    await waitFor(() => expect(screen.getByTestId('instance')).toHaveTextContent('2'))
  })
})
