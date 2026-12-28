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

import { ContentGuardRecords } from '../ContentGuardRecords'

const apiMocks = vi.hoisted(() => ({
  contentGuardQueryKeys: {
    blocks: ['canvas-cloud', 'admin', 'content-guard', 'blocks'],
    settings: ['canvas-cloud', 'admin', 'content-guard', 'settings'],
    comparison: (blockId: string) => ['comparison', blockId],
  },
  getContentGuardBlocks: vi.fn(),
  getContentGuardComparison: vi.fn(),
  getContentGuardSettings: vi.fn(),
  setContentGuardSettings: vi.fn(),
}))
vi.mock('../../content-guard-api', () => apiMocks)
// Where the alert goes is read from 运行管理 › 通知, outside this page.
vi.mock('../NotificationSendTo', () => ({
  NotificationSendTo: (props: { eventId: string }) => (
    <p>alerts for {props.eventId}</p>
  ),
}))
// The task details read the task log, outside this page.
vi.mock('../TaskRecordDetailsSheet', () => ({
  TaskRecordDetailsSheet: (props: { taskId?: string }) =>
    props.taskId ? <p>task details {props.taskId}</p> : null,
}))

const settings = {
  enabled: false,
  rejections: 3,
  similarityPercent: 95,
  windowHours: 24,
  pauseHours: 6,
  message: '',
  version: null,
  effectiveAt: null,
}
const block = {
  id: 'block-1',
  blockedAt: '2026-12-22T03:00:00.000Z',
  customer: {
    id: 'customer-1',
    newApiUserId: '1043',
    username: 'lsc5',
    emailMasked: 'l***@example.com',
  },
  modelKey: 'seedance-2',
  modelDisplayName: 'Seedance 2.0',
  promptExcerpt: 'A red car drives along the coast at dusk',
  inputAssetCount: 2,
  rejectedTaskIds: ['task-1', 'task-2', 'task-3'],
  similarityPercents: [100, 100, 100],
  pausedUntil: '2026-12-22T09:00:00.000Z',
}

function renderRecords(onOpenCustomer = vi.fn()) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <ContentGuardRecords onOpenCustomer={onOpenCustomer} />
    </QueryClientProvider>
  )
  return onOpenCustomer
}

describe('Content guard tab', () => {
  beforeAll(() => {
    i18next.addResourceBundle('en', 'translation', en.translation, true, true)
  })
  beforeEach(() => {
    vi.clearAllMocks()
    apiMocks.getContentGuardSettings.mockResolvedValue(settings)
    apiMocks.getContentGuardBlocks.mockResolvedValue({
      page: 1,
      pageSize: 20,
      total: 1,
      items: [block],
    })
    apiMocks.setContentGuardSettings.mockImplementation(async (input) => ({
      ...input,
      version: 1,
      effectiveAt: '2026-12-22T03:00:00.000Z',
    }))
  })

  it('states the rule as set and lists who was blocked, on which model, until when', async () => {
    const onOpenCustomer = renderRecords()
    expect(
      await screen.findByText(
        /rejected by content review 3 times in a row within 24 hours.+for 6 hours.+at least 95%/
      )
    ).toBeInTheDocument()
    expect(
      screen.getByRole('switch', { name: 'Repeated rejection guard' })
    ).not.toBeChecked()

    const row = (await screen.findByText('lsc5')).closest('tr')
    if (!row) throw new Error('The blocked submission has no table row')
    expect(within(row).getByText('ID 1043')).toBeInTheDocument()
    expect(within(row).getByText('seedance-2')).toBeInTheDocument()
    expect(
      within(row).getByText('2 reference media · 3 rejections in a row')
    ).toBeInTheDocument()
    expect(within(row).getByText('Text similarity 100%')).toBeInTheDocument()
    fireEvent.click(
      within(row).getByRole('button', { name: 'Open task task-2' })
    )
    expect(screen.getByText('task details task-2')).toBeInTheDocument()
    fireEvent.click(
      within(row).getByRole('button', { name: 'Customer details' })
    )
    expect(onOpenCustomer).toHaveBeenCalledWith('customer-1')
  })

  it('opens a comparison that marks what the customer changed against each rejected task', async () => {
    const changed = { ...block, similarityPercents: [100, 96.4] }
    apiMocks.getContentGuardBlocks.mockResolvedValue({
      page: 1,
      pageSize: 20,
      total: 1,
      items: [changed],
    })
    apiMocks.getContentGuardComparison.mockResolvedValue({
      text: 'A blue car\n at dusk',
      inputAssetCount: 2,
      rejectedTasks: [
        {
          // Submitted within a minute of each other: the IDs differ only after their first eight characters.
          id: '019b1234-0000-7000-8000-00000000aaaa',
          submittedAt: '2026-12-22T02:00:00.000Z',
          similarityPercent: 96.4,
          text: 'A red car at dusk',
        },
        {
          id: '019b1234-0000-7000-8000-00000000bbbb',
          submittedAt: '2026-12-22T01:00:00.000Z',
          similarityPercent: 100,
          text: 'A blue car\n at dusk',
        },
      ],
    })
    renderRecords()
    expect(
      await screen.findByText(/Text similarity at least 96\.4%/)
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'View comparison' }))

    const before = await screen.findByRole('region', {
      name: 'Rejected task 019b1234…aaaa',
    })
    const after = screen.getByRole('region', { name: 'This submission' })
    expect(before).toHaveTextContent('A red car at dusk')
    expect(within(before).getByText('red').tagName).toBe('DEL')
    expect(after).toHaveTextContent('A blue car↵ at dusk')
    expect(within(after).getByText('blue').tagName).toBe('INS')
    expect(
      screen.getByText(
        'Text similarity 96.4% · Differences in the text: 2 · The same reference media'
      )
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('tab', { name: '019b1234…bbbb · 100%' }))
    expect(
      await screen.findByText(
        'Text similarity 100% · Identical text · The same reference media'
      )
    ).toBeInTheDocument()
  })

  it('shows where an invisible character was added, and leaves joined emoji alone', async () => {
    apiMocks.getContentGuardComparison.mockResolvedValue({
      text: '一\u200B二👩‍🎨\n\u200D三',
      inputAssetCount: 0,
      rejectedTasks: [
        {
          id: 'task-1',
          submittedAt: '2026-12-22T02:00:00.000Z',
          similarityPercent: 100,
          text: '一二\n三',
        },
      ],
    })
    renderRecords()
    fireEvent.click(
      await screen.findByRole('button', { name: 'View comparison' })
    )
    const after = await screen.findByRole('region', { name: 'This submission' })
    expect(within(after).getByText('U+200B').closest('ins')).not.toBeNull()
    expect(within(after).getByText('👩‍🎨').tagName).toBe('INS')
    // A joiner with nothing before it on its line has nothing to join.
    expect(within(after).getByText('U+200D').closest('ins')).not.toBeNull()
  })

  it('says the similarity was not recorded on an older block and offers no comparison', async () => {
    apiMocks.getContentGuardBlocks.mockResolvedValue({
      page: 1,
      pageSize: 20,
      total: 1,
      items: [{ ...block, similarityPercents: null }],
    })
    renderRecords()
    expect(
      await screen.findByText(/Text similarity not recorded/)
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'View comparison' })
    ).not.toBeInTheDocument()
  })

  it('offers a retry when the comparison cannot be loaded', async () => {
    apiMocks.getContentGuardComparison.mockRejectedValueOnce(new Error('down'))
    apiMocks.getContentGuardComparison.mockResolvedValue({
      text: 'Same',
      inputAssetCount: 0,
      rejectedTasks: [
        {
          id: 'task-1',
          submittedAt: '2026-12-22T02:00:00.000Z',
          similarityPercent: 100,
          text: 'Same',
        },
      ],
    })
    renderRecords()
    fireEvent.click(
      await screen.findByRole('button', { name: 'View comparison' })
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Retry' }))
    expect(
      await screen.findByText(
        'Text similarity 100% · Identical text · No reference media'
      )
    ).toBeInTheDocument()
  })

  it('switching the guard on saves only the switch, keeping the other settings', async () => {
    renderRecords()
    const toggle = await screen.findByRole('switch', {
      name: 'Repeated rejection guard',
    })
    await waitFor(() => expect(toggle).not.toBeDisabled())
    fireEvent.click(toggle)
    // React Query passes its own context after the input.
    await waitFor(() =>
      expect(apiMocks.setContentGuardSettings.mock.calls[0]?.[0]).toEqual({
        enabled: true,
        rejections: 3,
        similarityPercent: 95,
        windowHours: 24,
        pauseHours: 6,
        message: '',
      })
    )
    await waitFor(() => expect(toggle).toBeChecked())
  })

  it('refuses a similarity outside 50–100 and saves the corrected settings with the message trimmed', async () => {
    renderRecords()
    const open = await screen.findByRole('button', {
      name: 'Repeated rejection guard settings',
    })
    await waitFor(() => expect(open).not.toBeDisabled())
    fireEvent.click(open)
    const dialog = await screen.findByRole('dialog')
    expect(
      within(dialog).getByText('alerts for content_guard.blocked')
    ).toBeInTheDocument()

    const similarity = within(dialog).getByRole('textbox', {
      name: 'Text similarity (%)',
    })
    fireEvent.change(similarity, { target: { value: '40' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Enter 50–100%')
    expect(similarity).toHaveAttribute('aria-invalid', 'true')
    expect(apiMocks.setContentGuardSettings).not.toHaveBeenCalled()

    fireEvent.change(similarity, { target: { value: '90' } })
    fireEvent.change(
      within(dialog).getByRole('textbox', { name: 'Customer message' }),
      { target: { value: '  Please change the content.  ' } }
    )
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    // React Query passes its own context after the input.
    await waitFor(() =>
      expect(apiMocks.setContentGuardSettings.mock.calls[0]?.[0]).toEqual({
        enabled: false,
        rejections: 3,
        similarityPercent: 90,
        windowHours: 24,
        pauseHours: 6,
        message: 'Please change the content.',
      })
    )
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    )
  })
})
