'use client'

import { useId, useState } from 'react'
import { useRouter } from 'next/navigation'
import { PageHeader } from '@/components/layout/page-header'
import { DestinationIcon } from '@/components/destinations/destination-icon'
import { configOptions, missingRequiredMessage } from '@/components/destinations/destination-config'
import { FieldError, useFieldErrors } from '@/components/forms/field-errors'
import { schemaFields } from '@/components/forms/schema-fields'
import { DynamicForm } from '@/components/forms/dynamic-form'
import { useToast } from '@/components/shared/toast-provider'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useUpdateDestination } from '@/hooks/use-destinations'
import type { MockDestination, MockDestinationType } from '@/lib/mock-data'
import { PageContainer } from '@/components/layout/page-container'

export function DestinationEditForm({
  destination,
  typeSchema,
}: {
  destination: MockDestination
  typeSchema: MockDestinationType | undefined
}) {
  const router = useRouter()
  const toast = useToast()
  const updateDestination = useUpdateDestination()
  const nameId = useId()
  const [name, setName] = useState(destination.name)
  const [values, setValues] = useState<Record<string, unknown>>(destination.options ?? {})
  const [error, setError] = useState<string | null>(null)
  const fieldErrors = useFieldErrors()

  const fields = schemaFields(typeSchema?.configuration_schema)

  const fail = (message: string) => {
    setError(message)
    toast.error(message)
  }

  const handleSave = async () => {
    if (!name.trim()) {
      setError(null)
      fieldErrors.fail({ [nameId]: 'Give the destination a name.' })
      return
    }
    const options = configOptions(fields, values)
    const incomplete = missingRequiredMessage(fields, options)
    if (incomplete) {
      fail(incomplete)
      return
    }
    try {
      await updateDestination.mutateAsync({
        id: destination.id,
        name: name.trim(),
        type: destination.type,
        options,
      })
    } catch (err) {
      fail(err instanceof Error ? err.message : 'Could not save the destination.')
      return
    }
    setError(null)
    toast.success(`Saved "${name.trim()}".`)
  }

  return (
    <PageContainer width="narrow">
      <PageHeader
        title={destination.name}
        description={typeSchema?.name ?? destination.type}
        action={<DestinationIcon type={destination.type} className="h-6 w-6 text-primary" />}
      />
      <Card className="p-6">
        <div>
          <Label htmlFor={nameId} className="mb-1 block" required>
            Name
          </Label>
          <Input
            id={nameId}
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              fieldErrors.clear(nameId)
            }}
            required
            aria-required="true"
            {...fieldErrors.fieldProps(nameId)}
          />
          <FieldError fieldId={nameId} message={fieldErrors.errors[nameId]} />
        </div>
        <DynamicForm fields={fields} values={values} onChange={setValues} />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => router.back()}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={updateDestination.isPending}>
            Save
          </Button>
        </div>
      </Card>
    </PageContainer>
  )
}
