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
import { beforeEach, describe, expect, it, vi } from 'vitest'

import en from '@/i18n/locales/en.json'
import fr from '@/i18n/locales/fr.json'
import ja from '@/i18n/locales/ja.json'
import ru from '@/i18n/locales/ru.json'
import viLocale from '@/i18n/locales/vi.json'
import zhTW from '@/i18n/locales/zh-TW.json'
import zh from '@/i18n/locales/zh.json'

import type { CanvasRechargePurchaseNoticeSettings } from '../../types'
import { RechargePurchaseNoticeSettingsButton } from '../RechargePurchaseNoticeSettings'

const mocks = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }))

vi.mock('../../api', () => ({
  getCanvasAdminRechargePurchaseNotice: mocks.get,
  setCanvasAdminRechargePurchaseNotice: mocks.set,
  rechargePurchaseNoticeQueryKeys: {
    customer: ['canvas-cloud', 'recharge-purchase-notice'],
  },
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const empty: CanvasRechargePurchaseNoticeSettings = {
  enabled: false,
  title: '',
  body: '',
  contact: null,
  version: null,
  effectiveAt: null,
}

function renderButton() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
  render(
    <QueryClientProvider client={queryClient}>
      <RechargePurchaseNoticeSettingsButton />
    </QueryClientProvider>
  )
  return { invalidate }
}

async function openDialog() {
  fireEvent.click(screen.getByRole('button', { name: 'Purchase notice' }))
  return screen.findByRole('dialog', { name: 'Purchase notice' })
}

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })

describe('Canvas recharge purchase notice settings', () => {
  beforeEach(() => {
    mocks.get.mockReset()
    mocks.set.mockReset()
  })

  it('opens on the saved settings and saves the trimmed notice', async () => {
    mocks.get.mockResolvedValue({
      ...empty,
      enabled: true,
      title: 'Service fee',
      body: 'Small orders pay it too.',
      contact: { label: 'QQ', value: '3653625238', kind: 'text' },
      version: 1,
    })
    mocks.set.mockImplementation(async (input) => ({ ...empty, ...input }))
    const { invalidate } = renderButton()

    await openDialog()
    expect(screen.getByRole('switch')).toBeChecked()
    expect(screen.getByLabelText('Title')).toHaveValue('Service fee')
    expect(screen.getByLabelText('Contact')).toHaveValue('3653625238')

    type(
      'Body',
      '  Order by message for ¥300 or more.\nSmall orders pay it too.  '
    )
    type('Contact', ' https://chat.example.com/pixmiao ')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(mocks.set).toHaveBeenCalledWith({
        enabled: true,
        title: 'Service fee',
        body: 'Order by message for ¥300 or more.\nSmall orders pay it too.',
        contact: { label: 'QQ', value: 'https://chat.example.com/pixmiao' },
      })
    )
    // The customer center reads the notice again, so the next purchase shows the saved text.
    await waitFor(() =>
      expect(invalidate).toHaveBeenCalledWith({
        queryKey: ['canvas-cloud', 'recharge-purchase-notice'],
      })
    )
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    )
  })

  it('refuses a notice that is on without text, half a contact and a plain http link', async () => {
    mocks.get.mockResolvedValue(empty)
    renderButton()
    await openDialog()

    fireEvent.click(screen.getByRole('switch'))
    type('Contact name', 'QQ')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('Enter a title to show it.')).toBeVisible()
    expect(screen.getByText('Enter the text to show it.')).toBeVisible()
    expect(
      screen.getByText(
        'Fill in both the contact name and the contact, or neither.'
      )
    ).toBeVisible()
    expect(screen.getByLabelText('Title')).toHaveAttribute(
      'aria-invalid',
      'true'
    )

    type('Title', 'Service fee')
    type('Body', 'Small orders pay it too.')
    type('Contact', 'http://chat.example.com')
    expect(
      screen.getByText('A link must be a full https:// address.')
    ).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(mocks.set).not.toHaveBeenCalled()
  })

  // The same rule as Cloud's rechargePurchaseContactKind.
  it.each([
    ['https://user:pw@chat.example.com', false],
    ['https://', false],
    ['HTTPS://chat.example.com/pixmiao', true],
    ['weixin: pixmiao', true],
  ])('checks the contact %s as Cloud does', async (value, valid) => {
    mocks.get.mockResolvedValue(empty)
    renderButton()
    await openDialog()

    type('Contact name', 'QQ')
    type('Contact', value)
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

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
    mocks.get.mockResolvedValue(empty)
    renderButton()
    await openDialog()

    type('Title', '  ')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    )

    await openDialog()
    type('Body', 'Small orders pay it too.')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByText('Discard the unsaved changes?')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }))
    expect(screen.getByLabelText('Body')).toHaveValue(
      'Small orders pay it too.'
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

  it('saves an empty contact as none and keeps a turned-off notice without text', async () => {
    mocks.get.mockResolvedValue(empty)
    mocks.set.mockResolvedValue(empty)
    renderButton()
    await openDialog()

    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(mocks.set).toHaveBeenCalledWith({
        enabled: false,
        title: '',
        body: '',
        contact: null,
      })
    )
  })

  it.each(Object.entries({ en, zh, 'zh-TW': zhTW, fr, ru, ja, vi: viLocale }))(
    'has the purchase notice copy in %s',
    (locale, resource) => {
      const translations = resource.translation as Record<string, string>
      for (const key of [
        'Purchase notice',
        'Show before the shop opens',
        'Contact name',
        'Contact',
        'Buy directly',
        'Open {{label}}',
        'Up to {{count}} characters.',
        'Change purchase notice',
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
