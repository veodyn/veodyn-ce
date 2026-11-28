import { http, HttpResponse } from 'msw'

export const handlers = [
  http.get('/api/auth/session', () =>
    HttpResponse.json({ user: { id: 1, name: 'Test User', permissions: ['admin'] } })
  ),
  http.get('/api/node/*', () => HttpResponse.json({})),
  http.post('/api/node/*', () => HttpResponse.json({})),
]
