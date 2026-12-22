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
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import en from '@/i18n/locales/en.json'
import fr from '@/i18n/locales/fr.json'
import ja from '@/i18n/locales/ja.json'
import ru from '@/i18n/locales/ru.json'
import viLocale from '@/i18n/locales/vi.json'
import zhTW from '@/i18n/locales/zh-TW.json'
import zh from '@/i18n/locales/zh.json'

import { maintenanceNoticePhase } from '../../lib/maintenance-notice-phase'
import type { CanvasMaintenanceNoticeSettings } from '../../types'
import { AdminMaintenanceNotice } from '../AdminMaintenanceNotice'

const mocks = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }))

vi.mock('../../api', () => ({
  announcementQueryKeys: { all: ['announcements'], tags: ['tags'] },
  getCanvasAnnouncementTags: async () => ({ items: [] }),
  getCanvasAdminMaintenanceNotice: mocks.get,
  setCanvasAdminMaintenanceNotice: mocks.set,
  maintenanceNoticeQueryKeys: {
    admin: ['canvas-cloud', 'admin', 'maintenance-notice'],
  },
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/features/system-settings/components/form-navigation-guard', () => ({
  FormNavigationGuard: (props: { when: boolean }) => (
    <div data-testid='navigation-guard' data-active={String(props.when)} />
  ),
}))
// The calendar popover is covered by its own component; here a plain input sets the moment.
vi.mock('@/components/datetime-picker', () => ({
  DateTimePicker: (props: {
    value?: Date
    onChange?: (date: Date | undefined) => void
    placeholder?: string
  }) => (
    <input
      aria-label={props.placeholder}
      defaultValue={props.value?.toISOString() ?? ''}
      onChange={(event) => props.onChange?.(new Date(event.target.value))}
    />
  ),
}))

const NOW = Date.parse('2026-12-18T12:00:00.000Z')
const at = (hours: number) => new Date(NOW + hours * 3_600_000).toISOString()
const saved: CanvasMaintenanceNoticeSettings = {
  enabled: true,
  startsAt: at(4),
  endsAt: at(5),
  leadHours: 24,
  note: 'Database upgrade',
  version: 3,
  effectiveAt: at(-1),
}

function renderTab() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <AdminMaintenanceNotice />
    </QueryClientProvider>
  )
}

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })

describe('Canvas maintenance notice phase', () => {
  it('follows the window from scheduled through showing and running to ended', () => {
    expect(maintenanceNoticePhase({ ...saved, leadHours: 0 }, NOW).phase).toBe(
      'showing'
    )
    const phase = (hours: number) =>
      maintenanceNoticePhase(
        { ...saved, leadHours: 1 },
        NOW + hours * 3_600_000
      ).phase
    expect([phase(2), phase(3), phase(4), phase(4.5), phase(5)]).toEqual([
      'scheduled',
      'showing',
      'running',
      'running',
      'ended',
    ])
    expect(
      maintenanceNoticePhase({ ...saved, enabled: false }, NOW).phase
    ).toBe('off')
  })
})

describe('Canvas maintenance notice settings', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    mocks.get.mockReset()
    mocks.set.mockReset()
  })
  afterEach(() => vi.useRealTimers())

  it('shows the saved window and saves the trimmed note with the chosen lead time', async () => {
    mocks.get.mockResolvedValue(saved)
    mocks.set.mockImplementation(async (input) => ({
      ...saved,
      ...input,
      version: 4,
    }))
    renderTab()

    expect(await screen.findByText('Notice showing')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Cancel maintenance' })
    ).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    expect(screen.getByTestId('navigation-guard')).toHaveAttribute(
      'data-active',
      'false'
    )
    fireEvent.change(screen.getByLabelText('Show ahead'), {
      target: { value: '6' },
    })
    type('Note (optional)', '  Database and storage upgrade  ')
    // Leaving the page with the draft asks first.
    expect(screen.getByTestId('navigation-guard')).toHaveAttribute(
      'data-active',
      'true'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(mocks.set).toHaveBeenCalledWith({
        expectedVersion: 3,
        enabled: true,
        startsAt: saved.startsAt,
        endsAt: saved.endsAt,
        leadHours: 6,
        note: 'Database and storage upgrade',
      })
    )
  })

  it('only publishes the edited text with the explicit save action', async () => {
    mocks.get.mockResolvedValue(saved)
    mocks.set.mockResolvedValue({ ...saved, version: 4 })
    renderTab()
    fireEvent.click(
      await screen.findByRole('button', { name: 'In 10 minutes' })
    )
    fireEvent.click(
      screen.getByRole('checkbox', {
        name: 'Also publish a maintenance announcement',
      })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Preview and edit' }))
    const body = await screen.findByLabelText('Body (optional)')
    expect((body as HTMLTextAreaElement).value).toContain('云端状态查询中')
    fireEvent.change(body, { target: { value: 'My own reminder' } })
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(mocks.set).not.toHaveBeenCalled()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Save and publish now' })
    )
    await waitFor(() =>
      expect(mocks.set).toHaveBeenCalledWith(
        expect.objectContaining({
          startsAt: at(1 / 6),
          announcement: expect.objectContaining({
            body: 'My own reminder',
            publishAt: null,
          }),
        })
      )
    )
  })

  it('ends only after confirmation, using the persisted version and window', async () => {
    const running = { ...saved, startsAt: at(-1), endsAt: at(1) }
    mocks.get.mockResolvedValue(running)
    mocks.set.mockResolvedValue({ ...running, enabled: false, version: 4 })
    renderTab()
    fireEvent.click(
      await screen.findByRole('button', { name: 'End maintenance now' })
    )
    expect(mocks.set).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    await waitFor(() =>
      expect(mocks.set).toHaveBeenCalledWith({
        enabled: false,
        startsAt: at(-1),
        endsAt: at(1),
        expectedVersion: 3,
        leadHours: 24,
        note: saved.note,
      })
    )
  })

  it('refuses to switch on a draft whose start is already past', async () => {
    mocks.get.mockResolvedValue({
      ...saved,
      enabled: false,
      startsAt: at(-2),
      endsAt: at(-1),
    })
    renderTab()

    fireEvent.click(await screen.findByRole('switch', { name: 'Show notice' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(
      screen.getByText('The start must be in the future.')
    ).toBeInTheDocument()
    expect(
      screen.getByText('The end must be in the future.')
    ).toBeInTheDocument()
    expect(mocks.set).not.toHaveBeenCalled()
  })

  it('lets a running window move only its end', async () => {
    const running = { ...saved, startsAt: at(-1), endsAt: at(1) }
    mocks.get.mockResolvedValue(running)
    mocks.set.mockImplementation(async (input) => ({
      ...running,
      ...input,
      version: 4,
    }))
    renderTab()

    expect(await screen.findByText('Under maintenance')).toBeInTheDocument()
    // The start shows as text, with the reason.
    expect(screen.queryByLabelText('Start time')).not.toBeInTheDocument()
    expect(
      screen.getByText('Maintenance is under way, so the start cannot change.')
    ).toBeInTheDocument()
    type('End time', at(2))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(mocks.set).toHaveBeenCalledWith(
        expect.objectContaining({ startsAt: at(-1), endsAt: at(2) })
      )
    )
  })

  it('keeps the saved start once maintenance begins while the page is open', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    vi.setSystemTime(NOW)
    const soon = { ...saved, startsAt: at(0.25), endsAt: at(2) }
    mocks.get.mockResolvedValue(soon)
    mocks.set.mockImplementation(async (input) => ({
      ...soon,
      ...input,
      version: 4,
    }))
    renderTab()

    expect(await screen.findByText('Notice showing')).toBeInTheDocument()
    type('Start time', at(1))
    type('Note (optional)', 'Longer')
    act(() => {
      vi.setSystemTime(NOW + 20 * 60_000)
      vi.advanceTimersByTime(30_000)
    })

    expect(screen.getByText('Under maintenance')).toBeInTheDocument()
    expect(screen.queryByLabelText('Start time')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    // The mutation starts on a microtask; the interval timer is fake, so no waitFor polling.
    await act(async () => {})
    expect(mocks.set).toHaveBeenCalledWith(
      expect.objectContaining({ startsAt: soon.startsAt, note: 'Longer' })
    )

    // The dropped draft does not come back once the maintenance is over.
    act(() => {
      vi.setSystemTime(NOW + 3 * 3_600_000)
      vi.advanceTimersByTime(30_000)
    })
    expect(screen.getByLabelText('Start time')).toHaveValue(soon.startsAt)
  })

  it('needs the end after the start', async () => {
    mocks.get.mockResolvedValue(saved)
    renderTab()

    await screen.findByLabelText('End time')
    type('End time', at(3))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(
      screen.getByText('The end must be after the start.')
    ).toBeInTheDocument()
    expect(mocks.set).not.toHaveBeenCalled()
  })

  it('puts the field Cloud refused next to it', async () => {
    mocks.get.mockResolvedValue(saved)
    mocks.set.mockRejectedValue({
      response: {
        status: 422,
        data: { code: 'VALIDATION_FAILED', details: { field: 'startsAt' } },
      },
    })
    renderTab()

    await screen.findByLabelText('Note (optional)')
    type('Note (optional)', 'Changed')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(
      await screen.findByText(
        'Cloud did not accept this value. Check it and save again.'
      )
    ).toBeInTheDocument()
  })

  it('toasts a refusal of a field the form cannot show it on', async () => {
    mocks.get.mockResolvedValue(saved)
    mocks.set.mockRejectedValue({
      response: {
        status: 422,
        data: { code: 'VALIDATION_FAILED', details: { field: 'note' } },
      },
    })
    renderTab()

    await screen.findByLabelText('Note (optional)')
    type('Note (optional)', 'Changed')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Unable to save the settings. Please try again.'
      )
    )
    expect(screen.getByLabelText('Note (optional)')).not.toHaveAttribute(
      'aria-invalid'
    )
  })

  it('reloads after someone else saved meanwhile instead of overwriting it', async () => {
    const theirs = { ...saved, endsAt: at(6), version: 4 }
    mocks.get.mockResolvedValueOnce(saved).mockResolvedValue(theirs)
    mocks.set.mockRejectedValue({
      response: { status: 409, data: { code: 'MAINTENANCE_NOTICE_CONFLICT' } },
    })
    renderTab()

    await screen.findByLabelText('Note (optional)')
    type('Note (optional)', 'Mine')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(2))
    expect(toast.error).toHaveBeenCalledWith(
      'The maintenance notice changed meanwhile. It was reloaded; make your change again.'
    )
    await waitFor(() =>
      expect(screen.getByLabelText('Note (optional)')).toHaveValue(
        'Database upgrade'
      )
    )
    expect(screen.getByLabelText('End time')).toHaveValue(at(6))
  })

  it('reverts the draft to the saved settings', async () => {
    mocks.get.mockResolvedValue(saved)
    renderTab()

    await screen.findByLabelText('Note (optional)')
    type('Note (optional)', 'Changed')
    fireEvent.click(screen.getByRole('button', { name: 'Revert changes' }))

    expect(screen.getByLabelText('Note (optional)')).toHaveValue(
      'Database upgrade'
    )
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  })
})

describe('Canvas maintenance notice localization', () => {
  it('translates every text of the tab and its operation log entry in all languages', () => {
    const keys = [
      'Maintenance notice',
      'End maintenance now',
      'Cancel maintenance',
      'Also publish a maintenance announcement',
      'Save and publish now',
      'Save and schedule',
      'Save and sync announcement',
      'Show notice',
      'Show ahead',
      'Revert changes',
      'Notice showing',
      'Maintenance scheduled',
      'Under maintenance',
      'Change maintenance notice',
      'Show ahead (hours)',
      'The maintenance notice changed meanwhile. It was reloaded; make your change again.',
      'Maintenance is under way, so the start cannot change.',
      'Enter in this computer’s time ({{offset}}); each customer sees it in their own time.',
    ]
    for (const locale of [zh, zhTW, fr, ru, ja, viLocale]) {
      const translation = locale.translation as Record<string, string>
      for (const key of keys) {
        expect(translation[key], key).toBeTruthy()
        expect(translation[key], key).not.toBe(
          (en.translation as Record<string, string>)[key]
        )
      }
    }
  })
})
