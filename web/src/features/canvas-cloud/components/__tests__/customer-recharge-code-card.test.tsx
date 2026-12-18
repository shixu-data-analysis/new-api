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
  getCanvasRechargeTiers,
} from '../../api'
import type { CanvasRechargeTiers } from '../../types'
import { CustomerRechargeCodeCard } from '../CustomerRechargeCodeCard'

vi.mock('../../api', () => ({
  getCanvasRechargePurchaseLink: vi.fn(),
  getCanvasRechargeTiers: vi.fn(),
  rechargeTiersQueryKeys: {
    customer: ['canvas-cloud', 'recharge-tiers'],
  },
}))

const queryKeys = {
  link: ['canvas-cloud', 'recharge-purchase-link'],
  tiers: ['canvas-cloud', 'recharge-tiers'],
}

const renderCard = (retry: number | false = false) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry } },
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
  const stateOf = (read: keyof typeof queryKeys) =>
    queryClient.getQueryState(queryKeys[read])?.status
  const queryMeta = (read: keyof typeof queryKeys) =>
    queryClient.getQueryCache().find({ queryKey: queryKeys[read] })?.meta
  return { stateOf, queryMeta }
}

const shop = 'https://shop.example.com/canvas-codes'
const entryName = 'No recharge code? Purchase one'
const noTiers: CanvasRechargeTiers = {
  tiers: [],
  serviceFeePercent: '0',
  contact: null,
}

describe('Canvas customer recharge card', () => {
  beforeAll(() => {
    i18next.addResourceBundle('en', 'translation', {
      'Points are issued only after a valid code is redeemed.':
        'Points are issued only after a valid code is redeemed.',
      'No recharge code? Purchase one': 'No recharge code? Purchase one',
      'Recharge code': 'Recharge code',
      Recharge: 'Recharge',
      Redeem: 'Redeem',
      'Get it here': 'Get it here',
    })
  })

  it('shows the single purchase link until tiers are configured', async () => {
    vi.mocked(getCanvasRechargePurchaseLink).mockResolvedValue(shop)
    vi.mocked(getCanvasRechargeTiers).mockResolvedValue(noTiers)
    renderCard()

    expect(
      await screen.findByRole('link', { name: entryName })
    ).toHaveAttribute('href', shop)
  })

  it('hides the purchase action when there are no tiers and the runtime URL is empty', async () => {
    vi.mocked(getCanvasRechargePurchaseLink).mockResolvedValue(null)
    vi.mocked(getCanvasRechargeTiers).mockResolvedValue(noTiers)
    const { stateOf } = renderCard()

    await waitFor(() => expect(stateOf('link')).toBe('success'))
    await waitFor(() => expect(stateOf('tiers')).toBe('success'))
    expect(
      screen.queryByRole('link', { name: entryName })
    ).not.toBeInTheDocument()
  })

  it('hides the single link while the tiers load, so it never flashes before them', async () => {
    let answer: (tiers: CanvasRechargeTiers) => void = () => undefined
    vi.mocked(getCanvasRechargePurchaseLink).mockResolvedValue(shop)
    vi.mocked(getCanvasRechargeTiers).mockReturnValue(
      new Promise((resolve) => {
        answer = resolve
      })
    )

    const { stateOf } = renderCard()
    await waitFor(() => expect(stateOf('link')).toBe('success'))
    expect(
      screen.queryByRole('link', { name: entryName })
    ).not.toBeInTheDocument()

    answer({
      ...noTiers,
      tiers: [
        {
          amountYuan: 10,
          kind: 'PURCHASE',
          purchaseUrl: 'https://shop.example.com/10',
          points: '1000',
        },
      ],
    })
    expect(
      await screen.findByRole('link', { name: 'Get it here' })
    ).toHaveAttribute('href', 'https://shop.example.com/10')
    expect(
      screen.queryByRole('link', { name: entryName })
    ).not.toBeInTheDocument()
  })

  it('falls back to the single link when the tiers fail to load, so customers can still buy', async () => {
    vi.mocked(getCanvasRechargePurchaseLink).mockResolvedValue(shop)
    vi.mocked(getCanvasRechargeTiers).mockRejectedValue(
      new Error('Cloud unavailable')
    )
    // Production retries failed reads; the tiers read must fall back at its first failure all the same.
    const { stateOf } = renderCard(3)

    await waitFor(() => expect(stateOf('tiers')).toBe('error'))
    expect(getCanvasRechargeTiers).toHaveBeenCalledOnce()
    expect(
      await screen.findByRole('link', { name: entryName })
    ).toHaveAttribute('href', shop)
  })

  it('keeps both purchase reads from leaving the page on a server error', async () => {
    vi.mocked(getCanvasRechargePurchaseLink).mockResolvedValue(shop)
    vi.mocked(getCanvasRechargeTiers).mockResolvedValue(noTiers)
    const { queryMeta } = renderCard()

    await waitFor(() =>
      expect(queryMeta('tiers')).toEqual({ handlesOwnErrors: true })
    )
    expect(queryMeta('link')).toEqual({ handlesOwnErrors: true })
  })
})
