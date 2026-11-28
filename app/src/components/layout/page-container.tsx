import { cn } from '@/lib/utils'

export type PageWidth = 'full' | 'narrow'

export const NARROW_WIDTH_CLASS = 'max-w-3xl'

const WIDTH_CLASS: Record<PageWidth, string> = {
  full: '',
  narrow: NARROW_WIDTH_CLASS,
}

interface PageContainerProps {
  width?: PageWidth
  className?: string
  children: React.ReactNode
}

export function PageContainer({
  width = 'full',
  className,
  children,
}: PageContainerProps) {
  return <div className={cn('p-6', WIDTH_CLASS[width], className)}>{children}</div>
}
