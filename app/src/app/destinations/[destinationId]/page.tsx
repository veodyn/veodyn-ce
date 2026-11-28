'use client'

import { use } from 'react'
import { DestinationEditForm } from '@/components/destinations/destination-edit-form'
import { NoData } from '@/components/ui/no-data'
import { SkeletonCard } from '@/components/ui/skeleton-card'
import { useDestination, useDestinationTypes } from '@/hooks/use-destinations'
import { PageContainer } from '@/components/layout/page-container'


export default function DestinationEditPage({ params }: { params: Promise<{ destinationId: string }> }) {
  const { destinationId } = use(params)
  const parsed = Number.parseInt(destinationId, 10)
  const id = Number.isNaN(parsed) ? undefined : parsed

  const { data: dest, isLoading, isError } = useDestination(id)
  const { data: types, isLoading: typesLoading, isError: typesError } = useDestinationTypes()

  if (isLoading || typesLoading) {
    return (
      <PageContainer width="narrow">
        <SkeletonCard lines={4} />
      </PageContainer>
    )
  }

  if (isError || typesError) {
    return (
      <PageContainer width="narrow">
        <NoData message="Unable to load this destination. It may have been deleted, or the request was refused." />
      </PageContainer>
    )
  }

  if (!dest) {
    return (
      <PageContainer width="narrow">
        <NoData message="Destination not found." />
      </PageContainer>
    )
  }

  const typeSchema = types?.find((t) => t.type === dest.type)

  return <DestinationEditForm key={dest.id} destination={dest} typeSchema={typeSchema} />
}
