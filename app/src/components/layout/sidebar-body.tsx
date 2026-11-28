'use client'

import type { ReactElement } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { BookOpen, ChevronLeft, ChevronRight, HelpCircle, LogOut, User } from 'lucide-react'
import { cn } from '@/lib/utils'
import { LANDING_PATH } from '@/lib/landing-path'
import { IdentitySwitcher } from '@/components/auth/identity-switcher'
import { Slot } from '@/features/slots'
import type { NavSection } from '@/lib/sidebar-nav'
import type { Edition } from '@/lib/edition'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { ThemeToggle } from '@/components/theme/theme-toggle'

function ItemLabel({ label, collapsed }: { label: string; collapsed: boolean }) {
  return <span className={collapsed ? 'sr-only' : undefined}>{label}</span>
}

function RailTooltip({
  label,
  collapsed,
  children,
}: {
  label: string
  collapsed: boolean
  children: ReactElement
}) {
  if (!collapsed) return children
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  )
}

function EditionBadge({ edition, collapsed }: { edition: Edition; collapsed: boolean }) {
  if (collapsed) return <span className="sr-only">{edition.label}</span>
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Badge
            variant="outline"
            className="h-4 px-1.5 font-mono text-[0.68rem] tracking-wider text-muted-foreground"
          />
        }
      >
        <span aria-hidden="true" className="uppercase">
          {edition.code}
        </span>
        <span className="sr-only">{edition.label}</span>
      </TooltipTrigger>
      <TooltipContent side="bottom">{edition.label}</TooltipContent>
    </Tooltip>
  )
}

export function BrandMark({
  name,
  logo,
  edition,
  collapsed = false,
}: {
  name: string
  logo: string | null
  edition: Edition
  collapsed?: boolean
}) {
  return (
    <RailTooltip label={`Home · ${edition.label}`} collapsed={collapsed}>
      <Link
        href={LANDING_PATH}
        className={cn('flex items-center gap-2 h-14 shrink-0', collapsed ? 'justify-center px-0' : 'px-3')}
      >
        {logo ? (
          <Image
            src={logo}
            alt={name}
            width={24}
            height={24}
            className="size-6 rounded-sm object-contain shrink-0"
          />
        ) : null}
        <span
          className={cn(
            'font-display text-lg font-medium text-foreground',
            collapsed && logo && 'sr-only'
          )}
        >
          {collapsed && !logo ? name.charAt(0) : name}
        </span>
        <EditionBadge edition={edition} collapsed={collapsed} />
      </Link>
    </RailTooltip>
  )
}

export function SidebarNav({
  sections,
  pathname,
  collapsed = false,
  onNavigate,
}: {
  sections: NavSection[]
  pathname: string
  collapsed?: boolean
  onNavigate?: () => void
}) {
  return (
    <nav className={cn('flex flex-col gap-4 py-2', collapsed ? 'px-1.5' : 'px-2')}>
      {sections.map((section) => (
        <div key={section.id} className="flex flex-col gap-0.5">
          {section.label && collapsed ? (
            <Separator className="my-1" />
          ) : section.label ? (
            <p className="px-3 pt-2 pb-1 font-mono text-[0.68rem] uppercase tracking-wider text-muted-foreground">
              {section.label}
            </p>
          ) : null}
          {section.items.map((item) => {
            const isActive = pathname === item.href || pathname.startsWith(item.href + '/')
            const isExactMatch = pathname === item.href
            return (
              <RailTooltip key={item.href} label={item.label} collapsed={collapsed}>
                <Link
                  href={item.href}
                  aria-current={isExactMatch ? 'page' : undefined}
                  onClick={onNavigate}
                  className={cn(
                    'flex items-center gap-3 rounded-md py-2 text-sm transition-colors',
                    collapsed ? 'justify-center px-0' : 'px-3',
                    isActive
                      ? 'bg-accent text-foreground font-medium'
                      : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground'
                  )}
                >
                  <item.icon className="h-4 w-4 shrink-0" />
                  <ItemLabel label={item.label} collapsed={collapsed} />
                  <Slot id={`nav.rowBadge:${item.href}`} props={{}} fallback={null} />
                </Link>
              </RailTooltip>
            )
          })}
        </div>
      ))}
    </nav>
  )
}

export function SidebarFooter({
  helpUrl,
  docsUrl,
  onLogout,
  collapsed = false,
  onToggleCollapsed,
  onNavigate,
}: {
  helpUrl: string | null
  docsUrl: string | null
  onLogout: () => void | Promise<void>
  collapsed?: boolean
  onToggleCollapsed?: () => void
  onNavigate?: () => void
}) {
  const row = cn(
    'flex items-center gap-3 rounded-md py-2 text-sm text-muted-foreground hover:bg-accent/60 hover:text-foreground',
    collapsed ? 'justify-center px-0' : 'px-3'
  )
  return (
    <div className={cn('mt-auto flex flex-col gap-0.5 py-2', collapsed ? 'px-1.5' : 'px-2')}>
      <ThemeToggle collapsed={collapsed} />
      {onToggleCollapsed ? (
        <RailTooltip label="Expand sidebar" collapsed={collapsed}>
          <Button
            variant="ghost"
            size="sm"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
            className={cn(
              'w-full gap-3 text-muted-foreground hover:text-foreground',
              collapsed ? 'justify-center px-0' : 'justify-start px-3'
            )}
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4 shrink-0" />
            ) : (
              <ChevronLeft className="h-4 w-4 shrink-0" />
            )}
            <ItemLabel label="Collapse" collapsed={collapsed} />
          </Button>
        </RailTooltip>
      ) : null}
      <Separator className="my-2" />
      {collapsed ? null : <IdentitySwitcher />}
      <RailTooltip label="Profile" collapsed={collapsed}>
        <Link href="/profile" onClick={onNavigate} className={row}>
          <User className="h-4 w-4 shrink-0" />
          <ItemLabel label="Profile" collapsed={collapsed} />
        </Link>
      </RailTooltip>
      {docsUrl ? (
        <RailTooltip label="Documentation (opens in a new tab)" collapsed={collapsed}>
          <a href={docsUrl} target="_blank" rel="noopener noreferrer" className={row}>
            <BookOpen className="h-4 w-4 shrink-0" />
            <ItemLabel label="Documentation" collapsed={collapsed} />
          </a>
        </RailTooltip>
      ) : null}
      {helpUrl ? (
        <RailTooltip label="Help (opens in a new tab)" collapsed={collapsed}>
          <a href={helpUrl} target="_blank" rel="noopener noreferrer" className={row}>
            <HelpCircle className="h-4 w-4 shrink-0" />
            <ItemLabel label="Help" collapsed={collapsed} />
          </a>
        </RailTooltip>
      ) : null}
      <RailTooltip label="Sign Out" collapsed={collapsed}>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => void onLogout()}
          className={cn(
            'w-full gap-3 text-muted-foreground hover:text-foreground',
            collapsed ? 'justify-center px-0' : 'justify-start px-3'
          )}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <ItemLabel label="Sign Out" collapsed={collapsed} />
        </Button>
      </RailTooltip>
    </div>
  )
}
