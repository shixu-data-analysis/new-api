/* Copyright (C) 2023-2026 QuantumNous; licensed under GNU AGPL v3 or later. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { Route } from '@/routes/_authenticated/canvas-cloud/model-management/index'

const navigation = vi.hoisted(() => ({ search: {}, navigate: vi.fn() }))
vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (options: unknown) => ({
    options,
    useSearch: () => navigation.search,
    useNavigate: () => navigation.navigate,
  }),
  useNavigate: () => navigation.navigate,
}))
vi.mock('../../use-canvas-session', () => ({
  useCanvasSession: () => ({ data: {} }),
}))
vi.mock('../../catalog-edit-api', () => ({
  getCurrentCatalog: async () => ({ bundle: { models: [], channels: [] } }),
}))
vi.mock('../AdminModelCatalog', () => ({ AdminModelCatalog: vi.fn() }))
vi.mock('../catalog-edit/ChannelEditor', () => ({ ChannelEditor: vi.fn() }))
vi.mock('../catalog-edit/ModelEditor', () => ({ ModelEditor: vi.fn() }))

it.each([
  [{ editModel: 'old-model' }, 'old-model', {}],
  [{ editChannel: 'old-channel' }, 'old-channel', { tab: 'channels' }],
] as const)(
  'returns from an unavailable historical configuration %o',
  async (search, id, destination) => {
    navigation.search = search
    const Page = Route.options.component
    if (!Page) throw new Error('Missing model management page')
    render(
      <QueryClientProvider client={new QueryClient()}>
        <Page />
      </QueryClientProvider>
    )
    expect(await screen.findByText(new RegExp(id))).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button'))
    expect(navigation.navigate).toHaveBeenLastCalledWith({
      search: destination,
      replace: true,
    })
  }
)
