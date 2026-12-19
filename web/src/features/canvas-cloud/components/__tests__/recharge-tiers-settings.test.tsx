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
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import en from '@/i18n/locales/en.json'
import fr from '@/i18n/locales/fr.json'
import ja from '@/i18n/locales/ja.json'
import ru from '@/i18n/locales/ru.json'
import viLocale from '@/i18n/locales/vi.json'
import zhTW from '@/i18n/locales/zh-TW.json'
import zh from '@/i18n/locales/zh.json'

import type { CanvasRechargeTiersSettings } from '../../types'
import { RechargeTiersSettingsButton } from '../RechargeTiersSettings'

const mocks = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }))

vi.mock('../../api', () => ({
  getCanvasAdminRechargeTiers: mocks.get,
  setCanvasAdminRechargeTiers: mocks.set,
  rechargeTiersQueryKeys: {
    customer: ['canvas-cloud', 'recharge-tiers'],
  },
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const empty: CanvasRechargeTiersSettings = {
  tiers: [],
  serviceFeePercent: '0',
  contact: null,
  version: null,
  effectiveAt: null,
}

const configured: CanvasRechargeTiersSettings = {
  tiers: [
    {
      amountYuan: 10,
      kind: 'PURCHASE',
      purchaseUrl: 'https://shop.example.com/10',
    },
    { amountYuan: 200, kind: 'CONTACT', purchaseUrl: null },
  ],
  serviceFeePercent: '3',
  contact: { label: 'QQ', value: '3653625238', kind: 'text' },
  version: 1,
  effectiveAt: '2026-12-19T00:00:00.000Z',
}

function renderButton() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
  render(
    <QueryClientProvider client={queryClient}>
      <RechargeTiersSettingsButton />
    </QueryClientProvider>
  )
  return { invalidate }
}

async function openDialog() {
  fireEvent.click(screen.getByRole('button', { name: 'Recharge tiers' }))
  return screen.findByRole('dialog', { name: 'Recharge tiers' })
}

const type = (field: HTMLElement, value: string) =>
  fireEvent.change(field, { target: { value } })
const amounts = () => screen.getAllByLabelText('Amount (CNY)')
const links = () => screen.getAllByLabelText('Purchase link')
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save' }))

describe('Canvas recharge tier settings', () => {
  beforeEach(() => {
    mocks.get.mockReset()
    mocks.set.mockReset()
  })

  it('opens on the saved tiers and saves the trimmed settings', async () => {
    mocks.get.mockResolvedValue(configured)
    mocks.set.mockImplementation(async (input) => ({ ...configured, ...input }))
    const { invalidate } = renderButton()

    await openDialog()
    expect(amounts().map((field) => (field as HTMLInputElement).value)).toEqual(
      ['10', '200']
    )
    // A 联系客服 tier has no link field; it uses the contact below.
    expect(links()).toHaveLength(1)
    expect(screen.getByText('Uses the contact below')).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'Add tier' }))
    type(amounts()[2], ' 50 ')
    type(links()[1], ' https://shop.example.com/50 ')
    type(screen.getByLabelText('Online purchase service fee'), ' 2.5 ')
    save()

    await waitFor(() =>
      expect(mocks.set).toHaveBeenCalledWith({
        tiers: [
          configured.tiers[0],
          configured.tiers[1],
          {
            amountYuan: 50,
            kind: 'PURCHASE',
            purchaseUrl: 'https://shop.example.com/50',
          },
        ],
        serviceFeePercent: '2.5',
        contact: { label: 'QQ', value: '3653625238' },
      })
    )
    // The customer center reads the tiers again, so the next visit shows the saved cards.
    await waitFor(() =>
      expect(invalidate).toHaveBeenCalledWith({
        queryKey: ['canvas-cloud', 'recharge-tiers'],
      })
    )
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    )
  })

  it('refuses a missing amount, a repeated amount, a plain http link and a fee above 100', async () => {
    mocks.get.mockResolvedValue(configured)
    renderButton()
    await openDialog()

    fireEvent.click(screen.getByRole('button', { name: 'Add tier' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add tier' }))
    type(amounts()[2], '10')
    type(links()[1], 'http://shop.example.com/10')
    type(links()[2], 'https://shop.example.com/x')
    type(screen.getByLabelText('Online purchase service fee'), '101')
    save()

    expect(
      await screen.findByText('Each amount can be offered once.')
    ).toBeVisible()
    expect(
      screen.getByText('Enter a whole amount from 1 to 100000.')
    ).toBeVisible()
    expect(
      screen.getByText('A link must be a full https:// address.')
    ).toBeVisible()
    expect(
      screen.getByText('Enter a percent from 0 to 100 with up to two decimals.')
    ).toBeVisible()
    expect(amounts()[3]).toHaveAttribute('aria-invalid', 'true')
    expect(links()[1]).toHaveAttribute('aria-invalid', 'true')
    expect(mocks.set).not.toHaveBeenCalled()
  })

  it('refuses a 联系客服 tier without the contact', async () => {
    mocks.get.mockResolvedValue({ ...configured, contact: null })
    renderButton()
    await openDialog()

    save()

    expect(
      await screen.findByText('Contact support tiers need the contact.')
    ).toBeVisible()
    expect(screen.getByLabelText('Contact')).toHaveAttribute(
      'aria-invalid',
      'true'
    )
    expect(mocks.set).not.toHaveBeenCalled()
  })

  it('switching a tier to 联系客服 saves it without a link', async () => {
    mocks.get.mockResolvedValue(configured)
    mocks.set.mockResolvedValue(configured)
    renderButton()
    await openDialog()

    const user = userEvent.setup()
    await user.click(
      screen.getAllByRole('combobox', { name: 'How to get it' })[0]
    )
    await user.click(
      await screen.findByRole('option', { name: 'Contact support' })
    )
    expect(screen.queryByLabelText('Purchase link')).not.toBeInTheDocument()
    save()

    await waitFor(() =>
      expect(mocks.set).toHaveBeenCalledWith(
        expect.objectContaining({
          tiers: [
            { amountYuan: 10, kind: 'CONTACT', purchaseUrl: null },
            configured.tiers[1],
          ],
        })
      )
    )
  })

  it('removes a tier and stops adding at 12', async () => {
    mocks.get.mockResolvedValue(configured)
    renderButton()
    await openDialog()

    fireEvent.click(screen.getByRole('button', { name: 'Remove ¥10 tier' }))
    expect(amounts()).toHaveLength(1)

    const add = screen.getByRole('button', { name: 'Add tier' })
    for (let count = 1; count < 12; count += 1) fireEvent.click(add)
    expect(amounts()).toHaveLength(12)
    expect(add).toBeDisabled()
  })

  // The same rule as Cloud's rechargeContactKind.
  it.each([
    ['https://user:pw@chat.example.com', false],
    ['https://', false],
    ['HTTPS://chat.example.com/pixmiao', true],
    ['weixin: pixmiao', true],
  ])('checks the contact %s as Cloud does', async (value, valid) => {
    mocks.get.mockResolvedValue(empty)
    renderButton()
    await openDialog()

    type(screen.getByLabelText('Contact name'), 'QQ')
    type(screen.getByLabelText('Contact'), value)
    save()

    if (valid) {
      await waitFor(() => expect(mocks.set).toHaveBeenCalled())
      return
    }
    expect(
      await screen.findByText('A link must be a full https:// address.')
    ).toBeVisible()
    expect(mocks.set).not.toHaveBeenCalled()
  })

  it('asks before closing with unsaved changes, and closes at once without them', async () => {
    mocks.get.mockResolvedValue(configured)
    renderButton()
    await openDialog()

    type(screen.getByLabelText('Online purchase service fee'), ' 3 ')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    )

    await openDialog()
    type(screen.getByLabelText('Online purchase service fee'), '5')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByText('Discard the unsaved changes?')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }))
    expect(screen.getByLabelText('Online purchase service fee')).toHaveValue(
      '5'
    )

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    fireEvent.click(
      await screen.findByRole('button', { name: 'Discard changes' })
    )
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    )
    expect(mocks.set).not.toHaveBeenCalled()
  })

  it('saves no tiers and an empty contact as none', async () => {
    mocks.get.mockResolvedValue(empty)
    mocks.set.mockResolvedValue(empty)
    renderButton()
    await openDialog()

    expect(
      screen.getByText(
        'No tiers. Customers see the single purchase link until you add one.'
      )
    ).toBeVisible()
    save()

    await waitFor(() =>
      expect(mocks.set).toHaveBeenCalledWith({
        tiers: [],
        serviceFeePercent: '0',
        contact: null,
      })
    )
  })

  it.each(Object.entries({ en, zh, 'zh-TW': zhTW, fr, ru, ja, vi: viLocale }))(
    'has the recharge tier copy in %s',
    (locale, resource) => {
      const translations = resource.translation as Record<string, string>
      for (const key of [
        'Recharge tiers',
        'Have a recharge code',
        'Choose an amount to get a recharge code. Points are credited after redemption.',
        'Buy online',
        'Contact support',
        'Service fee {{percent}}%',
        'No service fee',
        'Get it here',
        'Contact us',
        'Contact support to buy ¥{{amount}}',
        'Message support to order and say which amount you want.',
        'Amount (CNY)',
        'How to get it',
        'Purchase link',
        'Uses the contact below',
        'Remove ¥{{amount}} tier',
        'Add tier',
        'Up to {{count}} tiers. Points follow the current issuance rate.',
        'No tiers. Customers see the single purchase link until you add one.',
        'Online purchase service fee',
        'Shown on the tier cards. Enter 0 to show no service fee.',
        'A number or text gets a Copy button; an https:// link gets an Open button. Contact support tiers use it.',
        'Enter a whole amount from 1 to {{max}}.',
        'Each amount can be offered once.',
        'Enter a percent from 0 to 100 with up to two decimals.',
        'Contact support tiers need the contact.',
        'Unable to load the recharge tiers. Please try again.',
        'Change recharge tiers',
        'Amounts (CNY)',
        'Online purchase service fee (%)',
        'Contact type',
        'Number or text',
      ]) {
        const value = translations[key]
        expect(value, `${locale}: ${key}`).toBeTypeOf('string')
        for (const token of key.match(/{{\w+}}/g) ?? []) {
          expect(value, `${locale}: ${key}`).toContain(token)
        }
      }
    }
  )
})
