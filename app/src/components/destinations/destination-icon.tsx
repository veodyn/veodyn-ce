import { Mail, Send, Slack, Webhook, type LucideIcon } from 'lucide-react'

export const DESTINATION_ICONS: Record<string, LucideIcon> = {
  email: Mail,
  slack: Slack,
  webhook: Webhook,
}

export const FALLBACK_DESTINATION_ICON = Send

export function DestinationIcon({ type, className }: { type?: string | null; className?: string }) {
  const Icon = DESTINATION_ICONS[type ?? ''] ?? FALLBACK_DESTINATION_ICON
  return <Icon className={className} aria-hidden="true" />
}
