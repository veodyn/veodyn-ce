'use client'

import { useState } from 'react'
import { usePathname } from 'next/navigation'
import { Menu } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'
import { useToast } from '@/components/shared/toast-provider'
import { useConfig } from '@/components/config/config-provider'
import { buildSidebarSections } from '@/lib/sidebar-nav'
import { enabledFeatures, featureNavRows } from '@/features'
import { instanceEdition } from '@/lib/edition'
import { useAiChatEnabled } from '@/hooks/use-chat'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { BrandMark, SidebarNav, SidebarFooter } from './sidebar-body'
import { useSidebarCollapsed } from './use-sidebar-collapsed'
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'

export function AppSidebar() {
  const pathname = usePathname()
  const currentUser = useAuthStore((s) => s.currentUser)
  const logout = useAuthStore((s) => s.logout)
  const toast = useToast()
  const config = useConfig()
  const { brand, domains, features, deployment } = config
  const [mobileOpen, setMobileOpen] = useState(false)
  const [collapsed, toggleCollapsed] = useSidebarCollapsed()
  const edition = instanceEdition(deployment.scale)
  const aiChat = useAiChatEnabled()

  const handleLogout = async () => {
    if (!(await logout())) {
      toast.error('Could not sign out. You are still signed in: check your connection and retry.')
    }
  }

  if (!currentUser) return null

  const sections = buildSidebarSections(
    {
      domains,
      canAccessAdmin: currentUser.isAdmin,
      canViewInstanceAdmin: currentUser.hasPermission('super_admin'),
      features,
      aiChat,
    },
    (section) => featureNavRows(section, enabledFeatures(config))
  )

  function renderBody({ rail = false, onNavigate }: { rail?: boolean; onNavigate?: () => void } = {}) {
    const isCollapsed = rail && collapsed
    return (
      <>
        <BrandMark name={brand.name} logo={brand.logo} edition={edition} collapsed={isCollapsed} />
        <ScrollArea className="min-h-0 flex-1">
          <SidebarNav
            sections={sections}
            pathname={pathname}
            collapsed={isCollapsed}
            onNavigate={onNavigate}
          />
        </ScrollArea>
        <SidebarFooter
          helpUrl={brand.help_url}
          docsUrl={brand.docs_url}
          onLogout={handleLogout}
          collapsed={isCollapsed}
          onToggleCollapsed={rail ? toggleCollapsed : undefined}
          onNavigate={onNavigate}
        />
      </>
    )
  }

  return (
    <>
      <aside
        className={cn(
          'hidden md:sticky md:top-0 md:flex md:h-screen md:shrink-0 md:flex-col md:border-r md:border-border md:bg-sidebar md:transition-[width]',
          collapsed ? 'md:w-14' : 'md:w-60'
        )}
      >
        {renderBody({ rail: true })}
      </aside>

      <div className="fixed inset-x-0 top-0 z-50 flex h-14 items-center justify-between border-b border-border bg-sidebar px-3 md:hidden">
        <BrandMark name={brand.name} logo={brand.logo} edition={edition} />
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <Tooltip>
            <TooltipTrigger
              render={
                <SheetTrigger
                  aria-label="Open navigation"
                  render={<Button variant="ghost" size="icon" />}
                />
              }
            >
              <Menu className="h-5 w-5" />
            </TooltipTrigger>
            <TooltipContent side="bottom">Open navigation</TooltipContent>
          </Tooltip>
          <SheetContent side="left" className="flex w-64 flex-col p-0">
            <SheetTitle className="sr-only">Navigation</SheetTitle>
            {renderBody({ onNavigate: () => setMobileOpen(false) })}
          </SheetContent>
        </Sheet>
      </div>
    </>
  )
}
