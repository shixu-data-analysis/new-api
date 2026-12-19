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
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import i18next from 'i18next'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import type { CanvasRechargeTiers } from '../../types'
import { RechargeCodeCard } from '../RechargeCodeCard'

// The contact is written in the admin and shown as written, whatever the page language.
const offer: CanvasRechargeTiers = {
  tiers: [
    {
      amountYuan: 10,
      kind: 'PURCHASE',
      purchaseUrl: 'https://shop.example.com/10',
      points: '1000',
    },
    {
      amountYuan: 200,
      kind: 'CONTACT',
      purchaseUrl: null,
      points: '20000',
    },
  ],
  serviceFeePercent: '3',
  contact: { label: 'QQ', value: '3653625238', kind: 'text' },
}

const originalClipboard = Object.getOwnPropertyDescriptor(
  navigator,
  'clipboard'
)

function renderWithTiers(tiers: CanvasRechargeTiers) {
  return render(
    <RechargeCodeCard
      code=''
      onCodeChange={vi.fn()}
      onRedeem={vi.fn()}
      tiers={tiers}
      purchaseUrl={null}
      redeeming={false}
      onViewLots={vi.fn()}
    />
  )
}

describe('Canvas recharge purchase entry', () => {
  beforeAll(() => {
    i18next.addResourceBundle('en', 'translation', {
      'Points are issued only after a valid code is redeemed.':
        'Points are issued only after a valid code is redeemed.',
      'No recharge code? Purchase one': 'No recharge code? Purchase one',
      'Recharge code': 'Recharge code',
      Recharge: 'Recharge',
      'Have a recharge code': 'Have a recharge code',
      Redeem: 'Redeem',
      'Buy online': 'Buy online',
      'Contact support': 'Contact support',
      'Service fee {{percent}}%': 'Service fee {{percent}}%',
      'No service fee': 'No service fee',
      '{{points}} points': '{{points}} points',
      'Get it here': 'Get it here',
      'Contact us': 'Contact us',
      'Contact support to buy ¥{{amount}}':
        'Contact support to buy ¥{{amount}}',
      'Message support to order and say which amount you want.':
        'Message support to order and say which amount you want.',
      Copy: 'Copy',
      Close: 'Close',
      'Open {{label}}': 'Open {{label}}',
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    if (originalClipboard) {
      Object.defineProperty(navigator, 'clipboard', originalClipboard)
    } else {
      Reflect.deleteProperty(navigator, 'clipboard')
    }
  })

  it('opens an external configured store safely while preserving redemption', () => {
    const onCodeChange = vi.fn()
    const onRedeem = vi.fn()
    render(
      <RechargeCodeCard
        code='CANVAS-CODE-001'
        onCodeChange={onCodeChange}
        onRedeem={onRedeem}
        purchaseUrl='https://shop.example.com/canvas-codes'
        tiers={null}
        redeeming={false}
        onViewLots={vi.fn()}
      />
    )

    const purchase = screen.getByRole('link', {
      name: 'No recharge code? Purchase one',
    })
    expect(purchase).toHaveAttribute(
      'href',
      'https://shop.example.com/canvas-codes'
    )
    expect(purchase).toHaveAttribute('target', '_blank')
    expect(purchase).toHaveAttribute('rel', 'noopener noreferrer')
    expect(screen.getByLabelText('Recharge code')).toHaveValue(
      'CANVAS-CODE-001'
    )

    fireEvent.click(screen.getByRole('button', { name: 'Redeem' }))
    expect(onRedeem).toHaveBeenCalledOnce()
  })

  it('uses the current tab for an internal store and hides an absent link', () => {
    const rendered = render(
      <RechargeCodeCard
        code=''
        onCodeChange={vi.fn()}
        onRedeem={vi.fn()}
        purchaseUrl='/store/canvas'
        tiers={null}
        redeeming={false}
        onViewLots={vi.fn()}
      />
    )

    const purchase = screen.getByRole('link', {
      name: 'No recharge code? Purchase one',
    })
    expect(purchase).toHaveAttribute('href', '/store/canvas')
    expect(purchase).not.toHaveAttribute('target')

    rendered.rerender(
      <RechargeCodeCard
        code=''
        onCodeChange={vi.fn()}
        onRedeem={vi.fn()}
        purchaseUrl={null}
        tiers={null}
        redeeming={false}
        onViewLots={vi.fn()}
      />
    )
    expect(
      screen.queryByRole('link', { name: 'No recharge code? Purchase one' })
    ).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Redeem' })).toBeDisabled()
  })

  it('with tiers shows each amount with its fee and points, and a 在线购买 tier opens its own page in a new tab', () => {
    renderWithTiers(offer)

    const cards = screen.getAllByRole('listitem')
    expect(cards.map((card) => card.textContent)).toEqual([
      'Buy onlineService fee 3%¥101,000 pointsGet it here',
      'Contact supportNo service fee¥20020,000 pointsContact us',
    ])
    const buy = screen.getByRole('link', { name: 'Get it here' })
    expect(buy).toHaveAttribute('href', 'https://shop.example.com/10')
    expect(buy).toHaveAttribute('target', '_blank')
    expect(buy).toHaveAttribute('rel', 'noopener noreferrer')
    // The tiers replace the single link, so the customer has one way to buy each amount.
    expect(
      screen.queryByRole('link', { name: 'No recharge code? Purchase one' })
    ).not.toBeInTheDocument()
    expect(screen.getByLabelText('Have a recharge code')).toBeInTheDocument()
  })

  it('with no fee and no issuance rate shows neither the fee nor the points', () => {
    renderWithTiers({
      ...offer,
      serviceFeePercent: '0',
      tiers: offer.tiers.map((tier) => ({ ...tier, points: null })),
    })

    expect(
      screen.getAllByRole('listitem').map((card) => card.textContent)
    ).toEqual(['Buy online¥10Get it here', 'Contact support¥200Contact us'])
  })

  it('联系我们 shows the contact for that amount with Copy focused, and Close closes it', async () => {
    renderWithTiers(offer)
    fireEvent.click(screen.getByRole('button', { name: 'Contact us' }))

    const dialog = await screen.findByRole('dialog', {
      name: 'Contact support to buy ¥200',
    })
    // A screen reader hears the number with the description, not only the button names.
    const description = (dialog.getAttribute('aria-describedby') ?? '')
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent)
    expect(description).toEqual([
      'Message support to order and say which amount you want.',
      'QQ3653625238',
    ])
    expect(screen.getByRole('button', { name: 'Copy' })).toHaveFocus()

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    )
  })

  it('copies the contact number and keeps the dialog open', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    renderWithTiers(offer)
    fireEvent.click(screen.getByRole('button', { name: 'Contact us' }))

    fireEvent.click(await screen.findByRole('button', { name: 'Copy' }))

    await waitFor(() => expect(writeText).toHaveBeenCalledWith('3653625238'))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('offers a link contact as a new-tab Open action without a contact row', async () => {
    renderWithTiers({
      ...offer,
      contact: {
        label: 'Support chat',
        value: 'https://chat.example.com/pixmiao',
        kind: 'link',
      },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Contact us' }))

    const message = await screen.findByRole('link', {
      name: 'Open Support chat',
    })
    expect(message).toHaveAttribute('href', 'https://chat.example.com/pixmiao')
    expect(message).toHaveAttribute('target', '_blank')
    expect(message).toHaveAttribute('rel', 'noopener noreferrer')
    expect(message).toHaveFocus()
    expect(screen.queryByText('Support chat')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Copy' })
    ).not.toBeInTheDocument()
  })
})
