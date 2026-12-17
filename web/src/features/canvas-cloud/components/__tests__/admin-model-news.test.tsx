/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import en from '@/i18n/locales/en.json'

import { AdminModelNews } from '../AdminModelNews'

const apiMocks = vi.hoisted(() => ({
  modelNewsQueryKeys: { all: ['canvas-cloud', 'admin', 'model-news'] },
  getCanvasAdminModelNews: vi.fn(),
  setCanvasModelNewsSettings: vi.fn(),
  setCanvasModelNewsSuppressed: vi.fn(),
}))
vi.mock('../../api', () => apiMocks)

const newModel = {
  id: 'e-3',
  kind: 'NEW_MODEL' as const,
  modelKey: 'seedance-2-deal',
  displayName: 'Seedance 2.0 Deal',
  combinationKey: null,
  parameters: null,
  priceGroupName: 'Default group',
  previousPrice: null,
  currentPrice: null,
  occurredAt: '2026-12-16T02:00:00.000Z',
  suppressed: false,
}
const priceChange = {
  ...newModel,
  id: 'e-2',
  kind: 'PRICE_CHANGE' as const,
  combinationKey: 'quality=720p',
  parameters: { quality: '720p' },
  previousPrice: {
    billingUnit: 'REQUEST' as const,
    points: '35',
    tokenRates: null,
  },
  currentPrice: {
    billingUnit: 'REQUEST' as const,
    points: '30',
    tokenRates: null,
  },
  occurredAt: '2026-12-15T02:00:00.000Z',
}
const tokenChange = {
  ...priceChange,
  id: 'e-1',
  modelKey: 'deepseek',
  displayName: 'DeepSeek',
  combinationKey: 'default',
  parameters: {},
  previousPrice: {
    billingUnit: 'MILLION_TOKENS' as const,
    points: null,
    tokenRates: { input: '2', output: '6' },
  },
  currentPrice: {
    billingUnit: 'MILLION_TOKENS' as const,
    points: null,
    tokenRates: { input: '2.0', output: '8' },
  },
}

const newSpec = {
  ...newModel,
  id: 'e-0',
  kind: 'NEW_SPEC' as const,
  modelKey: 'kling-3',
  displayName: 'Kling 3',
  combinationKey: 'quality=4k',
  parameters: { quality: '4k' },
  currentPrice: {
    billingUnit: 'REQUEST' as const,
    points: '60',
    tokenRates: null,
  },
  occurredAt: '2026-12-14T02:00:00.000Z',
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <AdminModelNews />
    </QueryClientProvider>
  )
}

describe('Canvas model news admin', () => {
  beforeAll(() => {
    i18next.addResourceBundle('en', 'translation', en.translation, true, true)
  })

  beforeEach(async () => {
    vi.clearAllMocks()
    await i18next.changeLanguage('en')
    apiMocks.getCanvasAdminModelNews.mockResolvedValue({
      announceNewModels: true,
      visibleDays: 14,
      page: 1,
      pageSize: 20,
      total: 4,
      items: [newModel, priceChange, tokenChange, newSpec],
    })
    apiMocks.setCanvasModelNewsSuppressed.mockResolvedValue({
      modelKey: 'seedance-2-deal',
      suppressed: true,
    })
  })

  it('lists a page of the news with the specification, price group and price', async () => {
    renderPage()
    await screen.findByText('DeepSeek')
    expect(apiMocks.getCanvasAdminModelNews).toHaveBeenCalledWith(
      { page: 1, pageSize: 20 },
      expect.anything()
    )
    const rows = screen
      .getAllByRole('row')
      .filter((row) => within(row).queryAllByRole('cell').length > 0)
    expect(rows).toHaveLength(4)
    const [first, second, third, fourth] = rows as [
      HTMLElement,
      HTMLElement,
      HTMLElement,
      HTMLElement,
    ]
    expect(within(first).getByText('New model')).toBeTruthy()
    expect(within(second).getByText('Price change')).toBeTruthy()
    expect(within(second).getByText('Quality: 720p')).toBeTruthy()
    expect(within(second).getByText('Default group')).toBeTruthy()
    expect(second.textContent).toContain('35 → 30 points per request')
    expect(second.querySelector('s')).toBeNull()
    // A Token price lists only the rates that changed; "2" and "2.0" are one rate.
    expect(third.textContent).toContain('Output: 6 → 8')
    expect(third.textContent).not.toContain('Input:')
    expect(within(third).getByText('Default scope')).toBeTruthy()
    // A new specification shows its price when it was detected.
    expect(within(fourth).getByText('New specification')).toBeTruthy()
    expect(within(fourth).getByText('60 points per request')).toBeTruthy()
  })

  it('turns a model’s client prompt off for every row of the model', async () => {
    renderPage()
    const switches = await screen.findAllByRole('switch', {
      name: 'Client prompt for Seedance 2.0 Deal (seedance-2-deal)',
    })
    expect(switches).toHaveLength(2)
    expect(
      switches.every((item) => item.getAttribute('aria-checked') === 'true')
    ).toBe(true)
    fireEvent.click(switches[0] as HTMLElement)
    await waitFor(() =>
      expect(apiMocks.setCanvasModelNewsSuppressed).toHaveBeenCalledWith(
        'seedance-2-deal',
        true
      )
    )
    await waitFor(() =>
      expect(
        screen
          .getAllByRole('switch', {
            name: 'Client prompt for Seedance 2.0 Deal (seedance-2-deal)',
          })
          .every((item) => item.getAttribute('aria-checked') === 'false')
      ).toBe(true)
    )
    expect(
      screen
        .getByRole('switch', { name: 'Client prompt for DeepSeek (deepseek)' })
        .getAttribute('aria-checked')
    ).toBe('true')
  })

  it('turns the new model prompt off, described, without touching the model switches', async () => {
    apiMocks.setCanvasModelNewsSettings.mockResolvedValue({
      announceNewModels: false,
    })
    renderPage()
    await screen.findByText('DeepSeek')
    const master = screen.getByRole('switch', { name: 'New model prompt' })
    expect(master.getAttribute('aria-checked')).toBe('true')
    expect(master.getAttribute('aria-describedby')).toBe(
      screen.getByText(/Price changes are recorded either way\./).id
    )
    fireEvent.click(master)
    await waitFor(() =>
      expect(apiMocks.setCanvasModelNewsSettings).toHaveBeenCalledWith({
        announceNewModels: false,
      })
    )
    await waitFor(() =>
      expect(
        screen
          .getByRole('switch', { name: 'New model prompt' })
          .getAttribute('aria-checked')
      ).toBe('false')
    )
    expect(apiMocks.setCanvasModelNewsSuppressed).not.toHaveBeenCalled()
    expect(
      screen
        .getByRole('switch', { name: 'Client prompt for DeepSeek (deepseek)' })
        .getAttribute('aria-checked')
    ).toBe('true')
  })

  it('keeps the new model prompt as it was when saving fails', async () => {
    apiMocks.setCanvasModelNewsSettings.mockRejectedValue(new Error('offline'))
    renderPage()
    await screen.findByText('DeepSeek')
    fireEvent.click(screen.getByRole('switch', { name: 'New model prompt' }))
    await waitFor(() =>
      expect(apiMocks.setCanvasModelNewsSettings).toHaveBeenCalledTimes(1)
    )
    await waitFor(() =>
      expect(
        screen
          .getByRole('switch', { name: 'New model prompt' })
          .hasAttribute('data-disabled')
      ).toBe(false)
    )
    expect(
      screen
        .getByRole('switch', { name: 'New model prompt' })
        .getAttribute('aria-checked')
    ).toBe('true')
  })

  it('does not show the new model prompt as off while its value is unknown', async () => {
    apiMocks.getCanvasAdminModelNews.mockRejectedValueOnce(new Error('offline'))
    renderPage()
    await screen.findByRole('button', { name: 'Retry' })
    expect(
      screen.queryByRole('switch', { name: 'New model prompt' })
    ).toBeNull()
    expect(screen.getByText('New model prompt')).toBeTruthy()
  })

  it('says when there is no news and offers a retry when loading fails', async () => {
    apiMocks.getCanvasAdminModelNews.mockResolvedValueOnce({
      announceNewModels: true,
      visibleDays: 14,
      page: 1,
      pageSize: 20,
      total: 0,
      items: [],
    })
    renderPage()
    expect(
      await screen.findByText('No model news in the last 14 days.')
    ).toBeTruthy()

    apiMocks.getCanvasAdminModelNews.mockRejectedValueOnce(new Error('offline'))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Retry' }))
    await waitFor(() =>
      expect(apiMocks.getCanvasAdminModelNews).toHaveBeenCalledTimes(3)
    )
  })
})
