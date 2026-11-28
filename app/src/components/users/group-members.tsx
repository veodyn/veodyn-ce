'use client'

import { useState, useEffect } from 'react'
import { UserPlus } from 'lucide-react'
import { redashApi } from '@/services/api-client'
import { Button } from '@/components/ui/button'
import { Command, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Popover, PopoverContent } from '@/components/ui/popover'
import { UserAvatar } from '@/components/shared/user-avatar'

interface RedashGroupMember {
  id: number
  name: string
  email: string
  profile_image_url: string | null
}

interface RedashUserSearchResult {
  count: number
  results: Array<{ id: number; name: string; email: string }>
}

interface GroupMembersProps {
  members: RedashGroupMember[]
  isAdmin: boolean
  isBuiltin: boolean
  currentUserId: number | undefined
  onAddMember: (userId: number) => void | Promise<void>
  onRemoveMember: (userId: number) => void
}

export function GroupMembers({
  members,
  isAdmin,
  isBuiltin,
  currentUserId,
  onAddMember,
  onRemoveMember,
}: GroupMembersProps) {
  const [memberSearch, setMemberSearch] = useState('')
  const [searchResults, setSearchResults] = useState<
    Array<{ id: number; name: string; email: string }>
  >([])
  const [resultsQuery, setResultsQuery] = useState('')
  const [anchor, setAnchor] = useState<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!memberSearch.trim()) return
    const query = memberSearch.trim()
    const timer = setTimeout(async () => {
      try {
        const data = await redashApi.get<RedashUserSearchResult>('users', {
          params: { q: memberSearch, page_size: 10 },
        })
        const memberIds = new Set(members.map((m) => m.id))
        setSearchResults(data.results.filter((u) => !memberIds.has(u.id)))
        setResultsQuery(query)
      } catch {
      }
    }, 300)
    return () => clearTimeout(timer)
  }, [memberSearch, members])

  const visibleResults = resultsQuery === memberSearch.trim() ? searchResults : []

  const handleAdd = async (userId: number) => {
    try {
      await onAddMember(userId)
      setMemberSearch('')
      setSearchResults([])
    } catch {
    }
  }

  return (
    <div className="space-y-3">
      {isAdmin && (
        <Popover open={visibleResults.length > 0}>
          <Command
            shouldFilter={false}
            className="w-full max-w-sm overflow-visible rounded-none! border-none bg-transparent p-0!"
          >
            <div ref={setAnchor}>
              <CommandInput
                value={memberSearch}
                onValueChange={setMemberSearch}
                placeholder="Search users to add..."
              />
            </div>
            <PopoverContent
              anchor={anchor}
              align="start"
              sideOffset={4}
              className="w-72 p-1"
              initialFocus={false}
            >
              <CommandList>
                {visibleResults.map((u) => (
                  <CommandItem key={u.id} value={String(u.id)} onSelect={() => handleAdd(u.id)}>
                    <UserPlus className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>{u.name}</span>
                    <span className="text-muted-foreground">{u.email}</span>
                  </CommandItem>
                ))}
              </CommandList>
            </PopoverContent>
          </Command>
        </Popover>
      )}

      <div className="space-y-1">
        {members.map((member) => {
          const isSelf = member.id === currentUserId
          const canRemove = isAdmin && !(isSelf && isBuiltin)
          return (
            <div
              key={member.id}
              className="flex items-center justify-between rounded-md border px-3 py-2"
            >
              <div className="flex items-center gap-2.5">
                <UserAvatar
                  id={member.id}
                  name={member.name}
                  email={member.email}
                  imageUrl={member.profile_image_url}
                />
                <div className="min-w-0">
                  <span className="text-sm font-medium">{member.name}</span>
                  <p className="text-xs text-muted-foreground">{member.email}</p>
                </div>
              </div>
              {canRemove && (
                <Button variant="ghost" size="sm" onClick={() => onRemoveMember(member.id)}>
                  Remove
                </Button>
              )}
            </div>
          )
        })}
        {members.length === 0 && (
          <p className="text-sm text-muted-foreground py-4 text-center">
            No members in this group.
          </p>
        )}
      </div>
    </div>
  )
}
