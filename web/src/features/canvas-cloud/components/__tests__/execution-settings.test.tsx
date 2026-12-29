/*
Copyright (C) 2023-2026 QuantumNous
This program is free software under the GNU Affero General Public License version 3 or later.
*/
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18next from 'i18next'
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import en from '@/i18n/locales/en.json'
import fr from '@/i18n/locales/fr.json'
import zh from '@/i18n/locales/zh.json'

import {
  errorRuleJsonFieldReference,
  errorRuleJsonKeys,
} from '../../error-rule-json-reference'
import { executionWaitDurationParts } from '../ExecutionCapacityOverview'
import { ExecutionSettings } from '../ExecutionSettings'

const mocks = vi.hoisted(() => ({
  getCanvasExecutionOverview: vi.fn(),
  getCanvasExecutionCapacity: vi.fn(),
  getCanvasExecutionWaits: vi.fn(),
  getCanvasExecutionWaitDetail: vi.fn(),
  getCanvasCredentialGroupExecution: vi.fn(),
  publishCanvasExecutionPolicy: vi.fn(),
  previewCanvasExecutionError: vi.fn(),
  getCanvasExecutorDrain: vi.fn(),
  startCanvasExecutorDrain: vi.fn(),
  cancelCanvasExecutorDrain: vi.fn(),
}))
vi.mock('../../execution-api', () => ({
  getCanvasExecutionOverview: mocks.getCanvasExecutionOverview,
  getCanvasExecutionCapacity: mocks.getCanvasExecutionCapacity,
  getCanvasExecutionWaits: mocks.getCanvasExecutionWaits,
  getCanvasExecutionWaitDetail: mocks.getCanvasExecutionWaitDetail,
  getCanvasCredentialGroupExecution: mocks.getCanvasCredentialGroupExecution,
  publishCanvasExecutionPolicy: mocks.publishCanvasExecutionPolicy,
  previewCanvasExecutionError: mocks.previewCanvasExecutionError,
  getCanvasExecutorDrain: mocks.getCanvasExecutorDrain,
  startCanvasExecutorDrain: mocks.startCanvasExecutorDrain,
  cancelCanvasExecutorDrain: mocks.cancelCanvasExecutorDrain,
}))
vi.mock('@tanstack/react-router', () => ({
  Link: ({
    search,
    children,
  }: {
    search: Record<string, string>
    children: React.ReactNode
  }) => (
    <a
      href={`/canvas-cloud/task-logs?${new URLSearchParams(search).toString()}`}
    >
      {children}
    </a>
  ),
}))
vi.mock('@/features/system-settings/components/form-navigation-guard', () => ({
  FormNavigationGuard: (props: { when: boolean }) => (
    <div data-testid='navigation-guard' data-active={String(props.when)} />
  ),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const channelId = '85000000-0000-7000-8000-000000000001'
const providerId = '85000000-0000-7000-8000-000000000002'
const credentialGroupId = '85000000-0000-7000-8000-000000000003'
const capacityMeta = {
  page: 1,
  pageSize: 20,
  total: 1,
  providers: [{ id: 'provider-a', name: 'Provider A' }],
}
const systemRule = {
  id: 'system.http.429',
  version: 1,
  enabled: true,
  ruleType: 'HTTP_STATUS' as const,
  httpStatus: 429,
  conditions: [],
  category: 'PROVIDER_RATE_LIMITED' as const,
  clientMessages: Object.fromEntries(
    ['zhCN', 'en', 'fr', 'ru', 'ja', 'vi', 'zhTW'].map((locale) => [
      locale,
      'Please retry later.',
    ])
  ),
  adminNote: 'Default rate limit',
  source: 'SYSTEM' as const,
}

function mount(
  props: {
    view?: 'overview' | 'credentialGroup'
    credentialGroupId?: string
  } = {}
) {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false },
          },
        })
      }
    >
      <ExecutionSettings {...props} />
    </QueryClientProvider>
  )
}

beforeAll(async () => {
  await i18next.init({ lng: 'en', resources: { en, zhCN: zh, fr } })
})
beforeEach(async () => {
  await i18next.changeLanguage('en')
  vi.clearAllMocks()
  mocks.getCanvasExecutorDrain.mockResolvedValue({
    queueName: 'canvas-tasks',
    draining: false,
    drainId: null,
    startedAt: null,
    expiresAt: null,
    startedByPrincipalId: null,
    inFlight: { harmedByRestart: 0, continuingAfterRestart: 3 },
    serverTime: '2026-10-03T00:00:00.000Z',
  })
  mocks.getCanvasExecutionOverview.mockResolvedValue({
    global: {
      kind: 'GLOBAL_LIMITS',
      scopeKey: 'GLOBAL',
      version: 2,
      configured: {},
      effective: {
        instanceConcurrency: 16,
        queryReservedConcurrency: 4,
        userOutputLimit: 12,
        defaultPollIntervalMs: 20000,
        defaultDownloadRetryStatusCodes: [429, 500, 502, 503, 504],
      },
      inherited: [],
    },
    credentialGroups: [
      {
        id: '85000000-0000-7000-8000-000000000003',
        name: 'Primary',
        providerId,
      },
    ],
    instances: [
      {
        queueName: 'tasks',
        mode: 'MOCK',
        workerId: 'worker-1',
        status: 'RUNNING',
        credentialsConfigured: true,
        startedAt: null,
        heartbeatAt: '2026-09-06T00:00:00Z',
        leaseExpiresAt: '2999-09-06T00:01:00Z',
        stoppedAt: null,
        updatedAt: null,
        waitingArea: { count: 0, limit: 1000, nearlyFull: false },
        databaseCommunication: {
          status: 'NORMAL',
          failureStreak: 0,
          lastFailedAt: null,
        },
      },
      {
        queueName: 'canvas-tasks',
        mode: 'REAL',
        workerId: 'worker-2',
        status: 'RUNNING',
        credentialsConfigured: false,
        startedAt: null,
        heartbeatAt: '2026-09-06T00:00:00Z',
        leaseExpiresAt: '2999-09-06T00:01:00Z',
        stoppedAt: null,
        updatedAt: null,
        waitingArea: { count: 0, limit: 1000, nearlyFull: false },
        databaseCommunication: {
          status: 'NORMAL',
          failureStreak: 0,
          lastFailedAt: null,
        },
      },
      {
        queueName: 'canvas-tasks-priority',
        mode: 'REAL',
        workerId: 'worker-unknown-status',
        status: 'LEASE_ACTIVE_INTERNAL',
        credentialsConfigured: true,
        startedAt: null,
        heartbeatAt: '2026-09-06T00:00:00Z',
        leaseExpiresAt: '2999-09-06T00:01:00Z',
        stoppedAt: null,
        updatedAt: null,
        waitingArea: { count: 0, limit: 1000, nearlyFull: false },
        databaseCommunication: {
          status: 'NORMAL',
          failureStreak: 0,
          lastFailedAt: null,
        },
      },
      {
        queueName: 'tasks',
        mode: 'MOCK',
        workerId: 'worker-expired',
        status: 'RUNNING',
        credentialsConfigured: true,
        startedAt: null,
        heartbeatAt: '2026-09-05T00:00:00Z',
        leaseExpiresAt: '2026-09-05T00:01:00Z',
        stoppedAt: null,
        updatedAt: null,
        waitingArea: { count: 0, limit: 1000, nearlyFull: false },
        databaseCommunication: {
          status: 'NORMAL',
          failureStreak: 0,
          lastFailedAt: null,
        },
      },
      {
        queueName: 'tasks',
        mode: 'MOCK',
        workerId: 'worker-stopped',
        status: 'STOPPED',
        credentialsConfigured: true,
        startedAt: null,
        heartbeatAt: '2026-09-05T00:00:00Z',
        leaseExpiresAt: null,
        stoppedAt: '2026-09-05T00:01:00Z',
        updatedAt: null,
        waitingArea: { count: 0, limit: 1000, nearlyFull: false },
        databaseCommunication: {
          status: 'NORMAL',
          failureStreak: 0,
          lastFailedAt: null,
        },
      },
    ],
    attention: [],
    systemRecovery: {
      heartbeatMs: 10000,
      leaseMs: 60000,
      scanMs: 10000,
      defaultInstances: 4,
    },
  })
  mocks.getCanvasExecutionCapacity.mockResolvedValue({
    ...capacityMeta,
    total: 0,
    items: [],
  })
  mocks.getCanvasExecutionWaits.mockResolvedValue({
    page: 1,
    pageSize: 20,
    total: 0,
    items: [],
  })
  mocks.getCanvasExecutionWaitDetail.mockResolvedValue({})
  mocks.getCanvasCredentialGroupExecution.mockResolvedValue({
    global: {
      kind: 'GLOBAL_LIMITS',
      scopeKey: 'GLOBAL',
      version: 2,
      configured: {},
      effective: {
        instanceConcurrency: 16,
        queryReservedConcurrency: 4,
        userOutputLimit: 12,
        defaultPollIntervalMs: 20000,
        defaultDownloadRetryStatusCodes: [429, 500, 502, 503, 504],
      },
      inherited: [],
    },
    credentialGroupId,
    providerId,
    group: {
      kind: 'CREDENTIAL_GROUP_POLICY',
      scopeKey: credentialGroupId,
      version: null,
      configured: {},
      effective: {
        requestTimeoutMs: 0,
        syncRequestTimeoutMs: 600000,
        streamIdleTimeoutMs: 300000,
        pollIntervalMs: 15000,
        deadlineMs: 14400000,
        unknownReleaseMs: 600000,
        submitReserveMs: 600000,
        requestConcurrency: 16,
        asyncInFlightLimit: 30,
        downloadRetryStatusCodes: [429, 500, 502, 503, 504],
      },
      defaults: {
        requestTimeoutMs: 120000,
        syncRequestTimeoutMs: 600000,
        streamIdleTimeoutMs: 300000,
        pollIntervalMs: 20000,
        deadlineMs: 14400000,
        outputRetrievalDeadlineMs: 43200000,
        unknownReleaseMs: 600000,
        submitReserveMs: 600000,
        requestConcurrency: 16,
        asyncInFlightLimit: 30,
        downloadRetryStatusCodes: [429, 500, 502, 503, 504],
      },
      inherited: [],
    },
    errors: {
      kind: 'ERROR_MAPPING',
      scopeKey: providerId,
      version: null,
      configured: {},
      effective: {
        rules: [systemRule],
        showSafeErrorDetailsToCustomer: true,
      },
      inherited: [],
    },
    limits: {
      kind: 'CREDENTIAL_GROUP_LIMITS',
      scopeKey: credentialGroupId,
      version: null,
      configured: {},
      effective: { rules: [] },
      inherited: [],
    },
    models: [
      {
        id: '85000000-0000-7000-8000-000000000004',
        modelKey: 'canvas.image',
        effectiveDisplayName: 'Canvas Image',
        catalogDefaultName: 'Catalog Canvas Image',
        providerChannelId: channelId,
      },
      {
        id: '85000000-0000-7000-8000-000000000005',
        modelKey: 'canvas.video',
        effectiveDisplayName: 'Canvas Video',
        catalogDefaultName: 'Catalog Canvas Video',
        providerChannelId: channelId,
      },
      {
        id: '85000000-0000-7000-8000-000000000006',
        modelKey: 'canvas.audio',
        effectiveDisplayName: 'Canvas Audio',
        catalogDefaultName: 'Canvas Audio',
        providerChannelId: channelId,
      },
      {
        id: '85000000-0000-7000-8000-000000000007',
        modelKey: `canvas.${'k'.repeat(120)}`,
        effectiveDisplayName: 'D'.repeat(120),
        catalogDefaultName: 'Catalog long model',
        providerChannelId: channelId,
      },
    ],
  })
  mocks.publishCanvasExecutionPolicy.mockResolvedValue({})
  mocks.previewCanvasExecutionError.mockResolvedValue({
    facts: { httpStatus: 429, upstreamCode: 'RATE_LIMIT' },
    upstreamRequestId: null,
    upstreamRequestIdSource: null,
    upstreamTaskId: null,
    upstreamTaskIdSource: null,
    canvasErrorCode: null,
    upstreamErrorCode: 'RATE_LIMIT',
    errorCategory: 'PROVIDER_RATE_LIMITED',
    sanitizedResponse: { error: { code: 'RATE_LIMIT' } },
    customerSafeErrorDetail: 'UPSTREAM_ERROR_CODE_PRESENT',
    adminNote: null,
    match: {
      ruleId: systemRule.id,
      ruleVersion: 1,
      category: systemRule.category,
      clientMessage: 'Please retry later.',
      messageSource: 'SYSTEM_DEFAULT',
      clientHttpStatus: 429,
      executionDisposition: 'UNKNOWN',
      executionDispositionSource: 'SYSTEM',
    },
    customerView: { message: 'Please retry later.', upstreamReason: null },
  })
})
afterEach(() => vi.useRealTimers())

describe('execution settings', () => {
  it('keeps the capacity card usable when the independent execution overview fails', async () => {
    mocks.getCanvasExecutionOverview.mockRejectedValueOnce(
      new Error('overview unavailable')
    )
    mocks.getCanvasExecutionCapacity.mockResolvedValue({
      ...capacityMeta,
      items: [
        {
          credentialGroupId,
          providerName: 'Provider A',
          credentialGroupName: 'Primary',
          requestConcurrency: { used: 0, limit: 16 },
          asyncInFlight: { used: 0, limit: 30 },
          waitingTasks: 0,
          status: 'AVAILABLE',
          reasons: [],
        },
      ],
    })
    mount()
    expect(await screen.findByText('API Key group live capacity')).toBeVisible()
    await waitFor(() => expect(screen.getByText('Provider A')).toBeVisible())
    expect(screen.getByText('Available capacity')).toBeVisible()
    expect(
      screen.getByText(/even when the group has free capacity, a task may wait/)
    ).toBeVisible()
    expect(
      screen.queryByRole('button', { name: 'Collapse explanation' })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText('Task submission and execution limits')
    ).not.toBeInTheDocument()
  })

  it('distinguishes denied capacity access and retries', async () => {
    const user = userEvent.setup()
    mocks.getCanvasExecutionCapacity
      .mockRejectedValueOnce({ response: { status: 403 } })
      .mockResolvedValue({ ...capacityMeta, total: 0, items: [] })
    mount()
    expect(
      await screen.findByText(
        'You do not have permission to view execution capacity.'
      )
    ).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(
      await screen.findByText('No execution capacity records')
    ).toBeVisible()
  })

  it('reports an expired session while loading waiting tasks', async () => {
    const user = userEvent.setup()
    mocks.getCanvasExecutionCapacity.mockResolvedValue({
      ...capacityMeta,
      items: [
        {
          credentialGroupId,
          providerName: 'Provider A',
          credentialGroupName: 'Primary',
          requestConcurrency: { used: 1, limit: 16 },
          asyncInFlight: { used: 1, limit: 30 },
          waitingTasks: 1,
          status: 'AVAILABLE',
        },
      ],
    })
    mocks.getCanvasExecutionWaits.mockRejectedValue({
      response: { status: 401 },
    })
    mount()
    await waitFor(() => expect(screen.getByText('Primary')).toBeVisible())
    await user.click(screen.getByRole('button', { name: 'View waiting tasks' }))
    await waitFor(() =>
      expect(mocks.getCanvasExecutionWaits).toHaveBeenCalled()
    )
    expect(
      await screen.findByText('Your session has expired. Sign in again.')
    ).toBeVisible()
  })

  it('shows separate instance and group reasons without inferring instance usage from group counters', async () => {
    mocks.getCanvasExecutionCapacity.mockResolvedValue({
      ...capacityMeta,
      items: [
        {
          credentialGroupId,
          providerName: 'Provider A',
          credentialGroupName:
            'A very long credential group name that must remain readable on narrow screens',
          requestConcurrency: { used: 0, limit: 16 },
          asyncInFlight: { used: 30, limit: 30 },
          waitingTasks: 0,
          status: 'MULTIPLE_LIMITS',
          reasons: ['INSTANCE_CONCURRENCY_FULL', 'ASYNC_IN_FLIGHT_FULL'],
        },
      ],
    })
    mount()
    await waitFor(() =>
      expect(
        screen.getByText('Simultaneous tasks per instance full')
      ).toBeVisible()
    )
    expect(screen.getByText('In progress at provider full')).toBeVisible()
    expect(
      screen.queryByText('Multiple capacity limits reached')
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText('API Key group simultaneous requests full')
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'View waiting tasks' })
    ).not.toBeInTheDocument()
    expect(
      screen.getByText(/even when the group has free capacity, a task may wait/)
    ).toBeVisible()
    expect(
      screen.queryByRole('button', { name: 'Expand explanation' })
    ).not.toBeInTheDocument()
    expect(screen.getByText(/very long credential group name/)).toBeVisible()
  })

  it('uses the API reasons for each waiting task rather than copying all group reasons', async () => {
    const user = userEvent.setup()
    const wait = {
      taskId: 'wait-1',
      displayNameSnapshot: 'Canvas Image',
      effectiveDisplayName: 'Canvas Image',
      catalogDefaultName: 'Canvas Image',
      modelKey: 'canvas.image',
      upstreamModelId: null,
      waitingOutputs: 1,
      totalOutputs: 1,
      credentialGroupId,
      stage: 'SUBMIT',
      blockingStatus: 'GROUP_REQUEST_CONCURRENCY_FULL',
      observedValue: '16',
      limitValue: '16',
      requestState: 'NOT_SENT',
      startedAt: '2026-09-13T08:00:00Z',
      nextAttemptAt: '2026-09-14T08:05:00Z',
      updatedAt: '2026-09-13T08:01:00Z',
    }
    mocks.getCanvasExecutionCapacity.mockResolvedValue({
      ...capacityMeta,
      items: [
        {
          credentialGroupId,
          providerName: 'Provider A',
          credentialGroupName: 'Primary',
          requestConcurrency: { used: 16, limit: 16 },
          asyncInFlight: { used: 30, limit: 30 },
          waitingTasks: 1,
          unqueryableUnconfirmedTasks: 0,
          status: 'MULTIPLE_LIMITS',
          reasons: ['GROUP_REQUEST_CONCURRENCY_FULL', 'ASYNC_IN_FLIGHT_FULL'],
        },
      ],
    })
    mocks.getCanvasExecutionWaits.mockResolvedValue({
      page: 1,
      pageSize: 20,
      total: 1,
      items: [wait],
    })
    mount()
    await waitFor(() => expect(screen.getByText('Primary')).toBeVisible())
    await user.click(screen.getByRole('button', { name: 'View waiting tasks' }))
    const drawer = await screen.findByRole('dialog')
    expect(
      await within(drawer).findByText(
        'API Key group simultaneous requests full (16 / 16)'
      )
    ).toBeVisible()
    expect(drawer).not.toHaveTextContent('In progress at provider full')
  })

  it('shows safe wait facts in the drawer and closes it with Escape', async () => {
    const user = userEvent.setup()
    expect(
      executionWaitDurationParts(
        '2026-09-13T08:00:00Z',
        new Date('2026-09-13T08:12:00Z')
      )
    ).toEqual({ hours: 0, minutes: 12 })
    const wait = {
      taskId: '85000000-0000-7000-8000-000000000010',
      displayNameSnapshot: 'Canvas Image',
      effectiveDisplayName: 'Canvas Image',
      catalogDefaultName: 'Canvas Image',
      modelKey: 'canvas.image',
      upstreamModelId: null,
      waitingOutputs: 2,
      totalOutputs: 4,
      credentialGroupId,
      stage: 'SUBMIT',
      blockingStatus: 'ASYNC_IN_FLIGHT_FULL',
      observedValue: '30',
      limitValue: '30',
      requestState: 'NOT_SENT',
      startedAt: '2026-09-13T08:00:00Z',
      nextAttemptAt: '2026-09-14T08:05:00Z',
      updatedAt: '2026-09-13T08:01:00Z',
    }
    const uncertainWait = {
      ...wait,
      taskId: '85000000-0000-7000-8000-000000000012',
      displayNameSnapshot: 'Canvas Audio',
      effectiveDisplayName: 'Canvas Audio',
      catalogDefaultName: 'Canvas Audio',
      requestState: 'MAY_HAVE_BEEN_SENT',
    }
    mocks.getCanvasExecutionCapacity.mockResolvedValue({
      ...capacityMeta,
      items: [
        {
          credentialGroupId,
          providerName: 'HFSY API',
          credentialGroupName: 'Primary',
          requestConcurrency: { used: 0, limit: 16 },
          asyncInFlight: { used: 30, limit: 30 },
          waitingTasks: 2,
          unqueryableUnconfirmedTasks: 0,
          status: 'ASYNC_IN_FLIGHT_FULL',
        },
      ],
    })
    mocks.getCanvasExecutionWaits.mockResolvedValue({
      page: 1,
      pageSize: 20,
      total: 2,
      items: [wait, uncertainWait],
    })
    mocks.getCanvasExecutionWaitDetail.mockImplementation(async (taskId) => ({
      ...(taskId === uncertainWait.taskId ? uncertainWait : wait),
      positions: [
        { outputIndex: 0, state: 'RUNNING' },
        { outputIndex: 1, state: 'RUNNING' },
        { outputIndex: 2, state: 'WAITING' },
        { outputIndex: 3, state: 'WAITING' },
      ],
    }))
    mount()
    expect(await screen.findAllByText('HFSY API')).not.toHaveLength(0)
    expect(screen.queryByText('hfsyapi')).not.toBeInTheDocument()
    const trigger = screen.getAllByRole('button', {
      name: 'View waiting tasks',
    })[0]
    await user.click(trigger)
    const drawer = await screen.findByRole('dialog')
    expect(within(drawer).getByText('Waiting tasks · Primary')).toBeVisible()
    expect(await within(drawer).findAllByText('2 / 4')).toHaveLength(2)
    expect(drawer).not.toHaveTextContent('Not sent')
    await user.click(within(drawer).getByText('Canvas Image'))
    expect(await within(drawer).findByText('Not sent')).toBeVisible()
    expect(drawer).not.toHaveTextContent(
      /attempt count|policy version|worker id|credential id|reason code/i
    )
    await user.click(
      within(drawer).getAllByRole('button', { name: 'Details' })[0]
    )
    expect(await within(drawer).findByText('May have been sent')).toBeVisible()
    await user.keyboard('{Escape}')
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    )
  })

  it('explains instance concurrency as tasks being worked on, not tasks waiting for the API provider', async () => {
    mount()
    expect(
      await screen.findByText(
        /Tasks each executor instance works on at once; tasks waiting for the API provider to produce a result do not count/
      )
    ).toBeVisible()
    expect(
      screen.getByText(
        /Simultaneous tasks per instance is the number of tasks each executor instance works on at once/
      )
    ).toBeVisible()
    cleanup()
    await i18next.changeLanguage('zhCN')
    mount()
    expect(
      await screen.findByText(
        '每个执行实例同时在处理的任务数；在等 API 服务商出结果的任务不占用。同一数值也限制同时进行的服务商请求数，所有 API Key 组共用。'
      )
    ).toBeVisible()
  })

  it('shows effective global policy, recovery facts, and executor ownership', async () => {
    mount()
    const capacity = await screen.findByText('API Key group live capacity')
    const workers = await screen.findByText('Running workers')
    const recovery = screen.getByText('System recovery')
    const limits = screen.getByText('Task submission and execution limits')
    const drain = await screen.findByText('Pause intake')
    expect(
      drain.compareDocumentPosition(limits) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    for (const title of [limits, capacity, workers, recovery]) {
      expect(title.closest('[data-slot="card"]')).toHaveAttribute(
        'data-size',
        'default'
      )
    }
    expect(
      limits.compareDocumentPosition(capacity) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    expect(
      capacity.compareDocumentPosition(workers) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    expect(
      workers.compareDocumentPosition(recovery) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    const overviewLayout = limits.closest('.space-y-6')?.parentElement
    expect(overviewLayout).not.toBeNull()
    expect(overviewLayout).toContainElement(capacity)
    const workerSection = workers.closest('section')
    expect(workerSection).not.toBeNull()
    const workerTable = within(workerSection as HTMLElement)
    expect(workerTable.getAllByRole('columnheader')).toHaveLength(8)
    expect(
      workerTable.getByRole('columnheader', { name: 'Queue' })
    ).toBeVisible()
    expect(
      workerTable.getByRole('columnheader', { name: 'Latest check-in' })
    ).toBeVisible()
    expect(screen.getByText('3 workers')).toBeVisible()
    expect(i18next.t('1 worker')).toBe('1 worker')
    expect(screen.getByText('Mock mode')).toBeVisible()
    expect(screen.getAllByText('Real mode')).toHaveLength(2)
    expect(screen.getAllByText('Running')).toHaveLength(2)
    expect(screen.getByText('Unknown status')).toBeVisible()
    expect(screen.queryByText('MOCK')).not.toBeInTheDocument()
    expect(screen.queryByText('RUNNING')).not.toBeInTheDocument()
    expect(screen.queryByText('LEASE_ACTIVE_INTERNAL')).not.toBeInTheDocument()
    expect(screen.queryByText('worker-expired')).not.toBeInTheDocument()
    expect(screen.queryByText('worker-stopped')).not.toBeInTheDocument()
    // Running instances are identified by their worker ID, with their waiting area and database communication.
    expect(screen.getByText('worker-1')).toBeVisible()
    expect(screen.getByText('worker-2')).toBeVisible()
    expect(screen.getByText('worker-unknown-status')).toBeVisible()
    for (const name of [
      'Executor instance',
      'Tasks waiting for results',
      'Database communication',
    ]) {
      expect(workerTable.getByRole('columnheader', { name })).toBeVisible()
    }
    expect(workerTable.getAllByText('0 / 1000')).toHaveLength(3)
    expect(workerTable.getAllByText('Normal')).toHaveLength(3)
    const recoverySection = recovery.closest('section')
    expect(recoverySection).not.toBeNull()
    const recoveryFacts = within(recoverySection as HTMLElement)
    expect(
      recoveryFacts.getByText('Check-in interval (milliseconds)')
    ).toBeVisible()
    expect(
      recoveryFacts.getByText('Task hold validity (milliseconds)')
    ).toBeVisible()
    expect(
      recoveryFacts.getByText('New-task check interval (milliseconds)')
    ).toBeVisible()
    expect(recoveryFacts.getByText('Deployment target instances')).toBeVisible()
    expect(recoveryFacts.getAllByText('10000')).toHaveLength(2)
    expect(recoveryFacts.getByText('60000')).toBeVisible()
    expect(recoveryFacts.getByText('4')).toBeVisible()
    const globalForm = screen.getByRole('form', {
      name: 'Global execution limits',
    })
    const globalCard = globalForm.closest('[data-slot="card"]')
    expect(globalCard).not.toBeNull()
    expect(
      within(globalCard as HTMLElement)
        .getByText('Version 2')
        .closest('[data-slot="badge"]')
    ).toHaveAttribute('data-variant', 'secondary')
    const globalFields = globalForm.querySelector('.sm\\:grid-cols-2')
    expect(globalFields).toHaveClass(
      'sm:grid-cols-2',
      'lg:grid-cols-[repeat(3,minmax(10rem,14rem))]'
    )
    const capacityRegion = screen.getByRole('region', {
      name: 'API Key group live capacity',
    })
    // The table scrolls sideways and down inside its own bounded frame.
    expect(capacityRegion.querySelector('table')?.parentElement).toHaveClass(
      'overflow-auto'
    )
    const workerScroll = screen
      .getAllByRole('region', { name: 'Running workers' })
      .find((region) => region.tabIndex === 0)
    expect(
      workerScroll?.querySelector('[data-slot="table-container"]')
    ).toHaveClass('overflow-x-auto')
    expect(
      screen.getByLabelText('Simultaneous tasks per instance')
    ).toHaveValue(16)
    expect(screen.queryByText(/^v2$/)).not.toBeInTheDocument()
  })

  it('uses the running-worker table empty state', async () => {
    const overview = await mocks.getCanvasExecutionOverview()
    mocks.getCanvasExecutionOverview.mockResolvedValueOnce({
      ...overview,
      instances: [],
    })

    mount()

    const workerTitle = await screen.findByText('Running workers')
    const workerSection = workerTitle.closest('section')
    expect(workerSection).not.toBeNull()
    expect(
      within(workerSection as HTMLElement).getByText(
        'No running executor instances'
      )
    ).toBeVisible()
    expect(screen.getByText('0 workers')).toBeVisible()
  })

  it('renders the running-worker count from the active Chinese resources', async () => {
    const overview = await mocks.getCanvasExecutionOverview()
    mocks.getCanvasExecutionOverview.mockResolvedValueOnce({
      ...overview,
      instances: [
        ...overview.instances,
        {
          ...overview.instances[0],
          workerId: 'worker-4',
          queueName: 'canvas-tasks-low-priority',
        },
      ],
    })
    await i18next.changeLanguage('zhCN')

    mount()

    expect(await screen.findByText('4 个')).toBeVisible()
    expect(screen.queryByText('Running worker count')).not.toBeInTheDocument()
  })

  it('shows a localized scope instead of GLOBAL when restoring global defaults', async () => {
    await i18next.changeLanguage('zhCN')
    mount()

    fireEvent.click(await screen.findByRole('button', { name: '恢复默认' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('任务提交与执行限额')
    expect(dialog).not.toHaveTextContent('GLOBAL')
    expect(mocks.publishCanvasExecutionPolicy).not.toHaveBeenCalled()
  })

  it('requires confirmation before publishing global limits', async () => {
    mount()
    expect(screen.getByTestId('navigation-guard')).toHaveAttribute(
      'data-active',
      'false'
    )
    fireEvent.change(
      await screen.findByLabelText('Simultaneous tasks per instance'),
      {
        target: { value: '20' },
      }
    )
    expect(screen.getByTestId('navigation-guard')).toHaveAttribute(
      'data-active',
      'true'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Review publication' }))
    expect(mocks.publishCanvasExecutionPolicy).not.toHaveBeenCalled()
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('20')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Publish' }))
    await waitFor(() =>
      expect(mocks.publishCanvasExecutionPolicy.mock.calls[0]?.[0]).toEqual({
        kind: 'GLOBAL_LIMITS',
        scopeKey: 'GLOBAL',
        config: {
          instanceConcurrency: 20,
          queryReservedConcurrency: 4,
          userOutputLimit: 12,
          defaultPollIntervalMs: 20000,
          defaultDownloadRetryStatusCodes: [429, 500, 502, 503, 504],
        },
      })
    )
  })

  it('previews the edited error rule list without publishing it', async () => {
    mount({ view: 'credentialGroup', credentialGroupId })
    fireEvent.click(
      await screen.findByRole('button', { name: 'Test error mappings' })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Test' }))
    await waitFor(() =>
      expect(mocks.previewCanvasExecutionError).toHaveBeenCalledWith(
        expect.objectContaining({
          providerId,
          httpStatus: 200,
          locale: 'en',
          rules: [
            expect.objectContaining({
              id: systemRule.id,
              source: 'SYSTEM',
              ruleType: 'HTTP_STATUS',
            }),
          ],
        })
      )
    )
    expect(await screen.findByText('No cloud result yet')).toBeVisible()
    expect(screen.getByText('Points release in about 10 min')).toBeVisible()
    expect(screen.getByText(/\(in about 10 min\)$/)).toBeVisible()
    expect(
      screen.getByText('Calculated without a provider task ID')
    ).toBeVisible()
    expect(mocks.publishCanvasExecutionPolicy).not.toHaveBeenCalled()
  })

  it('runs a sample response immediately and shows both result panes', async () => {
    mocks.previewCanvasExecutionError.mockResolvedValueOnce({
      facts: { httpStatus: 500, upstreamCode: 'server_error' },
      upstreamRequestId: 'req-preview',
      upstreamRequestIdSource: 'body.request_id',
      upstreamTaskId: null,
      upstreamTaskIdSource: null,
      canvasErrorCode: null,
      upstreamErrorCode: 'server_error',
      errorCategory: 'PROVIDER_INTERNAL_ERROR',
      sanitizedResponse: { error: { code: 'server_error' } },
      customerSafeErrorDetail: 'UPSTREAM_ERROR_CODE_PRESENT',
      adminNote: null,
      match: {
        ruleId: systemRule.id,
        ruleVersion: 1,
        category: 'PROVIDER_INTERNAL_ERROR',
        clientMessage: 'Generation service is unavailable.',
        messageSource: 'SYSTEM_DEFAULT',
        clientHttpStatus: 500,
        executionDisposition: 'CONFIRMED_FAILED',
        executionDispositionSource: 'RULE',
      },
      customerView: {
        message: 'Generation service is unavailable.',
        upstreamReason: 'Server is overloaded',
      },
    })
    mount({ view: 'credentialGroup', credentialGroupId })
    fireEvent.click(
      await screen.findByRole('button', { name: 'Test error mappings' })
    )
    fireEvent.click(screen.getByRole('button', { name: '502 server_error' }))
    await waitFor(() =>
      expect(mocks.previewCanvasExecutionError).toHaveBeenCalledWith(
        expect.objectContaining({
          httpStatus: 502,
          showSafeErrorDetailsToCustomer: true,
        })
      )
    )
    expect(
      await screen.findByText('Cloud generation failed. Points released')
    ).toBeVisible()
    expect(screen.getByText('Set by this mapping')).toBeVisible()
    expect(screen.getByText('Released immediately')).toBeVisible()
    expect(screen.getByText('server_error')).toBeVisible()
    expect(screen.getByText(/"code": "server_error"/)).toBeVisible()
    expect(screen.getByText('Generation service is unavailable.')).toBeVisible()
    expect(
      screen.getByText('Provider reason: Server is overloaded')
    ).toBeVisible()
    expect(
      screen.queryByText('The upstream service returned an error code.')
    ).not.toBeInTheDocument()
    expect(screen.queryByText('Recognition')).not.toBeInTheDocument()
  })

  it('uses the mapped failure message when an upstream 401 hides safe details', async () => {
    mocks.previewCanvasExecutionError.mockResolvedValueOnce({
      facts: { httpStatus: 401, upstreamCode: 'invalid_key' },
      upstreamRequestId: null,
      upstreamRequestIdSource: null,
      upstreamTaskId: null,
      upstreamTaskIdSource: null,
      canvasErrorCode: null,
      upstreamErrorCode: 'invalid_key',
      errorCategory: 'PROVIDER_AUTH_FAILED',
      sanitizedResponse: { error: { code: 'invalid_key' } },
      customerSafeErrorDetail: 'UPSTREAM_ERROR_CODE_PRESENT',
      adminNote: null,
      match: {
        ruleId: systemRule.id,
        ruleVersion: 1,
        category: 'PROVIDER_AUTH_FAILED',
        clientMessage: 'Generation service is unavailable.',
        messageSource: 'SYSTEM_DEFAULT',
        clientHttpStatus: 401,
        executionDisposition: 'CONFIRMED_FAILED',
        executionDispositionSource: 'SYSTEM',
      },
      customerView: {
        message: 'Generation service is unavailable.',
        upstreamReason: null,
      },
    })
    mount({ view: 'credentialGroup', credentialGroupId })
    fireEvent.click(
      await screen.findByRole('button', { name: 'Test error mappings' })
    )
    fireEvent.change(screen.getByLabelText('Provider HTTP status'), {
      target: { value: '401' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Test' }))

    // Without a provider reason the node line shows the message, so it appears twice.
    expect(
      await screen.findAllByText('Generation service is unavailable.')
    ).toHaveLength(2)
    expect(
      screen.getByText(
        'System rule: a 4xx response means the API provider rejected the request'
      )
    ).toBeVisible()
    expect(screen.queryByText(/^Upstream reason:/)).not.toBeInTheDocument()
  })

  it('previews a 2xx response as a failed task by default and as a contract mismatch on request', async () => {
    mount({ view: 'credentialGroup', credentialGroupId })
    fireEvent.click(
      await screen.findByRole('button', { name: 'Test error mappings' })
    )
    fireEvent.change(screen.getByLabelText('Provider HTTP status'), {
      target: { value: '200' },
    })
    const kind = screen.getByLabelText('This 2xx response is')
    expect(kind).toHaveValue('FAILED_TASK')
    fireEvent.click(screen.getByRole('button', { name: 'Test' }))
    await waitFor(() =>
      expect(mocks.previewCanvasExecutionError).toHaveBeenLastCalledWith(
        expect.objectContaining({
          httpStatus: 200,
          responseKind: 'FAILED_TASK',
        })
      )
    )
    fireEvent.change(kind, { target: { value: 'SCHEMA_MISMATCH' } })
    fireEvent.click(screen.getByRole('button', { name: 'Test' }))
    await waitFor(() =>
      expect(mocks.previewCanvasExecutionError).toHaveBeenLastCalledWith(
        expect.objectContaining({
          httpStatus: 200,
          responseKind: 'SCHEMA_MISMATCH',
        })
      )
    )
    fireEvent.change(screen.getByLabelText('Provider HTTP status'), {
      target: { value: '400' },
    })
    expect(
      screen.queryByLabelText('This 2xx response is')
    ).not.toBeInTheDocument()
  })

  it('turns a system disposition edit into an override and keeps invalid JSON out of the form', async () => {
    mount({ view: 'credentialGroup', credentialGroupId })
    fireEvent.click(
      await screen.findByRole('button', { name: 'View / modify' })
    )
    fireEvent.click(
      within(screen.getByRole('group', { name: 'HTTP 429' })).getByRole(
        'button',
        { name: 'Edit' }
      )
    )
    fireEvent.change(screen.getByLabelText('Task result'), {
      target: { value: 'CONFIRMED_FAILED' },
    })
    expect(
      screen.getByText(/This marks every HTTP 429 response as failed/)
    ).toBeVisible()
    fireEvent.click(
      screen.getByRole('button', { name: '{ } View / edit JSON' })
    )
    const json = screen.getByRole('textbox', { name: 'Error mapping JSON' })
    const parsed = JSON.parse((json as HTMLTextAreaElement).value)
    expect(parsed).not.toHaveProperty('id')
    expect(screen.getByText(systemRule.id)).toBeVisible()
    fireEvent.change(json, {
      target: { value: JSON.stringify({ ...parsed, ruleType: 'JSON' }) },
    })
    expect(screen.getByText('JSON not applied')).toBeVisible()
    expect(screen.getByLabelText('Task result')).toHaveValue('CONFIRMED_FAILED')
    fireEvent.change(json, {
      target: {
        value: JSON.stringify({
          ...parsed,
          category: 'PROVIDER_INTERNAL_ERROR',
          executionDisposition: 'CONFIRMED_FAILED',
        }),
      },
    })
    expect(
      screen.getByText('✓ Validation passed and synced with the form.')
    ).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    fireEvent.click(
      within(screen.getByRole('form', { name: 'Error mappings' })).getByRole(
        'button',
        { name: 'Publish' }
      )
    )
    const confirm = await screen.findByRole('alertdialog')
    expect(confirm).toHaveTextContent(
      '1 mappings will mark tasks failed and release frozen points immediately.'
    )
    fireEvent.click(
      within(confirm).getByText(
        'I confirm the rationale comes from the API provider contract or verified evidence.'
      )
    )
    fireEvent.click(within(confirm).getByRole('button', { name: 'Publish' }))
    await waitFor(() =>
      expect(mocks.publishCanvasExecutionPolicy.mock.calls[0]?.[0]).toEqual(
        expect.objectContaining({
          config: expect.objectContaining({
            rules: [
              expect.objectContaining({
                id: systemRule.id,
                source: 'OVERRIDE',
                category: 'PROVIDER_INTERNAL_ERROR',
                executionDisposition: 'CONFIRMED_FAILED',
                httpStatus: 429,
              }),
            ],
          }),
        })
      )
    )
  })

  it('validates administrator notes at the 2048-byte boundary', async () => {
    mount({ view: 'credentialGroup', credentialGroupId })
    fireEvent.click(
      await screen.findByRole('button', { name: 'View / modify' })
    )
    const editRow = () =>
      fireEvent.click(
        within(screen.getByRole('group', { name: 'HTTP 429' })).getByRole(
          'button',
          { name: 'Edit' }
        )
      )
    editRow()
    expect(screen.queryByLabelText(/^Rationale/)).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Task result'), {
      target: { value: 'UNKNOWN' },
    })
    fireEvent.change(screen.getByLabelText(/^Rationale/), {
      target: { value: 'a'.repeat(2048) },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    editRow()
    fireEvent.change(screen.getByLabelText(/^Rationale/), {
      target: { value: '界'.repeat(683) },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(
      await screen.findByText('Administrator note must not exceed 2048 bytes')
    ).toBeVisible()
    expect(screen.getByRole('dialog')).toBeVisible()
  })

  it('documents every editable ErrorRule field in the JSON field reference', () => {
    const topLevel = errorRuleJsonFieldReference
      .map(([field]) => field)
      .filter((field) => !field.includes('['))
    expect(topLevel).toEqual([...errorRuleJsonKeys])
  })

  it('keeps JSON that fails a business rule out of the form', async () => {
    mount({ view: 'credentialGroup', credentialGroupId })
    fireEvent.click(await screen.findByRole('button', { name: 'Add mapping' }))
    fireEvent.click(
      screen.getByRole('button', { name: '{ } View / edit JSON' })
    )
    const json = screen.getByRole('textbox', { name: 'Error mapping JSON' })
    const parsed = JSON.parse((json as HTMLTextAreaElement).value)
    fireEvent.change(json, {
      target: {
        value: JSON.stringify({
          ...parsed,
          ruleType: 'HTTP_STATUS',
          httpStatus: 429,
          conditions: [],
          category: 'PROVIDER_RATE_LIMITED',
        }),
      },
    })
    expect(screen.getByText('Validation failed')).toBeVisible()
    expect(screen.getByLabelText(/^HTTP status/)).toHaveValue('')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('dialog')).toBeVisible()
  })

  it('returns focus to the row action after saving a mapping', async () => {
    mount({ view: 'credentialGroup', credentialGroupId })
    fireEvent.click(
      await screen.findByRole('button', { name: 'View / modify' })
    )
    const edit = within(
      screen.getByRole('group', { name: 'HTTP 429' })
    ).getByRole('button', { name: 'Edit' })
    edit.focus()
    fireEvent.click(edit)
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(edit).toHaveFocus())
  })

  it('asks before discarding unsaved mapping edits', async () => {
    mount({ view: 'credentialGroup', credentialGroupId })
    fireEvent.click(await screen.findByRole('button', { name: 'Add mapping' }))
    fireEvent.change(screen.getByLabelText('JSON field path'), {
      target: { value: 'error.code' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    const confirm = await screen.findByRole('alertdialog')
    expect(confirm).toHaveTextContent('Discard unsaved changes?')
    fireEvent.click(
      within(confirm).getByRole('button', { name: 'Keep editing' })
    )
    expect(screen.getByLabelText('JSON field path')).toHaveValue('error.code')
  })

  it('shows the execution-policy field explanations beside their inputs', async () => {
    mount({ view: 'credentialGroup', credentialGroupId })
    await screen.findByText('API Key group execution policy')
    expect(
      screen.getByText(
        'Set timeouts and base capacity for this group. Additional limits below apply by target. Error mappings are shared by the API provider.'
      )
    ).toBeVisible()

    const explanations = [
      [
        'Request timeout (milliseconds)',
        'The maximum wait for one request (a submission, a query and the like) to an asynchronous interface. A result download waits this long only for the provider to start answering; while it transfers, the stream no-data timeout applies.',
      ],
      [
        'Synchronous interface wait (milliseconds)',
        'A synchronous interface answers only after the whole generation: the maximum wait for that request. A result download waits this long only for the provider to start answering; while it transfers, the stream no-data timeout applies. That is 10 minutes.',
      ],
      [
        'Stream no-data timeout (milliseconds)',
        'The maximum time a streaming response or a result download may go without new data. That is 5 minutes.',
      ],
      [
        'Poll interval (milliseconds)',
        'How often to query the provider for the result; this does not control client refresh. Leave empty to use the default.',
      ],
      [
        'Maximum processing time (milliseconds)',
        'Measured from task acceptance; after it the system stops submitting to or querying the provider and releases still-frozen points as a timeout. That is 4 hours.',
      ],
      [
        'Refund wait when the result cannot be queried (milliseconds)',
        'When the result cannot be confirmed and there is no provider task ID, frozen points are released after this wait. That is 10 minutes.',
      ],
      [
        'Simultaneous requests',
        'Simultaneous provider requests across all instances for this API Key group; full capacity queues admitted tasks.',
      ],
      [
        'In progress at provider limit',
        'Tasks of this group in progress at the provider; full capacity queues new asynchronous submissions. Result queries do not use this allowance.',
      ],
    ]
    for (const [label, description] of explanations) {
      expect(screen.getByLabelText(label)).toHaveAccessibleDescription(
        description
      )
    }
    expect(mocks.publishCanvasExecutionPolicy).not.toHaveBeenCalled()
  })

  it('converts an edited millisecond value as it is typed and limits the wait shown to the deadline', async () => {
    mount({ view: 'credentialGroup', credentialGroupId })
    const wait = await screen.findByLabelText(
      'Refund wait when the result cannot be queried (milliseconds)'
    )
    fireEvent.change(wait, { target: { value: '90000' } })
    expect(wait).toHaveAccessibleDescription(
      'When the result cannot be confirmed and there is no provider task ID, frozen points are released after this wait. That is about 1.5 minutes.'
    )
    fireEvent.change(wait, { target: { value: '18000000' } })
    expect(wait).toHaveAccessibleDescription(
      'When the result cannot be confirmed and there is no provider task ID, frozen points are released after this wait. That is 5 hours. Currently within 4 hours after acceptance (limited by the maximum processing time).'
    )
    fireEvent.change(wait, { target: { value: '' } })
    expect(wait).toHaveAccessibleDescription(
      'When the result cannot be confirmed and there is no provider task ID, frozen points are released after this wait.'
    )
  })

  it('writes the converted duration with the decimal separator of the language', async () => {
    await i18next.changeLanguage('fr')
    mount({ view: 'credentialGroup', credentialGroupId })
    const wait = await screen.findByRole('spinbutton', {
      name: i18next.t('Unknown result release wait (milliseconds)'),
    })
    fireEvent.change(wait, { target: { value: '90000' } })
    expect(wait).toHaveAccessibleDescription(/Soit environ 1,5 minutes\.$/)
  })

  it('shows the execution-policy explanations in Chinese', async () => {
    await i18next.changeLanguage('zhCN')
    mount({ view: 'credentialGroup', credentialGroupId })
    await screen.findByText('API Key 组执行策略')
    expect(
      screen.getByText(
        '设置本组超时与基础容量；下方附加限额按对象叠加生效。错误映射由 API 服务商共用。'
      )
    ).toBeVisible()
    expect(
      screen.getByLabelText('请求超时（毫秒）')
    ).toHaveAccessibleDescription(
      '异步接口单次请求（提交、查询等）的最长等待时间。下载结果时只限制等到服务商开始返回的时间，传输中按“流式无数据超时”判断。'
    )
    expect(
      screen.getByLabelText('同步接口等待时间（毫秒）')
    ).toHaveAccessibleDescription(
      '同步接口要等整个生成完成才返回：这次请求的最长等待时间。下载结果时只限制等到服务商开始返回的时间，传输中按“流式无数据超时”判断。即 10 分钟。'
    )
    expect(
      screen.getByLabelText('最长处理时间（毫秒）')
    ).toHaveAccessibleDescription(
      '从任务受理起计算；超过后不再提交或查询服务商，仍冻结的积分按超时释放。即 4 小时。'
    )
    expect(
      screen.getByLabelText('无法查询时的退积分等待（毫秒）')
    ).toHaveAccessibleDescription(
      '结果无法确认且没有服务商任务编号时，等待这段时间后释放冻结积分。即 10 分钟。'
    )
  })

  it.each(['zhCN', 'zhTW'] as const)(
    'previews and edits customer messages in the %s interface language',
    async (language) => {
      await i18next.changeLanguage(language)
      mount({ view: 'credentialGroup', credentialGroupId })
      fireEvent.click(
        await screen.findByRole('button', {
          name: i18next.t('Test error mappings'),
        })
      )
      fireEvent.click(
        screen.getByRole('button', { name: 'New API 503 model_not_found' })
      )
      await waitFor(() =>
        expect(mocks.previewCanvasExecutionError).toHaveBeenLastCalledWith(
          expect.objectContaining({ locale: language })
        )
      )
      fireEvent.click(
        screen.getByRole('button', { name: i18next.t('Add mapping') })
      )
      const dialog = screen.getByRole('dialog')
      fireEvent.change(
        within(dialog).getByLabelText(i18next.t('Customer message')),
        { target: { value: '请更换提示词' } }
      )
      fireEvent.click(
        within(dialog).getByRole('button', {
          name: i18next.t('{ } View / edit JSON'),
        })
      )
      const json = within(dialog).getByRole('textbox', {
        name: i18next.t('Error mapping JSON'),
      })
      expect(
        JSON.parse((json as HTMLTextAreaElement).value).clientMessages
      ).toEqual({ [language]: '请更换提示词' })
    }
  )

  it('marks a test result stale after the mappings or inputs change', async () => {
    mount({ view: 'credentialGroup', credentialGroupId })
    fireEvent.click(
      await screen.findByRole('button', { name: 'Test error mappings' })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Test' }))
    expect(await screen.findByText('No cloud result yet')).toBeVisible()
    expect(
      screen.queryByText(
        'Mappings changed; the result may be out of date. Test again.'
      )
    ).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Provider HTTP status'), {
      target: { value: '503' },
    })
    expect(
      screen.getByText(
        'Mappings changed; the result may be out of date. Test again.'
      )
    ).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Test' }))
    await waitFor(() =>
      expect(mocks.previewCanvasExecutionError).toHaveBeenLastCalledWith(
        expect.objectContaining({ httpStatus: 503 })
      )
    )
    await waitFor(() =>
      expect(
        screen.queryByText(
          'Mappings changed; the result may be out of date. Test again.'
        )
      ).not.toBeInTheDocument()
    )
  })

  it('allows Provider-level error simulation when no model is bound', async () => {
    const data = await mocks.getCanvasCredentialGroupExecution()
    mocks.getCanvasCredentialGroupExecution.mockClear()
    mocks.getCanvasCredentialGroupExecution.mockResolvedValueOnce({
      ...data,
      models: [],
    })
    mount({ view: 'credentialGroup', credentialGroupId })

    fireEvent.click(
      await screen.findByRole('button', { name: 'Test error mappings' })
    )
    const run = screen.getByRole('button', { name: 'Test' })
    expect(run).toBeEnabled()
    fireEvent.click(run)
    await waitFor(() =>
      expect(mocks.previewCanvasExecutionError).toHaveBeenCalledWith(
        expect.objectContaining({ providerId })
      )
    )
  })

  it('defaults the Provider safe detail setting to enabled and publishes a reviewed disable', async () => {
    mount({ view: 'credentialGroup', credentialGroupId })

    const toggle = await screen.findByRole('checkbox', {
      name: 'Show the provider reason to customers',
    })
    expect(toggle).toBeChecked()
    expect(
      screen.queryByRole('button', { name: 'Publish' })
    ).not.toBeInTheDocument()
    fireEvent.click(toggle)
    expect(toggle).not.toBeChecked()
    expect(screen.getByTestId('navigation-guard')).toHaveAttribute(
      'data-active',
      'true'
    )

    const errorForm = screen.getByRole('form', { name: 'Error mappings' })
    expect(within(errorForm).getByText('1 unpublished changes')).toBeVisible()
    fireEvent.click(within(errorForm).getByRole('button', { name: 'Publish' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent(
      'Show the provider reason to customers: Disabled'
    )
    fireEvent.click(within(dialog).getByRole('button', { name: 'Publish' }))

    await waitFor(() =>
      expect(mocks.publishCanvasExecutionPolicy.mock.calls[0]?.[0]).toEqual({
        kind: 'ERROR_MAPPING',
        scopeKey: providerId,
        config: { rules: [], showSafeErrorDetailsToCustomer: false },
      })
    )
  })

  it('prefills the HTTP 200 example inside the add dialog with a condition that matches the reported response', async () => {
    mount({ view: 'credentialGroup', credentialGroupId })
    fireEvent.click(await screen.findByRole('button', { name: 'Add mapping' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'HTTP 200 without task ID' })
    )
    expect(within(dialog).getByLabelText('JSON field path')).toHaveValue(
      'success'
    )
    expect(within(dialog).getByLabelText('Match value')).toHaveValue('false')
    expect(within(dialog).getByText('What happened')).toBeVisible()
    expect(within(dialog).getByText('Caution')).toBeVisible()
  })

  it('lists conditional mappings before the collapsed system defaults and counts unpublished changes', async () => {
    mount({ view: 'credentialGroup', credentialGroupId })
    const toggle = await screen.findByRole('button', { name: 'View / modify' })
    expect(screen.getByText('System defaults handle HTTP 429')).toBeVisible()
    expect(screen.getByText('No custom mappings yet.')).toBeVisible()
    expect(screen.queryByText(/unpublished changes/)).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Add mapping' }))
    fireEvent.click(
      screen.getByRole('button', { name: 'HTTP 502 + server_error' })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    const form = screen.getByRole('form', { name: 'Error mappings' })
    const conditional = within(form).getByRole('group', {
      name: 'HTTP 502 and error.code = "server_error"',
    })
    expect(
      conditional.compareDocumentPosition(toggle) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    expect(
      within(conditional).getByText('Takes priority over system HTTP 502')
    ).toBeVisible()
    expect(within(conditional).getByText('Mark failed')).toBeVisible()
    expect(within(form).getByText('1 unpublished changes')).toBeVisible()
    expect(
      within(form).getAllByRole('img', { name: 'Unpublished' })
    ).toHaveLength(1)

    fireEvent.click(within(form).getByRole('button', { name: 'Discard' }))
    expect(
      within(form).queryByRole('group', { name: /HTTP 502 and error.code/ })
    ).not.toBeInTheDocument()
    expect(
      within(form).queryByText(/unpublished changes/)
    ).not.toBeInTheDocument()
  })

  it('restores an overridden system rule so publishing removes the override', async () => {
    const data = await mocks.getCanvasCredentialGroupExecution()
    mocks.getCanvasCredentialGroupExecution.mockClear()
    const override = {
      ...systemRule,
      source: 'OVERRIDE',
      executionDisposition: 'UNKNOWN',
      adminNote: 'Provider asked us to wait',
    }
    mocks.getCanvasCredentialGroupExecution.mockResolvedValueOnce({
      ...data,
      errors: {
        ...data.errors,
        configured: { rules: [override] },
        effective: { ...data.errors.effective, rules: [override] },
      },
    })
    mount({ view: 'credentialGroup', credentialGroupId })
    const form = await screen.findByRole('form', { name: 'Error mappings' })
    const row = await within(form).findByRole('group', { name: 'HTTP 429' })
    expect(within(row).getByText('Keep pending confirmation')).toBeVisible()
    fireEvent.click(within(row).getByRole('button', { name: 'Restore' }))
    expect(within(form).getByText('1 unpublished changes')).toBeVisible()
    fireEvent.click(within(form).getByRole('button', { name: 'Publish' }))
    const confirm = await screen.findByRole('alertdialog')
    fireEvent.click(within(confirm).getByRole('button', { name: 'Publish' }))
    await waitFor(() =>
      expect(mocks.publishCanvasExecutionPolicy.mock.calls[0]?.[0]).toEqual({
        kind: 'ERROR_MAPPING',
        scopeKey: providerId,
        config: { rules: [], showSafeErrorDetailsToCustomer: true },
      })
    )
  })

  it('shows a previously disabled Provider safe detail setting as unchecked', async () => {
    const data = await mocks.getCanvasCredentialGroupExecution()
    mocks.getCanvasCredentialGroupExecution.mockClear()
    mocks.getCanvasCredentialGroupExecution.mockResolvedValueOnce({
      ...data,
      errors: {
        ...data.errors,
        configured: { showSafeErrorDetailsToCustomer: false },
        effective: {
          ...data.errors.effective,
          showSafeErrorDetailsToCustomer: false,
        },
      },
    })

    mount({ view: 'credentialGroup', credentialGroupId })

    expect(
      await screen.findByRole('checkbox', {
        name: 'Show the provider reason to customers',
      })
    ).not.toBeChecked()
    expect(screen.getByTestId('navigation-guard')).toHaveAttribute(
      'data-active',
      'false'
    )
  })

  it('keeps internal rule IDs out of the form and reviews readable mapping changes', async () => {
    mount({ view: 'credentialGroup', credentialGroupId })

    expect(screen.queryByText(systemRule.id)).not.toBeInTheDocument()
    fireEvent.click(
      await screen.findByRole('button', { name: 'View / modify' })
    )
    fireEvent.click(
      within(screen.getByRole('group', { name: 'HTTP 429' })).getByRole(
        'button',
        { name: 'Edit' }
      )
    )
    expect(screen.queryByText(systemRule.id)).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Mapping type')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    fireEvent.click(screen.getByRole('button', { name: 'Add mapping' }))
    expect(
      within(screen.getByRole('dialog')).getByRole('heading', {
        name: 'Add mapping',
      })
    ).toBeVisible()
    fireEvent.change(screen.getByLabelText('JSON field path'), {
      target: { value: 'error.code' },
    })
    fireEvent.change(screen.getByLabelText('Match value'), {
      target: { value: 'RATE_LIMIT' },
    })
    fireEvent.change(screen.getByLabelText(/^Customer message/), {
      target: { value: 'Please wait and retry.' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    const errorForm = screen.getByRole('form', { name: 'Error mappings' })
    fireEvent.click(within(errorForm).getByRole('button', { name: 'Publish' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('error.code = "RATE_LIMIT"')
    expect(dialog).not.toHaveTextContent('custom.error.')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Publish' }))

    await waitFor(() => {
      const input = mocks.publishCanvasExecutionPolicy.mock.calls[0]?.[0]
      expect(input).toMatchObject({
        kind: 'ERROR_MAPPING',
        scopeKey: providerId,
        config: {
          rules: [
            {
              id: expect.stringMatching(/^custom\.error\./),
              source: 'CUSTOM',
              ruleType: 'JSON',
              httpStatus: null,
              conditions: [
                {
                  path: 'error.code',
                  operator: 'EQUALS',
                  valueType: 'STRING',
                  value: 'RATE_LIMIT',
                },
              ],
              clientMessages: { en: 'Please wait and retry.' },
            },
          ],
        },
      })
    })
  })

  it('explains the match order in the card description', async () => {
    mount({ view: 'credentialGroup', credentialGroupId })
    const errorForm = await screen.findByRole('form', {
      name: 'Error mappings',
    })
    expect(
      within(errorForm).getByText(
        'Mappings match from top to bottom, and matching stops at the first hit. All conditions must be met; add another mapping for alternatives. If unsure, start from an example in “Add mapping”.'
      )
    ).toBeVisible()
  })

  it('lists the New API row between custom mappings and status defaults and expands both downward', async () => {
    const data = await mocks.getCanvasCredentialGroupExecution()
    mocks.getCanvasCredentialGroupExecution.mockClear()
    const override = {
      ...systemRule,
      source: 'OVERRIDE',
      executionDisposition: 'UNKNOWN',
    }
    mocks.getCanvasCredentialGroupExecution.mockResolvedValueOnce({
      ...data,
      errors: {
        ...data.errors,
        configured: { rules: [override] },
        effective: { ...data.errors.effective, rules: [override] },
      },
    })
    mount({ view: 'credentialGroup', credentialGroupId })
    const form = await screen.findByRole('form', { name: 'Error mappings' })
    const follows = (first: Node, second: Node) =>
      Boolean(
        first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING
      )
    const customEmpty = within(form).getByText('No custom mappings yet.')
    const newApiSummary = within(form).getByText(
      'System defaults handle New API error codes: always mark failed; New API’s own errors are not shown to customers as raw text, except the reason a request was refused (invalid_request).'
    )
    const statusSummary = within(form).getByText(
      /System defaults handle HTTP 429 \(1 modified shown below\)/
    )
    const modifiedRow = within(form).getByRole('group', { name: 'HTTP 429' })
    expect(follows(customEmpty, newApiSummary)).toBe(true)
    expect(follows(newApiSummary, statusSummary)).toBe(true)
    expect(follows(statusSummary, modifiedRow)).toBe(true)

    const newApiToggle = within(form).getByRole('button', { name: 'View' })
    expect(newApiToggle).toHaveAttribute('aria-expanded', 'false')
    expect(within(form).queryByText('model_not_found')).not.toBeInTheDocument()
    fireEvent.click(newApiToggle)
    expect(within(form).getByRole('button', { name: 'Hide' })).toHaveAttribute(
      'aria-expanded',
      'true'
    )
    const table = within(form).getByRole('table')
    expect(follows(newApiSummary, table)).toBe(true)
    expect(follows(table, statusSummary)).toBe(true)
    expect(within(table).getAllByRole('row')).toHaveLength(13)
    const refused = within(table).getByText('Request refused').closest('tr')
    expect(refused).toHaveTextContent('invalid_request')
    expect(refused).toHaveTextContent(
      "This request doesn't meet the model's requirements."
    )
    expect(
      within(table).getByText('Relay model or channel misconfigured')
    ).toBeVisible()
    expect(within(table).getByText('model_not_found')).toBeVisible()
    expect(within(table).getByText('(no error code) HTTP 401')).toBeVisible()
    const promptBlocked = within(table)
      .getByText('Prompt blocked')
      .closest('tr')
    expect(promptBlocked).toHaveTextContent('Customer-caused')
    expect(promptBlocked).toHaveTextContent(
      "This request doesn't meet the model's requirements."
    )
    expect(
      within(table).getByText('Provider errors forwarded by New API')
    ).toBeVisible()
    expect(within(table).getByText('fail_to_fetch_task')).toBeVisible()
    expect(
      within(table).getAllByText(
        "This model can't be used right now. Try another model, or contact an administrator."
      ).length
    ).toBeGreaterThan(0)
    expect(table.textContent).not.toMatch(/\b(A1|A2|M[1-4])\b/)
    expect(within(table).queryByRole('button')).not.toBeInTheDocument()
    expect(
      within(form).getByText(
        'Unlisted New API own error codes: marked failed, raw text not shown, category by status code. Only submission errors are handled.'
      )
    ).toBeVisible()

    fireEvent.click(within(form).getByRole('button', { name: 'View / modify' }))
    expect(
      follows(
        statusSummary,
        within(form).getByRole('group', { name: 'HTTP 429' })
      )
    ).toBe(true)
  })

  it('lists an unconditional custom status mapping after the New API row, as Cloud matches it', async () => {
    const data = await mocks.getCanvasCredentialGroupExecution()
    mocks.getCanvasCredentialGroupExecution.mockClear()
    const customStatus = {
      ...systemRule,
      id: 'custom.error.418',
      httpStatus: 418,
      category: 'PROVIDER_INTERNAL_ERROR' as const,
      clientMessages: {},
      adminNote: '',
      source: 'CUSTOM' as const,
    }
    mocks.getCanvasCredentialGroupExecution.mockResolvedValueOnce({
      ...data,
      errors: {
        ...data.errors,
        configured: { rules: [customStatus] },
        effective: {
          ...data.errors.effective,
          rules: [...data.errors.effective.rules, customStatus],
        },
      },
    })
    mount({ view: 'credentialGroup', credentialGroupId })
    const form = await screen.findByRole('form', { name: 'Error mappings' })
    const row = await within(form).findByRole('group', { name: 'HTTP 418' })
    const newApiSummary = within(form).getByText(
      'System defaults handle New API error codes: always mark failed; New API’s own errors are not shown to customers as raw text, except the reason a request was refused (invalid_request).'
    )
    const statusSummary = within(form).getByText(/System defaults handle HTTP/)
    expect(
      newApiSummary.compareDocumentPosition(row) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    expect(
      row.compareDocumentPosition(statusSummary) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    expect(
      within(form).queryByText('No custom mappings yet.')
    ).not.toBeInTheDocument()
  })

  it('shows the New API recognition and its system reason only for a recognized error', async () => {
    mocks.previewCanvasExecutionError.mockResolvedValueOnce({
      facts: { httpStatus: 503, upstreamCode: 'model_not_found' },
      upstreamRequestId: null,
      upstreamRequestIdSource: null,
      upstreamTaskId: null,
      upstreamTaskIdSource: null,
      canvasErrorCode: null,
      upstreamErrorCode: 'model_not_found',
      errorCategory: 'PROVIDER_MODEL_UNAVAILABLE',
      sanitizedResponse: { error: { code: 'model_not_found' } },
      customerSafeErrorDetail: 'UPSTREAM_ERROR_CODE_PRESENT',
      adminNote: null,
      match: {
        ruleId: 'system.new-api.model-config',
        ruleVersion: 1,
        category: 'PROVIDER_MODEL_UNAVAILABLE',
        clientMessage: "This model can't be used right now.",
        messageSource: 'SYSTEM_DEFAULT',
        clientHttpStatus: 503,
        executionDisposition: 'CONFIRMED_FAILED',
        executionDispositionSource: 'SYSTEM',
      },
      gatewayError: {
        gateway: 'NEW_API',
        kind: 'OWN',
        code: 'model_not_found',
        groupId: 'model-config',
      },
      customerView: {
        message: "This model can't be used right now.",
        upstreamReason: null,
      },
    })
    mount({ view: 'credentialGroup', credentialGroupId })
    fireEvent.click(
      await screen.findByRole('button', { name: 'Test error mappings' })
    )
    fireEvent.click(
      screen.getByRole('button', { name: 'New API 503 model_not_found' })
    )
    await waitFor(() =>
      expect(mocks.previewCanvasExecutionError).toHaveBeenCalledWith(
        expect.objectContaining({
          httpStatus: 503,
          response: expect.objectContaining({
            error: expect.objectContaining({
              code: 'model_not_found',
              type: 'new_api_error',
            }),
          }),
        })
      )
    )
    expect(await screen.findByText('Recognition')).toBeVisible()
    expect(
      screen.getByText('New API’s own error · raw text not shown')
    ).toBeVisible()
    expect(
      screen.getByText('System rule: New API errors never get a result')
    ).toBeVisible()
    expect(
      screen.getByText('New API error code model_not_found (system default)')
    ).toBeVisible()
    expect(screen.getByText('API provider model unavailable')).toBeVisible()
    expect(
      screen.getByText(
        'The relay lacks this model or its price, or a channel is misconfigured; the relay administrator must fix it.'
      )
    ).toBeVisible()
  })

  it('offers the new category in the mapping editor', async () => {
    mount({ view: 'credentialGroup', credentialGroupId })
    fireEvent.click(await screen.findByRole('button', { name: 'Add mapping' }))
    const dialog = screen.getByRole('dialog')
    expect(
      within(dialog).getByRole('option', {
        name: 'API provider model unavailable',
      })
    ).toBeInTheDocument()
    expect(
      within(dialog).getByRole('option', { name: 'Customer-caused' })
    ).toBeInTheDocument()
  })

  it('reviews an edited custom mapping by its readable condition', async () => {
    const data = await mocks.getCanvasCredentialGroupExecution()
    mocks.getCanvasCredentialGroupExecution.mockClear()
    const firstRule = {
      ...systemRule,
      id: 'custom.first',
      ruleType: 'JSON' as const,
      httpStatus: null,
      conditions: [
        {
          path: 'error.code',
          operator: 'EQUALS' as const,
          valueType: 'STRING' as const,
          value: 'AUTH',
        },
      ],
      category: 'PROVIDER_AUTH_FAILED' as const,
      clientMessages: { en: 'Old authentication message.' },
      source: 'CUSTOM' as const,
    }
    const secondRule = {
      ...firstRule,
      id: 'custom.second',
      conditions: [{ ...firstRule.conditions[0], value: 'RATE_LIMIT' }],
      category: 'PROVIDER_RATE_LIMITED' as const,
    }
    mocks.getCanvasCredentialGroupExecution.mockResolvedValueOnce({
      ...data,
      errors: {
        ...data.errors,
        effective: {
          rules: [systemRule, firstRule, secondRule],
          showSafeErrorDetailsToCustomer: true,
        },
      },
    })
    mount({ view: 'credentialGroup', credentialGroupId })

    fireEvent.click(
      within(
        await screen.findByRole('group', { name: 'error.code = "AUTH"' })
      ).getByRole('button', { name: 'Edit' })
    )
    expect(screen.getByLabelText(/^Customer message/)).toHaveValue(
      'Old authentication message.'
    )
    fireEvent.change(screen.getByLabelText('Match value'), {
      target: { value: 'DENIED' },
    })
    fireEvent.change(screen.getByLabelText(/^Customer message/), {
      target: { value: 'New authentication message.' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    const errorForm = screen.getByRole('form', { name: 'Error mappings' })
    fireEvent.click(within(errorForm).getByRole('button', { name: 'Publish' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent(/Updated\s+error\.code = "DENIED"/)
    expect(dialog).not.toHaveTextContent(/custom\.(first|second)/)
  })

  it('publishes a mapping that hides the upstream reason from customers', async () => {
    const data = await mocks.getCanvasCredentialGroupExecution()
    mocks.getCanvasCredentialGroupExecution.mockClear()
    const customRule = {
      ...systemRule,
      id: 'custom.portrait',
      ruleType: 'JSON' as const,
      httpStatus: null,
      conditions: [
        {
          path: 'error.message',
          operator: 'CONTAINS' as const,
          valueType: 'STRING' as const,
          value: 'portrait',
        },
      ],
      category: 'INVALID_REQUEST' as const,
      clientMessages: { en: 'Replace the reference image.' },
      source: 'CUSTOM' as const,
    }
    mocks.getCanvasCredentialGroupExecution.mockResolvedValueOnce({
      ...data,
      errors: {
        ...data.errors,
        effective: {
          rules: [systemRule, customRule],
          showSafeErrorDetailsToCustomer: true,
        },
      },
    })
    mount({ view: 'credentialGroup', credentialGroupId })

    fireEvent.click(
      within(
        await screen.findByRole('group', {
          name: 'error.message contains "portrait"',
        })
      ).getByRole('button', { name: 'Edit' })
    )
    const hide = screen.getByRole('checkbox', {
      name: 'Hide the provider reason from customers',
    })
    expect(hide).not.toBeChecked()
    fireEvent.click(hide)
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    const errorForm = screen.getByRole('form', { name: 'Error mappings' })
    fireEvent.click(within(errorForm).getByRole('button', { name: 'Publish' }))
    const dialog = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Publish' }))

    await waitFor(() =>
      expect(
        mocks.publishCanvasExecutionPolicy.mock.calls[0]?.[0].config.rules
      ).toEqual([
        expect.objectContaining({
          id: 'custom.portrait',
          hideUpstreamReason: true,
        }),
      ])
    )
  })

  it('publishes an administrator-added limit rule only after confirmation', async () => {
    mount({ view: 'credentialGroup', credentialGroupId })
    fireEvent.click(await screen.findByRole('button', { name: 'Add rule' }))
    const limitForm = screen.getByRole('form', { name: 'Limit rules' })
    expect(
      within(limitForm).getByRole('heading', { name: 'Add rule' })
    ).toBeVisible()
    expect(
      within(limitForm).getByRole('button', { name: 'Add rule' })
    ).toHaveAttribute('aria-expanded', 'true')
    expect(
      within(limitForm).getByText(
        'Set group concurrency and unfinished asynchronous task limits above.'
      )
    ).toBeVisible()
    const editor = within(limitForm)
      .getByRole('heading', { name: 'Add rule' })
      .closest('#limit-rule-editor')
    expect(editor).not.toBeNull()
    expect(
      within(editor as HTMLElement).getByRole('button', {
        name: 'Review publication',
      })
    ).toBeVisible()
    expect(
      within(editor as HTMLElement).queryByRole('checkbox', {
        name: 'Enabled',
      })
    ).not.toBeInTheDocument()

    expect(
      within(limitForm).queryByLabelText('Rule ID')
    ).not.toBeInTheDocument()
    fireEvent.change(within(limitForm).getByLabelText('Upper limit'), {
      target: { value: '25' },
    })
    fireEvent.click(
      within(limitForm).getByRole('button', { name: 'Review publication' })
    )

    expect(mocks.publishCanvasExecutionPolicy).not.toHaveBeenCalled()
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('Rules')
    expect(dialog).toHaveTextContent('1')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Publish' }))

    await waitFor(() =>
      expect(mocks.publishCanvasExecutionPolicy.mock.calls[0]?.[0]).toEqual({
        kind: 'CREDENTIAL_GROUP_LIMITS',
        scopeKey: credentialGroupId,
        config: {
          rules: [
            {
              id: expect.stringMatching(/^custom\.limit\./),
              enabled: true,
              scope: 'CREDENTIAL_GROUP',
              metric: 'RPM',
              limit: '25',
            },
          ],
        },
      })
    )
  })

  it('keeps the additional-limit table and its single empty state visible in Chinese', async () => {
    await i18next.changeLanguage('zhCN')
    mount({ view: 'credentialGroup', credentialGroupId })
    const rules = await screen.findByRole('region', {
      name: '附加限额规则',
    })
    expect(
      screen.getByText(
        '仅适用于当前 API Key 组及其已绑定模型；组并发与未完成异步任务上限在上方设置。'
      )
    ).toBeVisible()
    const table = within(rules).getByRole('table')
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent)
    ).toEqual(['适用对象', '指标', '上限', '状态', '操作'])
    expect(
      within(table).getByRole('cell', {
        name: '未设置附加规则；仍受上方组容量和平台限额约束。',
      })
    ).toHaveAttribute('colspan', '5')
    expect(
      screen.getAllByText('未设置附加规则；仍受上方组容量和平台限额约束。')
    ).toHaveLength(1)
  })

  it('offers only RPM and TPM for the whole group and four named metrics for models', async () => {
    await i18next.changeLanguage('zhCN')
    mount({ view: 'credentialGroup', credentialGroupId })
    fireEvent.click(await screen.findByRole('button', { name: '添加规则' }))
    const target = screen.getByLabelText('适用对象')
    const metric = screen.getByLabelText('指标') as HTMLSelectElement
    expect(metric.value).toBe('RPM')
    expect(
      within(metric)
        .getAllByRole('option')
        .map((option) => option.textContent)
    ).toEqual(['RPM · 每分钟请求数', 'TPM · 每分钟 Token 数'])
    fireEvent.change(target, { target: { value: 'MODEL' } })
    expect(
      within(metric)
        .getAllByRole('option')
        .map((option) => option.textContent)
    ).toEqual([
      'RPM · 每分钟请求数',
      'TPM · 每分钟 Token 数',
      '并发 · 同时进行的请求数',
      '未完成异步任务数',
    ])
    fireEvent.change(metric, { target: { value: 'CONCURRENCY' } })
    fireEvent.change(target, { target: { value: 'CREDENTIAL_GROUP' } })
    expect(metric.value).toBe('RPM')
    expect(within(metric).getAllByRole('option')).toHaveLength(2)
  })

  it('requires an explicit metric choice when editing a legacy whole-group concurrency rule', async () => {
    const data = await mocks.getCanvasCredentialGroupExecution()
    mocks.getCanvasCredentialGroupExecution.mockResolvedValueOnce({
      ...data,
      limits: {
        ...data.limits,
        effective: {
          rules: [
            {
              id: 'custom.limit.legacy',
              enabled: true,
              scope: 'CREDENTIAL_GROUP',
              credentialGroupId,
              metric: 'CONCURRENCY',
              limit: '4',
            },
          ],
        },
      },
    })
    mount({ view: 'credentialGroup', credentialGroupId })
    const rules = await screen.findByRole('region', {
      name: 'Additional limit rules',
    })
    fireEvent.click(within(rules).getByRole('button', { name: 'Edit' }))
    const form = screen.getByRole('form', { name: 'Limit rules' })
    const metric = within(form).getByLabelText('Metric') as HTMLSelectElement
    expect(metric.value).toBe('')
    expect(
      within(metric)
        .getAllByRole('option')
        .map((option) => option.textContent)
    ).toEqual([
      'Choose RPM or TPM',
      'RPM · Requests per minute',
      'TPM · Tokens per minute',
    ])
    fireEvent.click(
      within(form).getByRole('button', { name: 'Review publication' })
    )
    expect(
      await screen.findByText('Select RPM or TPM for the entire API Key group')
    ).toBeVisible()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(mocks.publishCanvasExecutionPolicy).not.toHaveBeenCalled()

    fireEvent.change(metric, { target: { value: 'TPM' } })
    fireEvent.click(
      within(form).getByRole('button', { name: 'Review publication' })
    )
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('TPM · Tokens per minute')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Publish' }))
    await waitFor(() =>
      expect(mocks.publishCanvasExecutionPolicy.mock.calls[0]?.[0]).toEqual({
        kind: 'CREDENTIAL_GROUP_LIMITS',
        scopeKey: credentialGroupId,
        config: {
          rules: [
            expect.objectContaining({
              id: 'custom.limit.legacy',
              metric: 'TPM',
            }),
          ],
        },
      })
    )
  })

  it('keeps a rule draft after review cancellation and a failed publish', async () => {
    const user = userEvent.setup()
    mocks.publishCanvasExecutionPolicy.mockRejectedValueOnce(
      new Error('conflict')
    )
    mount({ view: 'credentialGroup', credentialGroupId })
    await user.click(await screen.findByRole('button', { name: 'Add rule' }))
    const limitForm = screen.getByRole('form', { name: 'Limit rules' })
    fireEvent.change(within(limitForm).getByLabelText('Upper limit'), {
      target: { value: '7' },
    })
    await user.click(
      within(limitForm).getByRole('button', { name: 'Review publication' })
    )
    const review = await screen.findByRole('alertdialog')
    expect(review).toHaveTextContent('Add rule')
    await user.click(
      within(review).getByRole('button', { name: 'Return to editing' })
    )
    expect(within(limitForm).getByLabelText('Upper limit')).toHaveValue('7')
    expect(mocks.publishCanvasExecutionPolicy).not.toHaveBeenCalled()
    await user.click(
      within(limitForm).getByRole('button', { name: 'Review publication' })
    )
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Publish',
      })
    )
    await waitFor(() =>
      expect(mocks.publishCanvasExecutionPolicy).toHaveBeenCalledTimes(1)
    )
    expect(within(limitForm).getByLabelText('Upper limit')).toHaveValue('7')
    expect(screen.getByTestId('navigation-guard')).toHaveAttribute(
      'data-active',
      'true'
    )
    expect(
      screen.getByText(
        'No additional rules are configured; the group capacity above and platform limits still apply.'
      )
    ).toBeVisible()
  })

  it('reviews one existing rule edit or deletion without changing the published list before confirmation', async () => {
    const user = userEvent.setup()
    const data = await mocks.getCanvasCredentialGroupExecution()
    mocks.getCanvasCredentialGroupExecution.mockResolvedValueOnce({
      ...data,
      limits: {
        ...data.limits,
        effective: {
          rules: [
            {
              id: 'custom.limit.active',
              enabled: true,
              scope: 'CREDENTIAL_GROUP',
              credentialGroupId,
              metric: 'RPM',
              limit: '60',
            },
          ],
        },
      },
    })
    mount({ view: 'credentialGroup', credentialGroupId })
    const rules = await screen.findByRole('region', {
      name: 'Additional limit rules',
    })
    expect(within(rules).getByText('60')).toBeVisible()
    expect(
      within(rules).getByText('Enabled').closest('[data-slot="badge"]')
    ).toHaveAttribute('data-variant', 'secondary')
    await user.click(within(rules).getByRole('button', { name: 'Edit' }))
    const form = screen.getByRole('form', { name: 'Limit rules' })
    fireEvent.change(within(form).getByLabelText('Upper limit'), {
      target: { value: '40' },
    })
    await user.click(
      within(form).getByRole('button', { name: 'Review publication' })
    )
    let dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('Edit rule')
    expect(dialog).toHaveTextContent('40')
    expect(within(rules).getByText('60')).toBeVisible()
    await user.click(
      within(dialog).getByRole('button', { name: 'Return to editing' })
    )
    await user.click(within(form).getByRole('button', { name: 'Cancel' }))
    await user.click(within(rules).getByRole('button', { name: 'Delete' }))
    dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('Delete rule')
    expect(within(rules).getByText('60')).toBeVisible()
    expect(mocks.publishCanvasExecutionPolicy).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'Publish' }))
    await waitFor(() =>
      expect(mocks.publishCanvasExecutionPolicy.mock.calls[0]?.[0]).toEqual({
        kind: 'CREDENTIAL_GROUP_LIMITS',
        scopeKey: credentialGroupId,
        config: { rules: [] },
      })
    )
  })

  it.each([
    { initialEnabled: true, nextEnabled: false },
    { initialEnabled: false, nextEnabled: true },
  ])(
    'keeps enablement editable on an existing rule ($initialEnabled → $nextEnabled)',
    async ({ initialEnabled, nextEnabled }) => {
      const user = userEvent.setup()
      const data = await mocks.getCanvasCredentialGroupExecution()
      mocks.getCanvasCredentialGroupExecution.mockResolvedValueOnce({
        ...data,
        limits: {
          ...data.limits,
          effective: {
            rules: [
              {
                id: 'custom.limit.toggle',
                enabled: initialEnabled,
                scope: 'CREDENTIAL_GROUP',
                credentialGroupId,
                metric: 'RPM',
                limit: '60',
              },
            ],
          },
        },
      })
      mount({ view: 'credentialGroup', credentialGroupId })
      const rules = await screen.findByRole('region', {
        name: 'Additional limit rules',
      })
      await user.click(within(rules).getByRole('button', { name: 'Edit' }))
      const form = screen.getByRole('form', { name: 'Limit rules' })
      const enabled = within(form).getByRole('checkbox', { name: 'Enabled' })
      expect(enabled).toHaveAttribute('aria-checked', String(initialEnabled))
      await user.click(enabled)
      expect(enabled).toHaveAttribute('aria-checked', String(nextEnabled))
      await user.click(
        within(form).getByRole('button', { name: 'Review publication' })
      )
      const dialog = await screen.findByRole('alertdialog')
      expect(dialog).toHaveTextContent(nextEnabled ? 'Enabled' : 'Disabled')
      await user.click(within(dialog).getByRole('button', { name: 'Publish' }))
      await waitFor(() =>
        expect(mocks.publishCanvasExecutionPolicy.mock.calls[0]?.[0]).toEqual({
          kind: 'CREDENTIAL_GROUP_LIMITS',
          scopeKey: credentialGroupId,
          config: {
            rules: [
              expect.objectContaining({
                id: 'custom.limit.toggle',
                enabled: nextEnabled,
              }),
            ],
          },
        })
      )
    }
  )

  it('limits a single bound model without exposing legacy targets', async () => {
    mount({ view: 'credentialGroup', credentialGroupId })
    fireEvent.click(await screen.findByRole('button', { name: 'Add rule' }))
    const limitForm = screen.getByRole('form', { name: 'Limit rules' })
    const target = within(limitForm).getByLabelText('Applicable target')

    expect(within(target).getAllByRole('option')).toHaveLength(3)
    fireEvent.change(target, { target: { value: 'MODEL' } })
    expect(within(limitForm).getByLabelText('Model')).toBeVisible()
    expect(screen.queryByText('Credential scope')).not.toBeInTheDocument()
    expect(
      screen.queryByText('Credential and model scope')
    ).not.toBeInTheDocument()
  })

  it('guides administrators to manage bindings when a single-model target has no models', async () => {
    const data = await mocks.getCanvasCredentialGroupExecution()
    mocks.getCanvasCredentialGroupExecution.mockClear()
    mocks.getCanvasCredentialGroupExecution.mockResolvedValueOnce({
      ...data,
      models: [],
    })
    mount({ view: 'credentialGroup', credentialGroupId })
    fireEvent.click(await screen.findByRole('button', { name: 'Add rule' }))
    fireEvent.change(screen.getByLabelText('Applicable target'), {
      target: { value: 'MODEL' },
    })

    expect(
      screen.getByText(
        'No bound models are available. Manage bindings before adding a model limit.'
      )
    ).toBeVisible()
    expect(screen.queryByLabelText('Model')).not.toBeInTheDocument()
  })

  it('clears a submitted model error when changing back to the API Key group target', async () => {
    mount({ view: 'credentialGroup', credentialGroupId })
    fireEvent.click(await screen.findByRole('button', { name: 'Add rule' }))
    const limitForm = screen.getByRole('form', { name: 'Limit rules' })
    const target = within(limitForm).getByLabelText('Applicable target')

    fireEvent.change(target, { target: { value: 'MODEL_GROUP' } })
    const models = screen.getByLabelText('Models')
    expect(models).toBeVisible()
    fireEvent.blur(models)
    expect(await screen.findByText('Select at least one model')).toBeVisible()
    fireEvent.click(
      within(limitForm).getByRole('button', { name: 'Review publication' })
    )
    expect(mocks.publishCanvasExecutionPolicy).not.toHaveBeenCalled()

    fireEvent.change(target, { target: { value: 'CREDENTIAL_GROUP' } })
    expect(
      screen.queryByText('Select at least one model')
    ).not.toBeInTheDocument()
    expect(
      screen.getByText(
        'Set group concurrency and unfinished asynchronous task limits above.'
      )
    ).toBeVisible()
    fireEvent.change(target, { target: { value: 'MODEL_GROUP' } })
    expect(
      screen.queryByText('Select at least one model')
    ).not.toBeInTheDocument()
  })

  it('selects bound models for a shared limit', async () => {
    const user = userEvent.setup()
    mount({ view: 'credentialGroup', credentialGroupId })
    fireEvent.click(await screen.findByRole('button', { name: 'Add rule' }))
    const limitForm = screen.getByRole('form', { name: 'Limit rules' })
    fireEvent.change(within(limitForm).getByLabelText('Applicable target'), {
      target: { value: 'MODEL_GROUP' },
    })
    fireEvent.change(within(limitForm).getByLabelText('Metric'), {
      target: { value: 'CONCURRENCY' },
    })

    const search = screen.getByLabelText('Search bound models')
    await user.click(search)
    await user.keyboard('{ArrowDown}')
    await user.click(await screen.findByText('Canvas Image'))
    expect(screen.getByText('Selected models (1)')).toBeVisible()
    await user.click(search)
    await user.clear(search)
    await user.type(search, 'Video')
    await user.click(await screen.findByText('Canvas Video'))
    expect(screen.getByText('Selected models (2)')).toBeVisible()
    expect(screen.getByText('Selected models share this limit.')).toBeVisible()
    expect(
      within(limitForm).getAllByRole('button', {
        name: 'View model identity',
      })
    ).toHaveLength(2)
    await user.click(search)
    await user.keyboard('{Escape}')
    await waitFor(() =>
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    )
    await user.click(
      within(limitForm).getByRole('button', { name: 'Review publication' })
    )
    const review = await screen.findByRole('alertdialog')
    expect(review).toHaveTextContent('Canvas Image, Canvas Video')
    expect(review).toHaveTextContent('Selected models share this limit.')
    expect(review).toHaveTextContent('Concurrency · Simultaneous requests')
    await user.click(within(review).getByRole('button', { name: 'Publish' }))
    await waitFor(() => {
      const rule =
        mocks.publishCanvasExecutionPolicy.mock.calls[0]?.[0]?.config
          ?.rules?.[0]
      expect(rule).toMatchObject({
        scope: 'MODEL_GROUP',
        modelKeys: ['canvas.image', 'canvas.video'],
      })
      expect(rule).not.toHaveProperty('modelIds')
    })
  })

  it('omits model identity help when the current display and catalog names match', async () => {
    mount({ view: 'credentialGroup', credentialGroupId })
    fireEvent.click(await screen.findByRole('button', { name: 'Add rule' }))
    const limitForm = screen.getByRole('form', { name: 'Limit rules' })
    fireEvent.change(within(limitForm).getByLabelText('Applicable target'), {
      target: { value: 'MODEL' },
    })
    fireEvent.change(within(limitForm).getByLabelText('Model'), {
      target: { value: 'canvas.audio' },
    })

    expect(within(limitForm).getAllByText('Canvas Audio')).toHaveLength(2)
    expect(
      within(limitForm).queryByRole('button', {
        name: 'View model identity',
      })
    ).not.toBeInTheDocument()
  })

  it('keeps an unbroken near-limit current model identity inside a narrow layout with its tooltip visible', async () => {
    const longModelKey = `canvas.${'k'.repeat(120)}`
    mount({ view: 'credentialGroup', credentialGroupId })
    fireEvent.click(await screen.findByRole('button', { name: 'Add rule' }))
    const limitForm = screen.getByRole('form', { name: 'Limit rules' })
    fireEvent.change(within(limitForm).getByLabelText('Applicable target'), {
      target: { value: 'MODEL' },
    })
    fireEvent.change(within(limitForm).getByLabelText('Model'), {
      target: { value: longModelKey },
    })

    const identity = limitForm.querySelector(
      '[data-model-identity="limit-model"]'
    )
    expect(identity).toHaveClass(
      'max-w-full',
      'min-w-0',
      'grid-cols-[minmax(0,1fr)_auto]',
      'items-end'
    )
    expect(identity?.firstElementChild).toHaveClass('min-w-0', 'break-all')
    const identityButton = within(identity as HTMLElement).getByRole('button', {
      name: 'View model identity',
    })
    expect(identityButton.parentElement).toHaveClass('shrink-0')
    expect(identity).toHaveTextContent('D'.repeat(120))
    expect(identity).toHaveTextContent(longModelKey)
  })

  it('localizes the shared-model required error after the field first loses focus', async () => {
    await i18next.changeLanguage('zhCN')
    mount({ view: 'credentialGroup', credentialGroupId })
    fireEvent.click(await screen.findByRole('button', { name: '添加规则' }))
    fireEvent.change(screen.getByLabelText('适用对象'), {
      target: { value: 'MODEL_GROUP' },
    })
    fireEvent.blur(screen.getByLabelText('搜索已绑定模型'))

    expect(await screen.findByText('请至少选择一个模型')).toBeVisible()
  })

  it('rejects a maximum processing time beyond 24 hours before review', async () => {
    mount({ view: 'credentialGroup', credentialGroupId })
    const deadline = await screen.findByRole('spinbutton', {
      name: 'Maximum processing time (milliseconds)',
    })
    fireEvent.change(deadline, { target: { value: '86400001' } })
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Review publication' })[0]
    )
    expect(
      await within(deadline.parentElement as HTMLElement).findByRole('alert')
    ).toBeVisible()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()

    fireEvent.change(deadline, { target: { value: '86400000' } })
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Review publication' })[0]
    )
    expect(await screen.findByRole('alertdialog')).toHaveTextContent(
      '14400000 → 86400000'
    )
    expect(mocks.publishCanvasExecutionPolicy).not.toHaveBeenCalled()
  })

  describe('poll interval of an API Key group', () => {
    async function groupWith(
      configuredPollIntervalMs: number | undefined,
      channelIntervals: Array<number | null>
    ) {
      const base = await mocks.getCanvasCredentialGroupExecution()
      mocks.getCanvasCredentialGroupExecution.mockResolvedValueOnce({
        ...base,
        group: {
          ...base.group,
          configured:
            configuredPollIntervalMs === undefined
              ? {}
              : { pollIntervalMs: configuredPollIntervalMs },
          effective: {
            ...base.group.effective,
            pollIntervalMs: configuredPollIntervalMs ?? 20000,
          },
        },
        models: base.models
          .slice(0, channelIntervals.length)
          .map((model: Record<string, unknown>, index: number) => ({
            ...model,
            channelPollIntervalMs: channelIntervals[index],
            upstreamModelIds: [`upstream-${index}`],
          })),
      })
      mount({ view: 'credentialGroup', credentialGroupId })
      return screen.findByLabelText('Poll interval (milliseconds)')
    }

    it('stays empty and shows the global default when the group sets none', async () => {
      const field = await groupWith(undefined, [null, null])
      expect(field).toHaveValue(null)
      expect(field).toHaveAttribute('placeholder', 'Default 20000')
      expect(field).not.toHaveAttribute('readonly')
      expect(field).toHaveAccessibleDescription(
        'How often to query the provider for the result; this does not control client refresh. Leave empty to use the default.'
      )
    })

    it('cannot be edited when every model of the group has its interval fixed by its channel', async () => {
      const field = await groupWith(15000, [60000, 60000])
      expect(field).toHaveValue(15000)
      expect(field).toHaveAttribute('readonly')
      expect(field).toHaveAttribute('aria-disabled', 'true')
      expect(field).toHaveAccessibleDescription(
        'How often to query the provider for the result; this does not control client refresh. Leave empty to use the default. Every model of this group has its interval fixed by its channel at 60 seconds; this setting has no effect. That is 15 seconds.'
      )
    })

    it('names the models fixed by their channel and lists where each interval comes from', async () => {
      const user = userEvent.setup()
      const field = await groupWith(undefined, [60000, null])
      expect(field).not.toHaveAttribute('readonly')
      expect(field).toHaveAccessibleDescription(
        /1 of the models have their interval fixed by their channel at 60 seconds\./
      )
      await user.click(
        screen.getByRole('button', { name: 'View each model (2)' })
      )
      const list = screen.getByRole('list', {
        name: 'Poll interval of each model',
      })
      expect(within(list).getByText('60 seconds · channel')).toBeVisible()
      expect(within(list).getByText('20 seconds · default')).toBeVisible()
      fireEvent.change(field, { target: { value: '30000' } })
      expect(within(list).getByText('30 seconds · this group')).toBeVisible()
    })

    it('restores defaults in the form only and, after review, publishes a group that follows every default', async () => {
      const field = await groupWith(15000, [null, null])
      fireEvent.click(
        screen.getAllByRole('button', { name: 'Restore defaults' })[0]
      )
      expect(mocks.publishCanvasExecutionPolicy).not.toHaveBeenCalled()
      expect(field).toHaveValue(null)
      fireEvent.click(
        screen.getAllByRole('button', { name: 'Review publication' })[0]
      )
      const dialog = await screen.findByRole('alertdialog')
      expect(dialog).toHaveTextContent('15000 → Default')
      fireEvent.click(within(dialog).getByRole('button', { name: 'Publish' }))
      await waitFor(() =>
        expect(mocks.publishCanvasExecutionPolicy.mock.calls[0]?.[0]).toEqual({
          kind: 'CREDENTIAL_GROUP_POLICY',
          scopeKey: credentialGroupId,
          config: {},
        })
      )
    })

    // No submission starts later than the deadline less this reserve (DEPTH-VIDEO-001, 2026-12-04 confirmed).
    it('leaves the submit reserve empty to follow its default, refuses one as long as the deadline, and publishes a set one', async () => {
      mount({ view: 'credentialGroup', credentialGroupId })
      const reserve = await screen.findByLabelText(
        'Processing time kept before the deadline (milliseconds)'
      )
      expect(reserve).toHaveValue(null)
      expect(reserve).toHaveAttribute('placeholder', 'Default 600000')
      fireEvent.change(reserve, { target: { value: '14400000' } })
      fireEvent.click(
        screen.getAllByRole('button', { name: 'Review publication' })[0]
      )
      expect(
        await screen.findByText('Keep less time than the execution deadline')
      ).toBeVisible()
      fireEvent.change(reserve, { target: { value: '1800000' } })
      fireEvent.click(
        screen.getAllByRole('button', { name: 'Review publication' })[0]
      )
      const dialog = await screen.findByRole('alertdialog')
      fireEvent.click(within(dialog).getByRole('button', { name: 'Publish' }))
      await waitFor(() =>
        expect(
          mocks.publishCanvasExecutionPolicy.mock.calls[0]?.[0].config
            .submitReserveMs
        ).toBe(1800000)
      )
    })

    // A returned result may wait longer than the execution deadline (OUTPUT-DOWNLOAD-RETRY-001, 2026-12-18 confirmed).
    it('leaves the result retrieval wait empty for 12 hours or the longer execution deadline, refuses a shorter one, and publishes a set one', async () => {
      mount({ view: 'credentialGroup', credentialGroupId })
      const wait = await screen.findByLabelText(
        'Maximum result retrieval wait (milliseconds)'
      )
      expect(wait).toHaveValue(null)
      expect(wait).toHaveAttribute('placeholder', 'Default 43200000')
      expect(wait).toHaveAccessibleDescription(/12 hours/)
      const deadline = screen.getByLabelText(
        'Maximum processing time (milliseconds)'
      )
      fireEvent.change(deadline, { target: { value: '72000000' } })
      expect(wait).toHaveAttribute('placeholder', 'Default 72000000')
      expect(wait).toHaveAccessibleDescription(/20 hours/)
      fireEvent.change(deadline, { target: { value: '14400000' } })
      fireEvent.change(wait, { target: { value: '3600000' } })
      fireEvent.click(
        screen.getAllByRole('button', { name: 'Review publication' })[0]
      )
      expect(
        await screen.findByText(
          'Must not be shorter than the maximum processing time'
        )
      ).toBeVisible()
      fireEvent.change(wait, { target: { value: '43200000' } })
      expect(wait).toHaveAccessibleDescription(/12 hours/)
      fireEvent.click(
        screen.getAllByRole('button', { name: 'Review publication' })[0]
      )
      const dialog = await screen.findByRole('alertdialog')
      expect(dialog).toHaveTextContent('Default → 43200000')
      fireEvent.click(within(dialog).getByRole('button', { name: 'Publish' }))
      await waitFor(() =>
        expect(
          mocks.publishCanvasExecutionPolicy.mock.calls[0]?.[0].config
            .outputRetrievalDeadlineMs
        ).toBe(43200000)
      )
    })

    it('shows the result retrieval wait default Cloud sends', async () => {
      const base = await mocks.getCanvasCredentialGroupExecution()
      mocks.getCanvasCredentialGroupExecution.mockResolvedValueOnce({
        ...base,
        group: {
          ...base.group,
          defaults: {
            ...base.group.defaults,
            outputRetrievalDeadlineMs: 50400000,
          },
        },
      })
      mount({ view: 'credentialGroup', credentialGroupId })
      const wait = await screen.findByLabelText(
        'Maximum result retrieval wait (milliseconds)'
      )
      expect(wait).toHaveAttribute('placeholder', 'Default 50400000')
      expect(wait).toHaveAccessibleDescription(/14 hours/)
    })

    // A synchronous upstream waits its own field, apart from the request timeout (SEED-AUDIO-005, 2026-12-21 confirmed).
    it('edits the synchronous wait apart from the request timeout and restores both to the defaults Cloud sends', async () => {
      const base = await mocks.getCanvasCredentialGroupExecution()
      mocks.getCanvasCredentialGroupExecution.mockResolvedValueOnce({
        ...base,
        group: {
          ...base.group,
          configured: { requestTimeoutMs: 180000 },
          effective: { ...base.group.effective, requestTimeoutMs: 180000 },
          defaults: { ...base.group.defaults, syncRequestTimeoutMs: 700000 },
        },
      })
      mount({ view: 'credentialGroup', credentialGroupId })
      const sync = await screen.findByLabelText(
        'Synchronous interface wait (milliseconds)'
      )
      const request = screen.getByLabelText('Request timeout (milliseconds)')
      expect(sync).toHaveValue(600000)
      expect(request).toHaveValue(180000)
      expect(sync).toHaveAccessibleDescription(
        'A synchronous interface answers only after the whole generation: the maximum wait for that request. A result download waits this long only for the provider to start answering; while it transfers, the stream no-data timeout applies. That is 10 minutes.'
      )
      expect(request).toHaveAccessibleDescription(
        'The maximum wait for one request (a submission, a query and the like) to an asynchronous interface. A result download waits this long only for the provider to start answering; while it transfers, the stream no-data timeout applies. That is 3 minutes.'
      )
      fireEvent.change(sync, { target: { value: '0' } })
      fireEvent.click(
        screen.getAllByRole('button', { name: 'Review publication' })[0]
      )
      expect(
        await screen.findByText('Too small: expected number to be >=1')
      ).toBeVisible()
      expect(mocks.publishCanvasExecutionPolicy).not.toHaveBeenCalled()
      fireEvent.click(
        screen.getAllByRole('button', { name: 'Restore defaults' })[0]
      )
      expect(sync).toHaveValue(700000)
      expect(request).toHaveValue(120000)
      fireEvent.change(sync, { target: { value: '900000' } })
      fireEvent.click(
        screen.getAllByRole('button', { name: 'Review publication' })[0]
      )
      const dialog = await screen.findByRole('alertdialog')
      expect(dialog).toHaveTextContent('180000 → Default')
      fireEvent.click(within(dialog).getByRole('button', { name: 'Publish' }))
      await waitFor(() =>
        expect(
          mocks.publishCanvasExecutionPolicy.mock.calls[0]?.[0].config
        ).toEqual({ syncRequestTimeoutMs: 900000 })
      )
    })

    it('lists the stored values a restore clears and keeps a value changed after the restore', async () => {
      const base = await mocks.getCanvasCredentialGroupExecution()
      mocks.getCanvasCredentialGroupExecution.mockResolvedValueOnce({
        ...base,
        group: {
          ...base.group,
          configured: {
            requestConcurrency: 8,
            asyncInFlightLimit: 30,
            outputRetrievalDeadlineMs: 43200000,
          },
          effective: {
            ...base.group.effective,
            requestConcurrency: 8,
            asyncInFlightLimit: 30,
            outputRetrievalDeadlineMs: 43200000,
          },
        },
      })
      mount({ view: 'credentialGroup', credentialGroupId })
      const concurrency = await screen.findByLabelText(/^Simultaneous requests/)
      fireEvent.click(
        screen.getAllByRole('button', { name: 'Restore defaults' })[0]
      )
      expect(concurrency).toHaveValue(16)
      const inFlight = screen.getByLabelText(/^In progress at provider limit/)
      fireEvent.change(inFlight, { target: { value: '10' } })
      fireEvent.click(
        screen.getAllByRole('button', { name: 'Review publication' })[0]
      )
      const dialog = await screen.findByRole('alertdialog')
      expect(dialog).toHaveTextContent('8 → Default')
      expect(dialog).toHaveTextContent('43200000 → Default')
      expect(dialog).toHaveTextContent('30 → 10')
      fireEvent.click(within(dialog).getByRole('button', { name: 'Publish' }))
      await waitFor(() =>
        expect(
          mocks.publishCanvasExecutionPolicy.mock.calls[0]?.[0].config
        ).toEqual({ asyncInFlightLimit: 10 })
      )
    })
  })

  it('publishes the global default poll interval', async () => {
    mount()
    const field = await screen.findByLabelText(
      'Default poll interval (milliseconds)'
    )
    expect(field).toHaveValue(20000)
    expect(field).toHaveAccessibleDescription(
      'Used when an API Key group sets no poll interval. Models whose channel sets a query interval follow the channel. That is 20 seconds.'
    )
    fireEvent.change(field, { target: { value: '45000' } })
    expect(field).toHaveAccessibleDescription(
      'Used when an API Key group sets no poll interval. Models whose channel sets a query interval follow the channel. That is 45 seconds.'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Review publication' }))
    fireEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Publish',
      })
    )
    await waitFor(() =>
      expect(
        mocks.publishCanvasExecutionPolicy.mock.calls[0]?.[0].config
      ).toMatchObject({ defaultPollIntervalMs: 45000 })
    )
  })

  it('publishes the global download retry status codes as an ascending list', async () => {
    mount()
    const field = await screen.findByLabelText(
      'Default download retry status codes'
    )
    expect(field).toHaveValue('429, 500, 502, 503, 504')
    fireEvent.change(field, { target: { value: '503，502, 429' } })
    fireEvent.click(screen.getByRole('button', { name: 'Review publication' }))
    fireEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Publish',
      })
    )
    await waitFor(() =>
      expect(
        mocks.publishCanvasExecutionPolicy.mock.calls[0]?.[0].config
      ).toMatchObject({ defaultDownloadRetryStatusCodes: [429, 502, 503] })
    )
  })

  it('publishes the download retry status codes of an API Key group and shows the global default while empty', async () => {
    mount({ view: 'credentialGroup', credentialGroupId })
    const field = await screen.findByLabelText('Download retry status codes')
    expect(field).toHaveValue('')
    expect(field).toHaveAttribute(
      'placeholder',
      'Default 429, 500, 502, 503, 504'
    )
    fireEvent.change(field, { target: { value: '503' } })
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Review publication' })[0]
    )
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('Default → 503')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Publish' }))
    await waitFor(() =>
      expect(
        mocks.publishCanvasExecutionPolicy.mock.calls[0]?.[0].config
          .downloadRetryStatusCodes
      ).toEqual([503])
    )
  })

  it('refuses download retry status codes outside 400 to 599 beside the field', async () => {
    mount({ view: 'credentialGroup', credentialGroupId })
    const field = await screen.findByLabelText('Download retry status codes')
    fireEvent.change(field, { target: { value: '502, 302' } })
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Review publication' })[0]
    )
    expect(
      await screen.findByText(
        'Enter HTTP statuses from 400 to 599, separated by commas'
      )
    ).toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(mocks.publishCanvasExecutionPolicy).not.toHaveBeenCalled()
  })

  it('lists the tasks waiting after a platform error and links them in task records', async () => {
    const overview = await mocks.getCanvasExecutionOverview()
    mocks.getCanvasExecutionOverview.mockResolvedValueOnce({
      ...overview,
      attention: [
        {
          type: 'PLATFORM_ERROR_RETRY',
          count: 2,
          latestAt: '2026-11-04T02:20:05.000Z',
          taskLogFilters: { platformIssue: 'present' },
        },
      ],
    })
    mount()
    const card = (await screen.findByText('Needs attention')).closest(
      '[data-slot="card"]'
    ) as HTMLElement
    expect(
      within(card).getByText(
        '2 tasks hit a platform error and are waiting to be retried'
      )
    ).toBeVisible()
    expect(
      within(card).getByText(
        /^They are retried at once after the fix is released\./
      )
    ).toBeVisible()
    expect(
      within(card).getByRole('link', {
        name: 'View these 2 tasks in task records',
      })
    ).toHaveAttribute('href', '/canvas-cloud/task-logs?platformIssue=present')
  })

  it('shows the attention hints after the drain row and links the task-record ones', async () => {
    const overview = await mocks.getCanvasExecutionOverview()
    mocks.getCanvasExecutionOverview.mockResolvedValueOnce({
      ...overview,
      attention: [
        {
          type: 'OUTPUT_TOO_LARGE',
          count: 3,
          latestAt: '2026-10-05T05:52:00.000Z',
          taskLogFilters: {
            failureReason: 'PROVIDER_OUTPUT_TOO_LARGE',
            from: '2026-10-04T06:00:00.000Z',
          },
        },
        {
          type: 'UNRECOGNIZED_PROVIDER_STATUS',
          count: 2,
          latestAt: '2026-10-05T05:50:00.000Z',
          taskLogFilters: {
            unrecognizedStatus: 'present',
            from: '2026-10-04T06:00:00.000Z',
          },
          unrecognizedStatuses: [
            {
              providerName: 'Example Provider',
              channelCode: 'example.video',
              status: 'sample_status',
              taskCount: 2,
              latestAt: '2026-10-05T05:50:00.000Z',
            },
          ],
        },
        { type: 'WAITING_AREA_NEARLY_FULL', count: 1, latestAt: null },
      ],
    })
    mount()
    const card = (await screen.findByText('Needs attention')).closest(
      '[data-slot="card"]'
    ) as HTMLElement
    expect(
      within(card).getByText(
        '3 tasks in the last 24 hours failed because the result file was too large'
      )
    ).toBeVisible()
    expect(
      within(card).getByRole('link', {
        name: 'View these 3 tasks in task records',
      })
    ).toHaveAttribute(
      'href',
      '/canvas-cloud/task-logs?failureReason=PROVIDER_OUTPUT_TOO_LARGE&from=2026-10-04T06%3A00%3A00.000Z'
    )
    expect(
      within(card).getByText(
        'When it is full, the instance stops taking new tasks. Add executor instances or raise the poll interval.'
      )
    ).toBeVisible()
    expect(
      within(card).getByText(
        '2 tasks in the last 24 hours received an unrecognized provider status'
      )
    ).toBeVisible()
    expect(
      within(card).getByText(/^These tasks keep querying as usual\./)
    ).toBeVisible()
    // The status is shown as the raw value, inside the translated sentence.
    const row = within(card)
      .getByText('sample_status')
      .closest('li') as HTMLElement
    expect(row).toHaveTextContent(
      'Example Provider / example.video: sample_status (2 tasks)'
    )
    expect(within(row).getByText('sample_status').tagName).toBe('CODE')
    expect(
      within(card).getByRole('link', {
        name: 'View these 2 tasks in task records',
      })
    ).toHaveAttribute(
      'href',
      '/canvas-cloud/task-logs?unrecognizedStatus=present&from=2026-10-04T06%3A00%3A00.000Z'
    )
    const drain = screen.getByText('Pause intake')
    expect(
      drain.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
  })
})
