/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18next from 'i18next'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import en from '@/i18n/locales/en.json'

import { AdminTaskLogs } from '../AdminTaskLogs'

const calls = vi.hoisted(() => vi.fn())
vi.mock('../../task-call-api', () => ({ getCanvasTaskCalls: calls }))
const apiMocks = vi.hoisted(() => ({
  getCanvasAdminTaskLogs: vi.fn(),
  getCanvasAdminTaskRecord: vi.fn(),
  getCanvasTaskLogOptions: vi.fn(),
  getCanvasTaskPointLedger: vi.fn(),
}))

vi.mock('../../api', () => apiMocks)

// The task-log filters carried in the address, kept in a small store so a navigation re-renders the page.
const routeState = vi.hoisted(() => {
  let search: Record<string, unknown> = {}
  const listeners = new Set<() => void>()
  return {
    get: () => search,
    set: (next: Record<string, unknown>) => {
      search = next
      for (const listener of listeners) listener()
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
})
vi.mock('@tanstack/react-router', async () => {
  const React = await import('react')
  return {
    getRouteApi: () => ({
      useSearch: () =>
        React.useSyncExternalStore(routeState.subscribe, routeState.get),
      useNavigate:
        () =>
        (options: {
          search: (previous: Record<string, unknown>) => Record<string, unknown>
        }) => {
          routeState.set(
            Object.fromEntries(
              Object.entries(options.search(routeState.get())).filter(
                ([, value]) => value !== undefined
              )
            )
          )
          return Promise.resolve()
        },
    }),
  }
})

const groupId = '86000000-0000-7000-8000-000000000001'
const otherGroupId = '86000000-0000-7000-8000-000000000002'

const task = {
  id: '85000000-0000-7000-8000-000000000001',
  customerId: '85000000-0000-7000-8000-000000000002',
  customerName: 'uatcustomer',
  customerModelId: 'model-1',
  modelKey: 'provider.image',
  providerName: 'Image provider',
  channelCode: 'image/v2',
  upstreamModelId: 'upstream-image',
  displayNameSnapshot: 'Canvas Image',
  derivedExecutionStatus: 'SUCCEEDED',
  executionSummary: {
    expectedResults: 2,
    recordedResults: 2,
    acceptedResults: 0,
    processingResults: 0,
    succeededResults: 2,
    failedResults: 0,
    unknownResults: 0,
    resultsIncomplete: false,
  },
  settlementProgress: 'COMPLETED',
  customerBillingStatus: 'SETTLED',
  settledPoints: '12',
  outstandingDebtPoints: '3',
  upstreamTaskId: null as string | null,
  upstreamTasks: [] as Array<{
    upstreamTaskId: string
    outputIndices: number[]
    latestOutputIndices: number[]
  }>,
  outputSummaries: [] as Array<{
    outputIndex: number
    executionStatus: string
    billingStatus: string
    quotedPoints: string
    completedAt: string | null
    error?: {
      code: string
      messages: Record<string, string>
      upstreamReason?: string
    }
  }>,
  acceptedAt: '2026-09-03T00:00:00.000Z',
  completedAt: '2026-09-03T00:02:00.000Z',
}

const taskDetail = {
  ...task,
  resultRecovery: null,
  resultRecoveryQuery: null,
  resultRecoveries: [],
  outputRetrievalAttempts: [],
  quotedPoints: '20',
  deductedPoints: '12',
  releasedPoints: '8',
  outstandingDebtPoints: '0',
  executionStatus: 'SUCCEEDED',
  customerBillingStatus: 'SETTLED',
  billingUnit: 'POINT',
  billingFinalizedAt: '2026-09-03T00:01:00.000Z',
  parameters: { quality: 'high' },
  outputs: [],
  upstreamTaskId: 'upstream-task-1',
  taskError: null,
  completedAt: '2026-09-03T00:01:00.000Z',
}

function mount() {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <AdminTaskLogs />
    </QueryClientProvider>
  )
}

describe('Canvas administrator task records', () => {
  beforeAll(() =>
    i18next.addResourceBundle('en', 'translation', en.translation, true, true)
  )

  beforeEach(async () => {
    vi.clearAllMocks()
    routeState.set({})
    await i18next.changeLanguage('en')
    apiMocks.getCanvasTaskLogOptions.mockResolvedValue({
      models: [
        { modelKey: 'canvas.image', displayName: 'Historical Canvas Image' },
      ],
      credentialGroups: [
        { id: groupId, name: 'Default', providerName: 'HFSY API' },
        { id: otherGroupId, name: 'Default', providerName: 'DKL-image' },
      ],
    })
    apiMocks.getCanvasAdminTaskLogs.mockResolvedValue({
      page: 1,
      pageSize: 20,
      total: 1,
      items: [task],
    })
    apiMocks.getCanvasAdminTaskRecord.mockResolvedValue(taskDetail)
    apiMocks.getCanvasTaskPointLedger.mockResolvedValue({
      page: 1,
      pageSize: 20,
      total: 1,
      items: [
        {
          id: 'ledger-1',
          occurredAt: '2026-09-03T00:01:00.000Z',
          eventType: 'SETTLE',
          eventPoints: '-12',
          pointLotId: 'lot-1',
          lotType: 'PAID',
          taskOutputId: null,
          outputIndex: null,
          debtId: null,
          reason: null,
        },
      ],
    })
  })

  it('uses the global filtered table and only sends populated task filters', async () => {
    const user = userEvent.setup()
    mount()

    expect(await screen.findByText('uatcustomer')).toBeVisible()
    expect(screen.getByText('Settlement complete')).toBeVisible()
    expect(
      screen.queryByText('Settled · Settlement complete')
    ).not.toBeInTheDocument()
    expect(
      screen
        .getAllByText('Settled points')
        .find((element) => element.closest('th'))
        ?.closest('th')
    ).toHaveClass('text-right')
    fireEvent.click(screen.getByRole('button', { name: 'View' }))
    expect(
      screen.queryByRole('menuitemcheckbox', { name: 'Task' })
    ).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }))
    expect(
      screen.getByRole('textbox', { name: 'Task number' })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('textbox', { name: 'Customer' })
    ).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Model' })).toBeInTheDocument()
    expect(
      screen.getByRole('combobox', { name: 'Execution status' })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('combobox', { name: 'Settlement progress' })
    ).toBeInTheDocument()

    fireEvent.change(screen.getByRole('textbox', { name: 'Customer' }), {
      target: { value: 'uatcustomer' },
    })
    await waitFor(() =>
      expect(apiMocks.getCanvasAdminTaskLogs).toHaveBeenLastCalledWith(
        expect.objectContaining({
          customer: 'uatcustomer',
          page: 1,
          pageSize: 20,
          sortBy: 'acceptedAt',
          sortOrder: 'desc',
        }),
        expect.any(AbortSignal)
      )
    )
    await user.click(screen.getByRole('combobox', { name: 'Model' }))
    await user.click(
      await screen.findByRole('option', { name: 'Historical Canvas Image' })
    )
    await waitFor(() =>
      expect(apiMocks.getCanvasAdminTaskLogs).toHaveBeenLastCalledWith(
        expect.objectContaining({ modelKey: 'canvas.image' }),
        expect.any(AbortSignal)
      )
    )
    expect(
      screen.queryByRole('button', { name: 'View model identity' })
    ).not.toBeInTheDocument()
    expect(screen.getByText('Outstanding debt: 3')).toBeVisible()
  })

  it.each([
    ['Customer', 'customer'],
    ['Task', 'taskId'],
  ])('sorts by the %s column', async (header, sortBy) => {
    const user = userEvent.setup()
    mount()
    await screen.findByText('uatcustomer')

    await user.click(
      within(screen.getByRole('columnheader', { name: header })).getByRole(
        'button'
      )
    )
    await user.click(await screen.findByRole('menuitem', { name: 'Asc' }))

    await waitFor(() =>
      expect(apiMocks.getCanvasAdminTaskLogs).toHaveBeenLastCalledWith(
        expect.objectContaining({ sortBy, sortOrder: 'asc' }),
        expect.any(AbortSignal)
      )
    )
  })

  it('orders the columns, shows how long a task took under its accepted time and hides the completed time until shown', async () => {
    const user = userEvent.setup()
    apiMocks.getCanvasAdminTaskLogs.mockResolvedValue({
      page: 1,
      pageSize: 20,
      total: 3,
      items: [
        // Fan-out: results finished apart, so the fastest and slowest show.
        {
          ...task,
          completedAt: '2026-09-03T00:01:52.000Z',
          outputSummaries: [
            {
              outputIndex: 0,
              executionStatus: 'SUCCEEDED',
              billingStatus: 'SETTLED',
              quotedPoints: '6',
              completedAt: '2026-09-03T00:00:41.000Z',
            },
            {
              outputIndex: 1,
              executionStatus: 'SUCCEEDED',
              billingStatus: 'SETTLED',
              quotedPoints: '6',
              completedAt: '2026-09-03T00:01:52.000Z',
            },
          ],
        },
        // Native: results finished together, so only the total.
        {
          ...task,
          id: '85000000-0000-7000-8000-000000000008',
          completedAt: '2026-09-03T01:05:00.000Z',
          outputSummaries: [
            {
              outputIndex: 0,
              executionStatus: 'SUCCEEDED',
              billingStatus: 'SETTLED',
              quotedPoints: '6',
              completedAt: '2026-09-03T01:05:00.000Z',
            },
            {
              outputIndex: 1,
              executionStatus: 'SUCCEEDED',
              billingStatus: 'SETTLED',
              quotedPoints: '6',
              completedAt: '2026-09-03T01:05:00.400Z',
            },
          ],
        },
        // Unfinished: no duration.
        {
          ...task,
          id: '85000000-0000-7000-8000-000000000009',
          completedAt: null,
        },
      ],
    })
    mount()

    await screen.findByRole('button', { name: task.id })
    expect(
      screen
        .getAllByRole('columnheader')
        .map((header) => header.textContent?.trim())
        .filter(Boolean)
    ).toEqual([
      'Accepted at',
      'Task',
      'Customer',
      'API provider / Model',
      'Upstream model ID / Provider task ID',
      'Execution status',
      'Settled points',
    ])
    expect(
      screen.getAllByRole('link', { name: /Edit model/ })[0]
    ).toHaveAttribute(
      'href',
      '/canvas-cloud/model-management?editModel=provider.image'
    )
    expect(
      screen.getAllByRole('link', { name: /image\/v2/ })[0]
    ).toHaveAttribute(
      'href',
      '/canvas-cloud/model-management?tab=channels&editChannel=image%2Fv2'
    )
    expect(screen.getByText('Elapsed 1 min 52 s')).toBeVisible()
    expect(screen.getByText('Fastest 41 s, slowest 1 min 52 s')).toBeVisible()
    // The range wraps inside the accepted column instead of widening it, and never inside a duration.
    const range = screen.getByText('Fastest 41 s, slowest 1 min 52 s')
    expect(range).toHaveClass('break-keep')
    expect(range.textContent).toContain('1\u00a0min\u00a052\u00a0s')
    expect(range.closest('td')).toHaveClass('whitespace-normal')
    // A long username and the header of the two upstream numbers wrap, so the added column keeps the points in view.
    expect(
      screen.getAllByRole('link', { name: task.customerName })[0].closest('td')
    ).toHaveClass('whitespace-normal')
    expect(
      screen.getByRole('columnheader', { name: /^Upstream model ID/ })
    ).toHaveClass('whitespace-normal')
    // A long provider or model name wraps too, so the points column stays in view; its link never breaks inside.
    const modelLink = screen.getAllByRole('link', { name: /Edit model/ })[0]
    expect(modelLink.closest('td')).toHaveClass('whitespace-normal')
    expect(modelLink).toHaveClass('whitespace-nowrap')
    // The notes under the points and a long status label wrap for the same reason.
    expect(
      screen.getAllByText('Settlement complete')[0].closest('td')
    ).toHaveClass('whitespace-normal')
    expect(document.querySelector('td [data-slot=badge]')).toHaveClass(
      'whitespace-normal'
    )
    expect(screen.getByText('Elapsed 1 hr 5 min')).toBeVisible()
    expect(screen.getAllByText(/^Elapsed /)).toHaveLength(2)
    expect(screen.getAllByText(/^Fastest /)).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: 'View' }))
    await user.click(
      screen.getByRole('menuitemcheckbox', { name: 'Completed at' })
    )
    expect(
      await screen.findByRole('columnheader', { name: /Completed at/ })
    ).toBeVisible()
    expect(screen.getAllByText('—').length).toBeGreaterThan(0)
  })

  it('lists every provider task ID, kept short with the full ID to copy, red when its result failed', async () => {
    // The app uses zhCN internally. Passing it directly to Intl throws when the call opens.
    i18next.addResourceBundle('zhCN', 'translation', en.translation, true, true)
    await i18next.changeLanguage('zhCN')
    const fanoutId = 'img_4d2e9a6b-7c13-4b80-95f1-e2a8c06d3b57'
    apiMocks.getCanvasAdminTaskLogs.mockResolvedValue({
      page: 1,
      pageSize: 20,
      total: 3,
      items: [
        {
          ...task,
          upstreamTasks: [
            {
              upstreamTaskId: 'task_7f3c2a11',
              outputIndices: [0],
              latestOutputIndices: [0],
            },
            {
              upstreamTaskId: fanoutId,
              outputIndices: [1],
              latestOutputIndices: [1],
            },
          ],
          outputSummaries: [
            {
              outputIndex: 0,
              executionStatus: 'SUCCEEDED',
              billingStatus: 'SETTLED',
              quotedPoints: '6',
              completedAt: task.completedAt,
            },
            {
              outputIndex: 1,
              executionStatus: 'CONFIRMED_FAILED',
              billingStatus: 'RELEASED_FAILED',
              quotedPoints: '6',
              completedAt: task.completedAt,
              error: {
                code: 'PROVIDER_UNKNOWN_ERROR',
                messages: { zhCN: '生成失败。' },
                upstreamReason: 'status=424, Upstream rejected the request',
              },
            },
          ],
        },
        { ...task, id: '85000000-0000-7000-8000-000000000007' },
        // Recorded before its calls were kept: only the task's own ID, never red.
        {
          ...task,
          id: '85000000-0000-7000-8000-000000000008',
          upstreamTaskId: 'legacy-up',
        },
      ],
    })
    mount()

    expect(await screen.findByText('legacy-up')).not.toHaveClass(
      'text-destructive'
    )
    expect(screen.getByText('task_7f3c2a11')).not.toHaveClass(
      'text-destructive'
    )
    const failedId = screen.getByText('img_4d2e…3b57')
    expect(failedId).toHaveClass('text-destructive')
    // The number stays whole; its buttons move to the next line instead of widening the column.
    expect(failedId).toHaveClass('whitespace-nowrap')
    expect(failedId.closest('li')).toHaveClass('flex-wrap')
    expect(screen.queryByText(fanoutId)).toBeNull()
    expect(calls).not.toHaveBeenCalled()
    expect(
      screen.queryByRole('button', { name: /Provider calls task_7f/ })
    ).toBeNull()
    calls.mockResolvedValue({
      items: [
        {
          localCallId: 'internal',
          callType: 'SUBMIT',
          upstreamTaskId: fanoutId,
          sentAt: '2026-12-19T00:00:00Z',
          // What Cloud keeps on a call: a marker, never the provider's words.
          sanitizedError: 'UPSTREAM_ERROR_MESSAGE_PRESENT',
          finalHttpStatus: 200,
          upstreamRequestId: 'private-request',
        },
      ],
    })
    fireEvent.click(
      screen.getByRole('button', { name: `Provider calls ${fanoutId}` })
    )
    // The provider's words instead of the marker.
    const message = await screen.findByText(
      /status=424, Upstream rejected the request/
    )
    expect(message.textContent).not.toContain('UPSTREAM_ERROR_MESSAGE_PRESENT')
    expect(message.textContent).not.toContain('HTTP status')
    expect(message.textContent).toContain('8:00:00')
    expect(message.textContent).not.toContain('private-request')
    expect(calls).toHaveBeenCalledTimes(1)
    expect(
      screen.getByRole('button', { name: `Copy ${fanoutId}` })
    ).toBeInTheDocument()
    // A task with no provider task ID shows a dash.
    const second = screen
      .getByRole('button', { name: '85000000-0000-7000-8000-000000000007' })
      .closest('tr') as HTMLElement
    expect(within(second).getAllByText('—').length).toBeGreaterThan(0)
  })

  it('shows the HTTP status of a call the provider refused', async () => {
    apiMocks.getCanvasAdminTaskLogs.mockResolvedValue({
      page: 1,
      pageSize: 20,
      total: 1,
      items: [
        {
          ...task,
          upstreamTasks: [
            {
              upstreamTaskId: 'refused-up',
              outputIndices: [0],
              latestOutputIndices: [0],
            },
          ],
          outputSummaries: [
            {
              outputIndex: 0,
              executionStatus: 'CONFIRMED_FAILED',
              billingStatus: 'RELEASED_FAILED',
              quotedPoints: '6',
              completedAt: task.completedAt,
              error: {
                code: 'PROVIDER_UNKNOWN_ERROR',
                messages: {},
                upstreamReason: 'Image too large',
              },
            },
          ],
        },
      ],
    })
    calls.mockResolvedValue({
      items: [
        {
          localCallId: 'refused',
          callType: 'SUBMIT',
          upstreamTaskId: 'refused-up',
          sentAt: '2026-12-19T00:00:00Z',
          finalHttpStatus: 413,
        },
      ],
    })
    mount()

    fireEvent.click(
      await screen.findByRole('button', { name: 'Provider calls refused-up' })
    )
    expect(await screen.findByText(/Image too large/)).toHaveTextContent(
      'HTTP status：413'
    )
  })

  it("gives each failed number its own result's reason, or Cloud's message and category without one", async () => {
    const failed = (outputIndex: number, error: object) => ({
      outputIndex,
      executionStatus: 'CONFIRMED_FAILED',
      billingStatus: 'RELEASED_FAILED',
      quotedPoints: '6',
      completedAt: task.completedAt,
      error: error as { code: string; messages: Record<string, string> },
    })
    apiMocks.getCanvasAdminTaskLogs.mockResolvedValue({
      page: 1,
      pageSize: 20,
      total: 1,
      items: [
        {
          ...task,
          upstreamTasks: ['up-a', 'up-b'].map((upstreamTaskId, index) => ({
            upstreamTaskId,
            outputIndices: [index],
            latestOutputIndices: [index],
          })),
          outputSummaries: [
            failed(0, {
              code: 'PROVIDER_UNKNOWN_ERROR',
              messages: {},
              upstreamReason: 'Reason of A',
            }),
            failed(1, {
              code: 'PROVIDER_OUTPUT_MISSING',
              messages: Object.fromEntries(
                ['en', 'zhCN'].map((locale) => [locale, 'Fewer results.'])
              ),
            }),
          ],
        },
      ],
    })
    calls.mockImplementation(
      async (_task: string, query: { upstreamTaskId: string }) => ({
        items: [
          {
            localCallId: query.upstreamTaskId,
            callType: 'SUBMIT',
            upstreamTaskId: query.upstreamTaskId,
            sentAt: '2026-12-19T00:00:00Z',
            sanitizedError: 'PROVIDER_RESPONSE_SCHEMA_INVALID',
            finalHttpStatus: 200,
          },
        ],
      })
    )
    mount()

    fireEvent.click(
      await screen.findByRole('button', { name: 'Provider calls up-a' })
    )
    expect(await screen.findByText(/Reason of A/)).not.toHaveTextContent(
      'Fewer results.'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Provider calls up-b' }))
    const second = await screen.findByText(/Fewer results\./)
    expect(second).toHaveTextContent('Error category：')
    expect(second).not.toHaveTextContent('Reason of A')
    expect(second).not.toHaveTextContent('PROVIDER_RESPONSE_SCHEMA_INVALID')
  })

  it('gives each administrator status its own color', async () => {
    const statuses = [
      'QUEUED',
      'GENERATING',
      'DOWNLOAD_RETRYING',
      'UNKNOWN',
      'SUCCEEDED',
      'CONFIRMED_FAILED',
      'NOT_RETRIEVED',
    ]
    apiMocks.getCanvasAdminTaskLogs.mockResolvedValue({
      page: 1,
      pageSize: 20,
      total: statuses.length,
      items: statuses.map((status, index) => ({
        ...task,
        id: `85000000-0000-7000-8000-00000000010${index}`,
        derivedExecutionStatus: status,
      })),
    })
    mount()

    await screen.findByRole('button', {
      name: '85000000-0000-7000-8000-000000000100',
    })
    for (const [label, variant] of [
      ['Queued', 'outline'],
      ['Generating', 'info'],
      ['Retrying the download', 'warning'],
      ['Result pending confirmation', 'warning'],
      ['Succeeded', 'success'],
      ['Confirmed failed', 'destructive'],
      ['No result retrieved', 'destructive'],
    ]) {
      expect(screen.getByText(label)).toHaveAttribute('data-variant', variant)
    }
  })

  it('says what became of the points of a finished task under its status', async () => {
    const result = (
      outputIndex: number,
      executionStatus: string,
      billingStatus: string,
      quotedPoints: string
    ) => ({
      outputIndex,
      executionStatus,
      billingStatus,
      quotedPoints,
      completedAt: task.completedAt,
    })
    apiMocks.getCanvasAdminTaskLogs.mockResolvedValue({
      page: 1,
      pageSize: 20,
      total: 6,
      items: [
        {
          ...task,
          derivedExecutionStatus: 'PARTIAL_SUCCESS',
          settledPoints: '30',
          executionSummary: {
            ...task.executionSummary,
            expectedResults: 5,
            recordedResults: 5,
            succeededResults: 3,
            failedResults: 1,
            unknownResults: 1,
          },
          outputSummaries: [
            result(0, 'SUCCEEDED', 'SETTLED', '10'),
            result(1, 'SUCCEEDED', 'SETTLED', '10'),
            result(2, 'SUCCEEDED', 'SETTLED', '10'),
            result(3, 'CONFIRMED_FAILED', 'RELEASED_FAILED', '10'),
            result(4, 'UNKNOWN', 'RELEASED_TIMEOUT', '10'),
          ],
        },
        {
          ...task,
          id: '85000000-0000-7000-8000-000000000101',
          derivedExecutionStatus: 'NOT_RETRIEVED',
          settledPoints: '0',
          outstandingDebtPoints: '0',
        },
        {
          ...task,
          id: '85000000-0000-7000-8000-000000000103',
          derivedExecutionStatus: 'SUCCEEDED',
          settledPoints: '0',
          outstandingDebtPoints: '0',
          outputSummaries: [
            {
              ...result(0, 'SUCCEEDED', 'RELEASED_TIMEOUT', '10'),
              deliveredByAdministrator: true,
            },
          ],
        },
        {
          // The provider answered after the points were released: the customer did not get it.
          ...task,
          id: '85000000-0000-7000-8000-000000000105',
          derivedExecutionStatus: 'SUCCEEDED',
          settledPoints: '0',
          outstandingDebtPoints: '0',
          outputSummaries: [
            {
              ...result(0, 'SUCCEEDED', 'RELEASED_TIMEOUT', '10'),
              deliveredByAdministrator: false,
            },
          ],
        },
        {
          ...task,
          id: '85000000-0000-7000-8000-000000000104',
          derivedExecutionStatus: 'SUCCEEDED',
          settledPoints: '10',
          outstandingDebtPoints: '0',
          outputSummaries: [
            result(0, 'SUCCEEDED', 'SETTLED', '10'),
            result(1, 'SUCCEEDED', 'RELEASED_FAILED', '10'),
          ],
        },
        {
          ...task,
          id: '85000000-0000-7000-8000-000000000102',
          derivedExecutionStatus: 'GENERATING',
          settledPoints: null,
        },
      ],
    })
    mount()

    expect(
      await screen.findByText(
        'Succeeded 3 · Failed 1 · Not retrieved 1 · Deducted 27, released 20'
      )
    ).toBeVisible()
    expect(screen.getAllByText('Points released')).toHaveLength(1)
    // Delivered by an administrator after the points were released.
    expect(screen.getByText('Delivered free, points released')).toBeVisible()
    expect(screen.getByText('Deducted 0, released 10')).toBeVisible()
    expect(screen.getByText('Deducted 10, released 10')).toBeVisible()
    expect(screen.getByText('Generating').parentElement).toHaveTextContent(
      /^Generating$/
    )
  })

  it('keeps a long table within the screen, with its header and horizontal scrollbar in view', async () => {
    mount()

    await screen.findByRole('button', { name: task.id })
    const table = screen.getByRole('table')
    // The bordered frame caps its height; the table scrolls inside below a sticky header.
    expect(table.closest('.rounded-lg.border')?.className).toContain(
      'max-h-[max(20rem,calc(100svh-var(--app-header-height,3rem)-9rem))]'
    )
    // Its scrollbars stay visible and wide enough to drag, also with macOS overlay scrollbars.
    expect(table.parentElement).toHaveClass('overflow-auto', 'table-scrollbar')
    expect(table.querySelector('thead')).toHaveClass('sticky', 'top-0')
  })

  it('takes the runtime monitoring link: model key, accepted range, real calls and failed results', async () => {
    routeState.set({
      modelKey: 'canvas.image',
      executionOrigin: 'REAL',
      outcome: 'FAILED_OR_PENDING',
      from: '2026-11-16T05:00:00.000Z',
      to: '2026-11-16T06:00:00.000Z',
    })
    mount()
    await waitFor(() =>
      expect(apiMocks.getCanvasAdminTaskLogs).toHaveBeenLastCalledWith(
        expect.objectContaining({
          modelKey: 'canvas.image',
          executionOrigin: 'REAL',
          outcome: 'FAILED_OR_PENDING',
          from: '2026-11-16T05:00:00.000Z',
          to: '2026-11-16T06:00:00.000Z',
        }),
        expect.any(AbortSignal)
      )
    )
    const tags = screen.getByRole('list', { name: 'Active filters' })
    expect(
      await within(tags).findByText('Model: Historical Canvas Image')
    ).toBeVisible()
    expect(within(tags).getByText('Execution source: Real calls')).toBeVisible()
    expect(
      within(tags).getByText('Has failed or pending results')
    ).toBeVisible()
    fireEvent.click(
      within(tags).getByRole('button', {
        name: /Has failed or pending results/,
      })
    )
    await waitFor(() =>
      expect(apiMocks.getCanvasAdminTaskLogs).toHaveBeenLastCalledWith(
        expect.not.objectContaining({ outcome: 'FAILED_OR_PENDING' }),
        expect.any(AbortSignal)
      )
    )
  })

  it('opens the task record sheet from its task identifier', async () => {
    mount()

    fireEvent.click(await screen.findByRole('button', { name: task.id }))

    expect(
      await screen.findByText('Task details', { exact: true })
    ).toBeVisible()
    expect(
      screen.queryByText(`Task details · ${task.id}`)
    ).not.toBeInTheDocument()
    expect(await screen.findByText('Execution result')).toBeVisible()
    expect(screen.getByText('Task ID')).toBeVisible()
    await waitFor(() =>
      expect(apiMocks.getCanvasAdminTaskRecord).toHaveBeenCalledWith(
        task.id,
        expect.any(AbortSignal)
      )
    )
  })

  it('keeps the task-number copy control only in the task ID body field', async () => {
    mount()
    fireEvent.click(await screen.findByRole('button', { name: task.id }))
    const sheet = await screen.findByRole('dialog')
    expect(
      within(sheet).queryByRole('button', { name: `Copy ${task.id}` })
    ).not.toBeInTheDocument()
    const taskIdField = (await within(sheet).findByText('Task ID')).closest(
      'div'
    ) as HTMLElement
    expect(
      within(taskIdField).getByRole('button', { name: 'Copy' })
    ).toBeVisible()
  })

  it('shows a chosen status in its filter by its label, never as the raw value', async () => {
    routeState.set({ derivedExecutionStatus: 'PARTIAL_SUCCESS' })
    mount()
    await waitFor(() =>
      expect(apiMocks.getCanvasAdminTaskLogs).toHaveBeenLastCalledWith(
        expect.objectContaining({ derivedExecutionStatus: 'PARTIAL_SUCCESS' }),
        expect.any(AbortSignal)
      )
    )
    fireEvent.click(screen.getByRole('button', { name: /^Filters/ }))
    const status = screen.getByRole('combobox', { name: 'Execution status' })
    expect(status).toHaveTextContent('Partial success')
    expect(status).not.toHaveTextContent('PARTIAL_SUCCESS')
  })

  it('applies filters carried in the address and shows them as removable tags', async () => {
    const user = userEvent.setup()
    let releaseOptions!: () => void
    apiMocks.getCanvasTaskLogOptions.mockReturnValue(
      new Promise((resolve) => {
        releaseOptions = () =>
          resolve({
            models: [],
            credentialGroups: [
              { id: groupId, name: 'Default', providerName: 'HFSY API' },
              { id: otherGroupId, name: 'Default', providerName: 'DKL-image' },
            ],
          })
      })
    )
    routeState.set({
      derivedExecutionStatus: 'UNKNOWN',
      frozenResultsOnly: true,
      upstreamTask: 'absent',
      credentialGroupId: groupId,
    })
    mount()

    await waitFor(() =>
      expect(apiMocks.getCanvasAdminTaskLogs).toHaveBeenLastCalledWith(
        expect.objectContaining({
          derivedExecutionStatus: 'UNKNOWN',
          frozenResultsOnly: true,
          upstreamTask: 'absent',
          credentialGroupId: groupId,
        }),
        expect.any(AbortSignal)
      )
    )
    const tags = screen.getByRole('list', { name: 'Active filters' })
    // The group is named only once its options are there, never by its ID.
    expect(within(tags).getByText('API Key group: Loading')).toBeVisible()
    expect(tags).not.toHaveTextContent(groupId)
    releaseOptions()
    expect(
      await within(tags).findByText('API Key group: HFSY API · Default')
    ).toBeVisible()
    expect(
      within(tags).getByText('Execution status: Result pending confirmation')
    ).toBeVisible()
    expect(
      within(tags).getByText(
        'Has a provider task ID: Absent (cannot be queried)'
      )
    ).toBeVisible()
    // Released results are left out by a visible chip, not by the provider task ID filter.
    expect(
      within(tags).getByText('Result points: Still frozen only')
    ).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: /^Filters/ }))
    // A carried value inside "More conditions" opens it.
    expect(
      screen.getByRole('combobox', { name: 'API Key group' })
    ).toHaveTextContent('HFSY API · Default')
    expect(
      screen.getByRole('combobox', { name: 'Has a provider task ID' })
    ).toHaveTextContent('Absent (cannot be queried)')
    expect(
      screen.getByRole('combobox', { name: 'Result points' })
    ).toHaveTextContent('Still frozen only')
    expect(
      screen.getByRole('combobox', { name: 'Failure reason' })
    ).toBeInTheDocument()

    await user.click(
      within(tags).getByRole('button', {
        name: 'Remove filter API Key group: HFSY API · Default',
      })
    )
    expect(routeState.get()).toEqual({
      derivedExecutionStatus: 'UNKNOWN',
      frozenResultsOnly: true,
      upstreamTask: 'absent',
    })
    await user.click(
      within(tags).getByRole('button', {
        name: 'Remove filter Result points: Still frozen only',
      })
    )
    expect(routeState.get()).toEqual({
      derivedExecutionStatus: 'UNKNOWN',
      upstreamTask: 'absent',
    })
    await waitFor(() =>
      expect(apiMocks.getCanvasAdminTaskLogs).toHaveBeenLastCalledWith(
        expect.not.objectContaining({ credentialGroupId: groupId }),
        expect.any(AbortSignal)
      )
    )
  })

  it('filters to tasks waiting after a platform error, and clears it with the other linked filters', async () => {
    const user = userEvent.setup()
    routeState.set({
      platformIssue: 'present',
      unrecognizedStatus: 'present',
      from: '2026-10-04T12:00:00.000Z',
    })
    mount()
    await waitFor(() =>
      expect(apiMocks.getCanvasAdminTaskLogs).toHaveBeenLastCalledWith(
        expect.objectContaining({
          platformIssue: 'present',
          unrecognizedStatus: 'present',
        }),
        expect.any(AbortSignal)
      )
    )
    const tags = screen.getByRole('list', { name: 'Active filters' })
    expect(
      within(tags).getByRole('button', {
        name: 'Remove filter Waiting to retry after a platform error',
      })
    ).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(routeState.get()).not.toHaveProperty('platformIssue')
    expect(routeState.get()).not.toHaveProperty('unrecognizedStatus')
  })

  it('filters to tasks that received an unrecognized provider status, shown as a removable chip', async () => {
    const user = userEvent.setup()
    routeState.set({
      unrecognizedStatus: 'present',
      from: '2026-10-04T12:00:00.000Z',
    })
    mount()
    await waitFor(() =>
      expect(apiMocks.getCanvasAdminTaskLogs).toHaveBeenLastCalledWith(
        expect.objectContaining({
          unrecognizedStatus: 'present',
          from: '2026-10-04T12:00:00.000Z',
        }),
        expect.any(AbortSignal)
      )
    )
    const tags = screen.getByRole('list', { name: 'Active filters' })
    await user.click(
      within(tags).getByRole('button', {
        name: 'Remove filter Received an unrecognized provider status',
      })
    )
    expect(routeState.get()).not.toHaveProperty('unrecognizedStatus')
    await waitFor(() =>
      expect(apiMocks.getCanvasAdminTaskLogs).toHaveBeenLastCalledWith(
        expect.not.objectContaining({ unrecognizedStatus: 'present' }),
        expect.any(AbortSignal)
      )
    )
  })

  it('marks only the provider task ID a failed result was last submitted under', async () => {
    apiMocks.getCanvasAdminTaskLogs.mockResolvedValue({
      page: 1,
      pageSize: 20,
      total: 1,
      items: [
        {
          ...task,
          upstreamTasks: [
            {
              upstreamTaskId: 'fan-first',
              outputIndices: [0],
              latestOutputIndices: [],
            },
            // Result 2 was submitted again without receiving an ID, then failed: fan-second is no longer its latest.
            {
              upstreamTaskId: 'fan-second',
              outputIndices: [1],
              latestOutputIndices: [],
            },
            {
              upstreamTaskId: 'fan-first-again',
              outputIndices: [0],
              latestOutputIndices: [0],
            },
          ],
          outputSummaries: [
            {
              outputIndex: 0,
              executionStatus: 'CONFIRMED_FAILED',
              billingStatus: 'RELEASED_FAILED',
              quotedPoints: '6',
              completedAt: task.completedAt,
            },
            {
              outputIndex: 1,
              executionStatus: 'CONFIRMED_FAILED',
              billingStatus: 'RELEASED_FAILED',
              quotedPoints: '6',
              completedAt: task.completedAt,
            },
          ],
        },
      ],
    })
    mount()
    expect(await screen.findByText('fan-first-again')).toHaveClass(
      'text-destructive'
    )
    expect(screen.getByText('fan-first')).not.toHaveClass('text-destructive')
    expect(screen.getByText('fan-second')).not.toHaveClass('text-destructive')
  })

  it('offers results the provider did not return as a failure reason, and shows it by its label', async () => {
    routeState.set({ failureReason: 'PROVIDER_OUTPUT_MISSING' })
    mount()
    await waitFor(() =>
      expect(apiMocks.getCanvasAdminTaskLogs).toHaveBeenLastCalledWith(
        expect.objectContaining({ failureReason: 'PROVIDER_OUTPUT_MISSING' }),
        expect.any(AbortSignal)
      )
    )
    const tags = screen.getByRole('list', { name: 'Active filters' })
    expect(
      within(tags).getByText(
        'Failure reason: Provider returned fewer results than requested'
      )
    ).toBeVisible()
  })

  it('sends a failure reason and acceptance start from the address, and a typed provider task ID', async () => {
    routeState.set({
      failureReason: 'RETRY_EXHAUSTED',
      from: '2026-10-04T12:00:00.000Z',
    })
    mount()

    await waitFor(() =>
      expect(apiMocks.getCanvasAdminTaskLogs).toHaveBeenLastCalledWith(
        expect.objectContaining({
          failureReason: 'RETRY_EXHAUSTED',
          from: '2026-10-04T12:00:00.000Z',
        }),
        expect.any(AbortSignal)
      )
    )
    fireEvent.click(screen.getByRole('button', { name: /^Filters/ }))
    fireEvent.change(
      screen.getByRole('textbox', { name: 'Provider task ID' }),
      {
        target: { value: 'up-1' },
      }
    )
    await waitFor(() =>
      expect(apiMocks.getCanvasAdminTaskLogs).toHaveBeenLastCalledWith(
        expect.objectContaining({ upstreamTaskId: 'up-1' }),
        expect.any(AbortSignal)
      )
    )
    expect(screen.getByText('Provider task ID: up-1')).toBeVisible()
    expect(routeState.get()).not.toHaveProperty('upstreamTask')
  })
})
