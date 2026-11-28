import { User } from 'lucide-react'

import { cn } from '@/lib/utils'

const GRAVATAR_HOST = 'gravatar.com'

export function isGravatarUrl(url: string | null | undefined): boolean {
  if (!url) return false
  let host: string
  try {
    host = new URL(url, 'https://avatar.invalid').hostname.toLowerCase().replace(/\.+$/, '')
  } catch {
    return false
  }
  return host === GRAVATAR_HOST || host.endsWith(`.${GRAVATAR_HOST}`)
}

export function initialsOf(name: string | null | undefined, email?: string | null): string | null {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean)

  if (words.length === 1) return firstGlyph(words[0])
  if (words.length > 1) return firstGlyph(words[0]) + firstGlyph(words[words.length - 1])

  const local = (email ?? '').trim().split('@')[0]
  return local ? firstGlyph(local) : null
}

function firstGlyph(word: string): string {
  return (Array.from(word)[0] ?? '').toUpperCase()
}

const AVATAR_TINTS = [
  'bg-chart-1/20',
  'bg-chart-2/20',
  'bg-chart-3/20',
  'bg-chart-4/20',
  'bg-chart-5/20',
  'bg-chart-6/20',
  'bg-chart-7/20',
  'bg-chart-8/20',
] as const

export function avatarTintOf(key: string): string {
  let hash = 2166136261
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return AVATAR_TINTS[(hash >>> 0) % AVATAR_TINTS.length]
}

const SIZE_CLASSES = {
  sm: 'size-7 text-[10px] ring-1 ring-border',
  lg: 'size-16 text-lg ring-2 ring-border ring-offset-2',
} as const

export type UserAvatarSize = keyof typeof SIZE_CLASSES

export const USER_AVATAR_TESTID = 'user-avatar'

export function UserAvatar({
  id,
  name,
  email,
  imageUrl,
  size = 'sm',
  alt,
  className,
}: {
  id?: number | string | null
  name?: string | null
  email?: string | null
  imageUrl?: string | null
  size?: UserAvatarSize
  alt?: string
  className?: string
}) {
  const base = cn('shrink-0 rounded-full', SIZE_CLASSES[size], className)

  if (imageUrl && !isGravatarUrl(imageUrl)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        data-testid={USER_AVATAR_TESTID}
        src={imageUrl}
        alt={alt ?? ''}
        className={cn(base, 'object-cover')}
      />
    )
  }

  const initials = initialsOf(name, email)
  const tint = avatarTintOf(id != null ? String(id) : (name ?? ''))
  const labelled = alt ? { role: 'img', 'aria-label': alt } : { 'aria-hidden': true }

  return (
    <span
      data-testid={USER_AVATAR_TESTID}
      {...labelled}
      className={cn(
        base,
        tint,
        'inline-flex select-none items-center justify-center font-semibold leading-none text-foreground'
      )}
    >
      {initials ?? <User className={size === 'lg' ? 'size-7' : 'size-3.5'} />}
    </span>
  )
}
