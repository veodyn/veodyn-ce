import { Calendar, Clock } from 'lucide-react'

import { TimeAgo } from '@/components/shared/time-ago'
import { UserAvatar } from '@/components/shared/user-avatar'
import { Card, CardContent } from '@/components/ui/card'
import type { RedashUserDetail } from '@/components/users/user-detail-types'

export function ProfileIdentity({ user }: { user: RedashUserDetail }) {
  return (
    <Card>
      <CardContent>
        <div className="flex items-start gap-4">
          <UserAvatar
            size="lg"
            id={user.id}
            name={user.name}
            email={user.email}
            imageUrl={user.profile_image_url}
          />
          <div className="flex-1 min-w-0">
            <h2 className="font-display text-2xl font-medium tracking-tight">{user.name}</h2>
            <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <Calendar className="h-3 w-3" />
                Joined <TimeAgo date={user.created_at} />
              </span>
              {user.active_at && (
                <span className="flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  Last active <TimeAgo date={user.active_at} />
                </span>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
