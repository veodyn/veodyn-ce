'use client'

import { use, useState } from 'react'
import { useRouter } from 'next/navigation'
import { PageHeader } from '@/components/layout/page-header'
import { PageContainer } from '@/components/layout/page-container'
import { NoData } from '@/components/ui/no-data'
import { SkeletonCard } from '@/components/ui/skeleton-card'
import { FeedForm } from '@/components/published-feeds/feed-form'
import { ADMINISTERED_NOTE } from '@/components/published-feeds/administered-note'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { useToast } from '@/components/shared/toast-provider'
import {
  useAttempts,
  usePublishedFeed,
  usePublishNow,
  useUpdatePublishedFeed,
} from '@/hooks/use-published-feeds'
import { placeRefusal } from '@/lib/published-feed-refusals'
import { useAuthStore } from '@/stores/auth-store'
import type { PublishedFeedInput } from '@/types/published-feed'

export default function EditFeedPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params)
  const router = useRouter()
  const toast = useToast()
  const isAdmin = useAuthStore((s) => s.currentUser)?.isAdmin

  const { data: feed, isLoading, isError } = usePublishedFeed(slug)
  const { data: attempts, isLoading: attemptsLoading, isError: attemptsError } = useAttempts(slug)
  const update = useUpdatePublishedFeed()
  const publish = usePublishNow()

  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [pendingInput, setPendingInput] = useState<PublishedFeedInput | null>(null)
  const [confirmingGoDark, setConfirmingGoDark] = useState(false)

  if (!isAdmin) {
    return (
      <PageContainer width="narrow">
        <PageHeader title={`Edit ${slug}`} />
        <NoData card message={ADMINISTERED_NOTE} />
      </PageContainer>
    )
  }

  if (isLoading || attemptsLoading) {
    return (
      <PageContainer width="narrow">
        <SkeletonCard lines={4} />
      </PageContainer>
    )
  }

  if (isError || attemptsError) {
    return (
      <PageContainer width="narrow">
        <NoData message="Unable to load this feed. It may have been deleted, or the request was refused." />
      </PageContainer>
    )
  }

  if (!feed) {
    return (
      <PageContainer width="narrow">
        <NoData message="Feed not found." />
      </PageContainer>
    )
  }

  const isLive = (attempts ?? []).some((a) => a.isCurrent)

  const save = async (input: PublishedFeedInput, opts: { republish: boolean }) => {
    setError(null)
    setFieldErrors({})
    try {
      await update.mutateAsync({ slug, input })
      if (opts.republish) await publish.mutateAsync(slug)
      router.push(`/connect/feeds/${slug}`)
    } catch (err) {
      setConfirmingGoDark(false)
      const placed = placeRefusal(err, 'Could not save this feed.')
      setFieldErrors(placed.fieldErrors)
      setError(placed.formError)
      toast.error(placed.message)
    }
  }

  const handleSubmit = (input: PublishedFeedInput) => {
    if (isLive) {
      setPendingInput(input)
      setConfirmingGoDark(true)
      return
    }
    void save(input, { republish: false })
  }

  const handleConfirmGoDark = () => {
    if (!pendingInput) return
    void save(pendingInput, { republish: true })
  }

  const isPending = update.isPending || publish.isPending

  return (
    <PageContainer width="narrow">
      <PageHeader
        title={`Edit ${slug}`}
        description="A feed's address cannot be renamed; publish a new one to change it."
      />
      <FeedForm
        initial={feed}
        slugLocked
        submitLabel={isLive ? 'Save and republish' : 'Save'}
        isPending={isPending}
        error={error}
        fieldErrors={fieldErrors}
        onSubmit={handleSubmit}
        onCancel={() => router.push(`/connect/feeds/${slug}`)}
      />

      <ConfirmDialog
        open={confirmingGoDark}
        onOpenChange={setConfirmingGoDark}
        title="Take this feed off the air?"
        description={`Saving takes ${slug} off the air until a new publish attempt succeeds. Consumers of the address get nothing in the meantime.`}
        confirmLabel="Save anyway"
        destructive
        isPending={isPending}
        onConfirm={handleConfirmGoDark}
      />
    </PageContainer>
  )
}
