import {
  Activity,
  AlertTriangle,
  Bus,
  CalendarClock,
  Car,
  Code2,
  Compass,
  Database,
  Folder,
  Globe,
  Home,
  LayoutDashboard,
  ListChecks,
  Plane,
  Plug,
  Radio,
  Scissors,
  Search,
  Server,
  Settings,
  Ship,
  Sparkles,
  Star,
  TrainFront,
  Users,
  Wind,
  type LucideIcon,
} from 'lucide-react'
import type { ClientConfig } from '@/lib/config-schema'
import { featureNavRows, type NavSectionId } from '@/features'
import { LANDING_PATH } from '@/lib/landing-path'

export interface NavLink {
  label: string
  href: string
  icon: LucideIcon
}

export interface NavSection {
  id: string
  label: string | null
  items: NavLink[]
}

export interface SidebarModelInput {
  domains: ClientConfig['domains']
  canAccessAdmin: boolean
  canViewInstanceAdmin: boolean
  features: ClientConfig['features']
  aiChat?: boolean
}

const DOMAIN_ICONS: Record<string, LucideIcon> = {
  bus: Bus,
  car: Car,
  train: TrainFront,
  ship: Ship,
  plane: Plane,
  globe: Globe,
  wind: Wind,
  activity: Activity,
}

export function resolveDomainIcon(name?: string): LucideIcon {
  if (!name) return Folder
  return DOMAIN_ICONS[name.toLowerCase()] ?? Folder
}

export function buildSidebarSections(
  { domains, canAccessAdmin, canViewInstanceAdmin, features, aiChat = false }: SidebarModelInput,
  featureNav: (section: NavSectionId) => ReturnType<typeof featureNavRows> = featureNavRows
): NavSection[] {
  const libraryItems: NavLink[] = [
    { label: 'Queries', href: '/queries', icon: Code2 },
    { label: 'Dashboards', href: '/dashboards', icon: LayoutDashboard },
    ...featureNav('library'),
    ...(features.query_snippets
      ? [{ label: 'Query Snippets', href: '/query-snippets', icon: Scissors }]
      : []),
  ]
  const primary: NavSection = {
    id: 'primary',
    label: null,
    items: [
      { label: 'Home', href: LANDING_PATH, icon: Home },
      ...(aiChat ? [{ label: 'Chat', href: '/chat', icon: Sparkles }] : []),
      { label: 'Search', href: '/search', icon: Search },
      { label: 'Data Catalog', href: '/data', icon: Database },
      { label: 'Discover', href: '/discover', icon: Compass },
      { label: 'Favorites', href: '/favorites', icon: Star },
      ...domains.map((d) => ({
        label: d.label,
        href: `/data/${d.key}`,
        icon: resolveDomainIcon(d.icon),
      })),
    ],
  }

  const sections: NavSection[] = [
    primary,
    {
      id: 'library',
      label: 'LIBRARY',
      items: libraryItems,
    },
    {
      id: 'monitor',
      label: 'MONITOR',
      items: [
        { label: 'Captures', href: '/captures', icon: Activity },
        { label: 'Schedules', href: '/schedules', icon: CalendarClock },
        ...featureNav('monitor'),
      ],
    },
    {
      id: 'connect',
      label: 'CONNECT',
      items: [
        { label: 'APIs', href: '/connect/apis', icon: Plug },
        { label: 'MCP', href: '/connect/mcp', icon: Server },
        { label: 'Published Feeds', href: '/connect/feeds', icon: Radio },
      ],
    },
  ]

  if (canAccessAdmin) {
    sections.push({
      id: 'admin',
      label: 'ADMIN',
      items: [
        { label: 'Data Sources', href: '/data-sources', icon: Database },
        { label: 'Alert Notifications', href: '/destinations', icon: Server },
        { label: 'Team', href: '/users', icon: Users },
        ...featureNav('admin'),
        { label: 'Plugins', href: '/admin/plugins', icon: Plug },
        { label: 'Settings', href: '/settings', icon: Settings },
        ...(canViewInstanceAdmin
          ? [
              { label: 'System Status', href: '/admin/status', icon: Activity },
              { label: 'Query Jobs', href: '/admin/jobs', icon: ListChecks },
              { label: 'Outdated Queries', href: '/admin/outdated', icon: AlertTriangle },
            ]
          : []),
      ],
    })
  }

  return sections
}
