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

import type { CanvasRechargePurchaseNotice } from '../../types'
import { RechargeCodeCard } from '../RechargeCodeCard'

// Written in the admin and shown as written, whatever the page language.
const numberNotice: CanvasRechargePurchaseNotice = {
  title: '直接购买收取 3% 服务费',
  body: '单次充值 ¥300 及以上，私信客服下单免服务费。\n小额充值同样收取服务费。',
  contact: { label: 'QQ', value: '3653625238', kind: 'text' },
}

const originalClipboard = Object.getOwnPropertyDescriptor(
  navigator,
  'clipboard'
)

function renderWithNotice(purchaseNotice: CanvasRechargePurchaseNotice) {
  return render(
    <RechargeCodeCard
      code=''
      onCodeChange={vi.fn()}
      onRedeem={vi.fn()}
      purchaseUrl='https://shop.example.com/canvas-codes'
      purchaseNotice={purchaseNotice}
      redeeming={false}
      onViewLots={vi.fn()}
    />
  )
}

describe('Canvas recharge purchase entry', () => {
  beforeAll(() => {
    i18next.addResourceBundle('en', 'translation', {
      'Redeem recharge code': 'Redeem recharge code',
      'Points are issued only after a valid code is redeemed.':
        'Points are issued only after a valid code is redeemed.',
      'No recharge code? Purchase one': 'No recharge code? Purchase one',
      'Recharge code': 'Recharge code',
      Redeem: 'Redeem',
      'Buy directly': 'Buy directly',
      Copy: 'Copy',
      Cancel: 'Cancel',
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
        purchaseNotice={null}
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
        purchaseNotice={null}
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
        purchaseNotice={null}
        redeeming={false}
        onViewLots={vi.fn()}
      />
    )
    expect(
      screen.queryByRole('link', { name: 'No recharge code? Purchase one' })
    ).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Redeem' })).toBeDisabled()
  })

  it('asks with the purchase notice before the shop opens and keeps the shop closed on Escape', async () => {
    renderWithNotice(numberNotice)

    // The entry carries no address, so no click, middle click or "open in new tab" reaches the shop past the notice.
    const entry = screen.getByRole('button', {
      name: 'No recharge code? Purchase one',
    })
    expect(entry).not.toHaveAttribute('href')
    expect(
      screen.queryByRole('link', { name: 'No recharge code? Purchase one' })
    ).not.toBeInTheDocument()
    fireEvent.click(entry)

    const dialog = await screen.findByRole('dialog', {
      name: numberNotice.title,
    })
    // A screen reader hears the number with the description, not only the button names.
    const description = (dialog.getAttribute('aria-describedby') ?? '')
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent)
    expect(description).toEqual([numberNotice.body, 'QQ3653625238'])
    expect(screen.getByRole('link', { name: 'Buy directly' })).toHaveAttribute(
      'href',
      'https://shop.example.com/canvas-codes'
    )
    expect(screen.getByRole('link', { name: 'Buy directly' })).toHaveAttribute(
      'target',
      '_blank'
    )
    expect(screen.getByRole('button', { name: 'Copy' })).toHaveFocus()
    expect(
      screen.queryByRole('button', { name: 'Cancel' })
    ).not.toBeInTheDocument()

    fireEvent.keyDown(dialog, { key: 'Escape' })
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    )
  })

  it('with a contact closes from the corner button, since there is no Cancel', async () => {
    renderWithNotice(numberNotice)
    fireEvent.click(
      screen.getByRole('button', { name: 'No recharge code? Purchase one' })
    )

    fireEvent.click(await screen.findByRole('button', { name: 'Close' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    )
  })

  it('copies the contact number from the notice', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    renderWithNotice(numberNotice)
    fireEvent.click(
      screen.getByRole('button', { name: 'No recharge code? Purchase one' })
    )

    fireEvent.click(await screen.findByRole('button', { name: 'Copy' }))

    await waitFor(() => expect(writeText).toHaveBeenCalledWith('3653625238'))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('offers a link contact as a new-tab Open action without a contact row', async () => {
    renderWithNotice({
      ...numberNotice,
      contact: {
        label: 'Support chat',
        value: 'https://chat.example.com/pixmiao',
        kind: 'link',
      },
    })
    fireEvent.click(
      screen.getByRole('button', { name: 'No recharge code? Purchase one' })
    )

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

  it('without a contact offers Cancel, focused, and Buy directly as the main action', async () => {
    renderWithNotice({ ...numberNotice, contact: null })
    fireEvent.click(
      screen.getByRole('button', { name: 'No recharge code? Purchase one' })
    )

    const cancel = await screen.findByRole('button', { name: 'Cancel' })
    expect(cancel).toHaveFocus()
    expect(
      screen.queryByRole('button', { name: 'Close' })
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('dialog').getAttribute('aria-describedby')?.split(' ')
    ).toHaveLength(1)
    fireEvent.click(screen.getByRole('link', { name: 'Buy directly' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    )
  })
})
