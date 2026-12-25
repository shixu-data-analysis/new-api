import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { CanvasCloud } from '../index'

const route = vi.hoisted(() => ({ section: '' }))
vi.mock('@tanstack/react-router', async (original) => ({
  ...(await original<typeof import('@tanstack/react-router')>()),
  getRouteApi: () => ({
    useParams: () => ({ section: route.section }),
    useSearch: () => ({}),
    useNavigate: () => vi.fn(),
  }),
  useLocation: (options?: {
    select?: (location: { state: object }) => unknown
  }) => (options?.select ? options.select({ state: {} }) : { state: {} }),
}))
vi.mock('../api', async (original) => ({
  ...(await original<typeof import('../api')>()),
  getCanvasSession: async () => ({ principalType: 'SUPER_ADMIN' }),
}))
vi.mock('../components/AdminTaskLogs', () => ({
  AdminTaskLogs: () => 'section content',
}))
vi.mock('../components/AdminAuditLog', () => ({
  AdminAuditLog: () => 'section content',
}))

it.each([
  ['task-logs', false],
  ['audit', true],
])('%s: limited to the reading width is %s', async (section, limited) => {
  route.section = section
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CanvasCloud />
    </QueryClientProvider>
  )
  await screen.findByText('section content')
  const main = screen.getByRole('main')
  if (limited) expect(main).toHaveClass('@7xl/content:max-w-7xl')
  else expect(main).not.toHaveClass('@7xl/content:max-w-7xl')
})
