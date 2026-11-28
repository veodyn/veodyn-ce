'use client'

import Link from 'next/link'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'

export interface ListPageTab {
  key: string
  label: string
}

export function ListPageTabs({
  tabs,
  active,
  href,
  label,
}: {
  tabs: readonly ListPageTab[]
  active: string
  href: (key: string) => string
  label: string
}) {
  return (
    <Tabs value={active}>
      <TabsList variant="line" aria-label={label}>
        {tabs.map((t) => (
          <TabsTrigger
            key={t.key}
            value={t.key}
            nativeButton={false}
            render={<Link href={href(t.key)} />}
          >
            {t.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}
