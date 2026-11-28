import { redashApi } from '@/services/api-client'

export async function setFavorite(
  type: 'queries' | 'dashboards',
  id: number,
  favorite: boolean
): Promise<void> {
  if (favorite) {
    await redashApi.post(`${type}/${id}/favorite`)
  } else {
    await redashApi.delete(`${type}/${id}/favorite`)
  }
}
