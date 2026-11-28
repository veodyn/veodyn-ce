import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { renderWithProviders } from '@/test/utils'
import { QueryDraftBadge, DRAFT_BADGE_EXPLANATION } from './query-draft-badge'
import { QueryEditorHeader } from './query-editor-header'
import type { MockQuery } from '@/lib/mock-data'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/queries/7',
}))

const noop = () => {}

function features(queryDrafts: boolean) {
  return { config: { features: { query_snippets: false, query_drafts: queryDrafts } } }
}

function query(overrides: Partial<MockQuery>): MockQuery {
  return {
    id: 7,
    name: 'Rail boardings',
    query: 'select 1',
    tags: [],
    is_favorite: false,
    ...overrides,
  } as unknown as MockQuery
}

function renderHeader(existingQuery: MockQuery, queryDrafts = true) {
  return renderWithProviders(
    <QueryEditorHeader
      existingQuery={existingQuery}
      queryId={existingQuery.id}
      isDirty={false}
      onOpenSchedule={noop}
      onOpenApiKey={noop}
      onOpenAddToDashboard={noop}
      onOpenPermissions={noop}
    />,
    features(queryDrafts)
  )
}

describe('QueryDraftBadge', () => {
  it('says Draft and explains what a draft is and is not', () => {
    renderWithProviders(<QueryDraftBadge />)

    expect(screen.getByText('Draft')).toBeInTheDocument()

    const explanation = screen.getByText(DRAFT_BADGE_EXPLANATION, { exact: false })
    expect(explanation).toHaveClass('sr-only')
    expect(DRAFT_BADGE_EXPLANATION).toMatch(/listed only for you/i)
    expect(DRAFT_BADGE_EXPLANATION).toMatch(/not a permission/i)
    expect(DRAFT_BADGE_EXPLANATION).toMatch(/open this query by link/i)
    expect(DRAFT_BADGE_EXPLANATION).not.toMatch(/does not hide the query/i)
  })
})

describe('QueryEditorHeader draft state', () => {
  it('marks a draft query beside its title', () => {
    renderHeader(query({ is_draft: true }))

    expect(screen.getByText('Draft')).toBeInTheDocument()
  })

  it('does not mark a shared query', () => {
    renderHeader(query({ is_draft: false }))

    expect(screen.queryByText('Draft')).not.toBeInTheDocument()
  })

  it('says nothing about drafts at all with the workflow off', () => {
    renderHeader(query({ is_draft: true }), false)

    expect(screen.getByText('Rail boardings')).toBeInTheDocument()
    expect(screen.queryByText('Draft')).not.toBeInTheDocument()
  })
})
