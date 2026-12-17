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
import { render, screen, waitFor } from '@testing-library/react'
import i18next from 'i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import {
  getCanvasRechargePurchaseLink,
  getCanvasRechargePurchaseNotice,
} from '../../api'
import { CustomerRechargeCodeCard } from '../CustomerRechargeCodeCard'

vi.mock('../../api', () => ({
  getCanvasRechargePurchaseLink: vi.fn(),
  getCanvasRechargePurchaseNotice: vi.fn(),
  rechargePurchaseNoticeQueryKeys: {
    customer: ['canvas-cloud', 'recharge-purchase-notice'],
  },
}))

const renderCard = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const stateOf = (read: 'link' | 'notice') =>
    queryClient.getQueryState(
      read === 'link'
        ? ['canvas-cloud', 'recharge-purchase-link']
        : ['canvas-cloud', 'recharge-purchase-notice']
    )?.status
  render(
    <QueryClientProvider client={queryClient}>
      <CustomerRechargeCodeCard
        code=''
        onCodeChange={vi.fn()}
        onRedeem={vi.fn()}
        redeeming={false}
        onViewLots={vi.fn()}
      />
    </QueryClientProvider>
  )
  const queryMeta = (read: 'link' | 'notice') =>
    queryClient.getQueryCache().find({
      queryKey:
        read === 'link'
          ? ['canvas-cloud', 'recharge-purchase-link']
          : ['canvas-cloud', 'recharge-purchase-notice'],
    })?.meta
  return { stateOf, queryMeta }
}

const shop = 'https://shop.example.com/canvas-codes'
const entryName = 'No recharge code? Purchase one'

describe('Canvas customer recharge card', () => {
  beforeAll(() => {
    i18next.addResourceBundle('en', 'translation', {
      'Redeem recharge code': 'Redeem recharge code',
      'Points are issued only after a valid code is redeemed.':
        'Points are issued only after a valid code is redeemed.',
      'No recharge code? Purchase one': 'No recharge code? Purchase one',
      'Recharge code': 'Recharge code',
      Redeem: 'Redeem',
    })
  })

  it('shows the safe runtime-configured purchase link', async () => {
    vi.mocked(getCanvasRechargePurchaseLink).mockResolvedValue(
      'https://shop.example.com/canvas-codes'
    )
    vi.mocked(getCanvasRechargePurchaseNotice).mockResolvedValue(null)
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })

    render(
      <QueryClientProvider client={queryClient}>
        <CustomerRechargeCodeCard
          code=''
          onCodeChange={vi.fn()}
          onRedeem={vi.fn()}
          redeeming={false}
          onViewLots={vi.fn()}
        />
      </QueryClientProvider>
    )

    expect(
      await screen.findByRole('link', {
        name: 'No recharge code? Purchase one',
      })
    ).toHaveAttribute('href', 'https://shop.example.com/canvas-codes')
  })

  it('hides the purchase action when the runtime URL is empty', async () => {
    vi.mocked(getCanvasRechargePurchaseLink).mockResolvedValue(null)
    vi.mocked(getCanvasRechargePurchaseNotice).mockResolvedValue(null)
    const { stateOf } = renderCard()

    await waitFor(() => expect(stateOf('link')).toBe('success'))
    await waitFor(() => expect(stateOf('notice')).toBe('success'))
    expect(
      screen.queryByRole('link', { name: entryName })
    ).not.toBeInTheDocument()
  })

  it('hides the entry while the notice still loads, and shows the shop link once none applies', async () => {
    let answer: (notice: null) => void = () => undefined
    vi.mocked(getCanvasRechargePurchaseLink).mockResolvedValue(shop)
    vi.mocked(getCanvasRechargePurchaseNotice).mockReturnValue(
      new Promise((resolve) => {
        answer = resolve
      })
    )

    const { stateOf } = renderCard()
    await waitFor(() => expect(stateOf('link')).toBe('success'))
    expect(
      screen.queryByRole('link', { name: entryName })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: entryName })
    ).not.toBeInTheDocument()

    answer(null)
    expect(
      await screen.findByRole('link', { name: entryName })
    ).toHaveAttribute('href', shop)
  })

  it('keeps both purchase reads from leaving the page on a server error', async () => {
    vi.mocked(getCanvasRechargePurchaseLink).mockResolvedValue(shop)
    vi.mocked(getCanvasRechargePurchaseNotice).mockResolvedValue(null)
    const { queryMeta } = renderCard()

    await waitFor(() =>
      expect(queryMeta('notice')).toEqual({ handlesOwnErrors: true })
    )
    expect(queryMeta('link')).toEqual({ handlesOwnErrors: true })
  })

  it('hides the entry when the notice fails to load', async () => {
    vi.mocked(getCanvasRechargePurchaseLink).mockResolvedValue(shop)
    vi.mocked(getCanvasRechargePurchaseNotice).mockRejectedValue(
      new Error('Cloud unavailable')
    )
    const { stateOf } = renderCard()

    await waitFor(() => expect(stateOf('notice')).toBe('error'))
    await waitFor(() => expect(stateOf('link')).toBe('success'))
    expect(
      screen.queryByRole('link', { name: entryName })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: entryName })
    ).not.toBeInTheDocument()
  })

  it('asks first when a notice applies', async () => {
    vi.mocked(getCanvasRechargePurchaseLink).mockResolvedValue(shop)
    vi.mocked(getCanvasRechargePurchaseNotice).mockResolvedValue({
      title: 'Before you buy',
      body: 'The shop adds a 3% fee.',
      contact: null,
    })
    renderCard()

    expect(
      await screen.findByRole('button', { name: entryName })
    ).not.toHaveAttribute('href')
    expect(
      screen.queryByRole('link', { name: entryName })
    ).not.toBeInTheDocument()
  })
})
