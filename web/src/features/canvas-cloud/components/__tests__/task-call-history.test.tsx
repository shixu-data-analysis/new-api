/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.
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
import i18next from 'i18next'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import en from '@/i18n/locales/en.json'

import type { CanvasTaskCall } from '../../task-call-api'
import type { TaskOutputOutcome } from '../../task-output-outcomes'
import { CallDetails, TaskCallHistory } from '../TaskCallHistory'

const mocks = vi.hoisted(() => ({ getCanvasTaskCalls: vi.fn() }))
vi.mock('../../task-call-api', () => mocks)

const call: CanvasTaskCall = {
  localCallId: 'call-1',
  outputIndices: [0, 2],
  callType: 'SUBMIT',
  attemptCount: 2,
  retryNumber: null,
  retried: false,
  chainState: 'RESPONDED',
  providerName: 'Mock provider',
  channelCode: 'mock-channel',
  channelVersion: 1,
  upstreamModelId: 'mock-model',
  credentialGroupName: 'Mock credentials',
  credentialGroupVersion: 1,
  workerId: 'worker-1',
  upstreamRequestId: 'req-1',
  upstreamTaskId: 'up-1',
  initialHttpStatus: 200,
  finalHttpStatus: 200,
  durationMs: 1000,
  canvasErrorCode: null,
  upstreamErrorCode: null,
  errorCategory: null,
  sanitizedError: null,
  sanitizedResponse: null,
  responseBodyRecorded: true,
  responseFromQuery: false,
  matchedRule: null,
  executionJudgement: null,
  errorRuleId: null,
  errorRuleVersion: null,
  providerResponseDiagnostic: null,
  unrecognizedStatus: null,
  sanitizedRequest: null,
  startedAt: '2026-09-06T00:00:00Z',
  sentAt: '2026-09-06T00:00:00Z',
  finalRespondedAt: '2026-09-06T00:00:01Z',
}

beforeAll(async () => {
  await i18next.init({ lng: 'en', resources: { en } })
})
beforeEach(() => {
  vi.clearAllMocks()
  mocks.getCanvasTaskCalls.mockResolvedValue({
    page: 1,
    pageSize: 20,
    total: 21,
    items: [call],
  })
})

function mount(props: Partial<Parameters<typeof TaskCallHistory>[0]> = {}) {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <TaskCallHistory taskId='task-1' {...props} />
    </QueryClientProvider>
  )
}

function mountDetails(
  details: typeof call,
  outcomes: TaskOutputOutcome[] = []
) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <CallDetails
        call={details}
        inputAssets={[]}
        outcomes={outcomes}
        openingInput={null}
        onOpenInput={() => undefined}
      />
    </QueryClientProvider>
  )
}

describe('TaskCallHistory', () => {
  it('loads the safe trace page and requests the next page through the shared table', async () => {
    mount()
    await waitFor(() =>
      expect(mocks.getCanvasTaskCalls).toHaveBeenCalledWith(
        'task-1',
        { page: 1, pageSize: 20 },
        expect.any(AbortSignal)
      )
    )
    expect(await screen.findByText('Page 1 of 2')).toBeVisible()
    const headerRow = screen.getByText('Call started at').closest('tr')
    expect(headerRow).not.toBeNull()
    expect(
      [
        // The blank spacer column is hidden from assistive technology.
        ...(headerRow?.querySelectorAll('th:not([aria-hidden="true"])') ?? []),
      ].map((header) => header.textContent)
    ).toEqual([
      'Call started at',
      'Type',
      'Related object',
      'API provider / channel',
      'Call status',
      'Response',
      'Duration',
      'Actions',
    ])
    fireEvent.click(screen.getByRole('button', { name: 'Go to next page' }))
    await waitFor(() =>
      expect(mocks.getCanvasTaskCalls).toHaveBeenLastCalledWith(
        'task-1',
        { page: 2, pageSize: 20 },
        expect.any(AbortSignal)
      )
    )
  })

  // A refused submission and its automatic retry are told apart in the call type (DEPTH-VIDEO-001).
  it('marks a refused submission that was retried and the retry that followed it', async () => {
    mocks.getCanvasTaskCalls.mockResolvedValue({
      page: 1,
      pageSize: 20,
      total: 2,
      items: [
        { ...call, localCallId: 'refused', attemptCount: 1, retried: true },
        { ...call, localCallId: 'retry', attemptCount: 2, retryNumber: 1 },
      ],
    })
    mount()
    expect(await screen.findByText(/Retried automatically/)).toBeVisible()
    expect(screen.getByText(/Automatic retry 1/)).toBeVisible()
  })

  it('shows a retry action when the trace endpoint fails', async () => {
    mocks.getCanvasTaskCalls
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ page: 1, pageSize: 20, total: 0, items: [] })
    mount()
    expect(
      await screen.findByText('Unable to load provider calls')
    ).toBeVisible()
    expect(screen.getByText('No provider calls')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() =>
      expect(mocks.getCanvasTaskCalls).toHaveBeenCalledTimes(2)
    )
  })

  it('renders failed submission evidence without hiding output positions or sanitized details', async () => {
    mocks.getCanvasTaskCalls.mockResolvedValue({
      page: 1,
      pageSize: 20,
      total: 1,
      items: [
        {
          ...call,
          callType: 'SUBMIT',
          outputIndices: [1],
          upstreamRequestId: null,
          upstreamTaskId: 'upstream-retry-1',
          initialHttpStatus: 429,
          finalHttpStatus: 429,
          upstreamErrorCode: 'RATE_LIMIT',
          errorRuleId: 'provider.rate-limit',
          errorRuleVersion: 3,
          sanitizedError: 'Retry after 30 seconds',
        },
      ],
    })
    mountDetails({
      ...call,
      outputIndices: [1],
      upstreamRequestId: null,
      upstreamTaskId: 'upstream-retry-1',
      initialHttpStatus: 429,
      finalHttpStatus: 429,
      upstreamErrorCode: 'RATE_LIMIT',
      errorCategory: 'PROVIDER_RATE_LIMITED',
      executionJudgement: {
        status: 'CONFIRMED_FAILED',
        source: 'RULE',
      },
      errorRuleId: 'provider.rate-limit',
      errorRuleVersion: 3,
      sanitizedError: 'Retry after 30 seconds',
    })
    fireEvent.click(screen.getByRole('tab', { name: 'Overview' }))
    expect(screen.getByText('RATE_LIMIT')).toBeVisible()
    expect(screen.getByText('API provider rate limited')).toBeVisible()
    expect(screen.getByText('Confirmed failed (set by mapping)')).toBeVisible()
    expect(screen.queryByText('PROVIDER_RATE_LIMITED')).not.toBeInTheDocument()
    expect(screen.getByText('upstream-retry-1')).toBeVisible()
  })

  it('localizes the matched mapping and shows the provider status that decided the result', () => {
    mountDetails({
      ...call,
      errorRuleId: 'provider.502.server',
      errorRuleVersion: 2,
      matchedRule: {
        ruleType: 'HTTP_STATUS',
        httpStatus: 502,
        conditions: [
          {
            path: 'error.code',
            operator: 'EQUALS',
            valueType: 'STRING',
            value: 'server_error',
          },
        ],
        adminNote: '',
      },
      executionJudgement: {
        status: 'SUCCEEDED',
        source: 'PROVIDER_STATE',
        providerStatus: 'succeeded',
      },
    })
    fireEvent.click(screen.getByRole('tab', { name: 'Overview' }))
    expect(
      screen.getByText('HTTP 502 and error.code = "server_error"')
    ).toBeVisible()
    expect(
      screen.getByText('Succeeded (provider status succeeded)')
    ).toBeVisible()
    expect(screen.queryByText(/EQUALS/)).not.toBeInTheDocument()
  })

  it('shows a provider status the interface template does not list, and nothing when there is none', () => {
    mountDetails({ ...call, unrecognizedStatus: 'warming_up' })
    fireEvent.click(screen.getByRole('tab', { name: 'Overview' }))
    expect(screen.getByText('Unrecognized provider status')).toBeVisible()
    expect(screen.getByText('warming_up')).toBeVisible()
    cleanup()
    mountDetails(call)
    fireEvent.click(screen.getByRole('tab', { name: 'Overview' }))
    expect(
      screen.queryByText('Unrecognized provider status')
    ).not.toBeInTheDocument()
  })

  it('says that customers may see the reason of a request New API refused', () => {
    mountDetails({
      ...call,
      finalHttpStatus: 400,
      errorCategory: 'INVALID_REQUEST',
      errorRuleId: 'system.new-api.request-refused',
      errorRuleVersion: 1,
      matchedRule: null,
      gatewayError: {
        gateway: 'NEW_API',
        kind: 'OWN',
        code: 'invalid_request',
        groupId: 'request-refused',
      },
      executionJudgement: { status: 'CONFIRMED_FAILED', source: 'SYSTEM' },
    })
    fireEvent.click(screen.getByRole('tab', { name: 'Overview' }))
    expect(
      screen.getByText(
        'New API refused the request · reason shown per provider settings'
      )
    ).toBeVisible()
    expect(
      screen.queryByText('New API’s own error · raw text not shown')
    ).not.toBeInTheDocument()
  })

  it('shows the New API recognition and the matched code-table group of a recorded submission', () => {
    mountDetails({
      ...call,
      finalHttpStatus: 503,
      errorCategory: 'PROVIDER_MODEL_UNAVAILABLE',
      errorRuleId: 'system.new-api.model-config',
      errorRuleVersion: 1,
      matchedRule: null,
      gatewayError: {
        gateway: 'NEW_API',
        kind: 'OWN',
        code: 'model_not_found',
        groupId: 'model-config',
      },
      executionJudgement: { status: 'CONFIRMED_FAILED', source: 'SYSTEM' },
    })
    fireEvent.click(screen.getByRole('tab', { name: 'Overview' }))
    expect(
      screen.getByText('New API error code model_not_found (system default)')
    ).toBeVisible()
    expect(screen.getByText('Recognition')).toBeVisible()
    expect(
      screen.getByText('New API’s own error · raw text not shown')
    ).toBeVisible()
    expect(screen.getByText('API provider model unavailable')).toBeVisible()
  })

  it('shows the request line and only non-empty request parts', () => {
    mountDetails({
      ...call,
      sanitizedRequest: {
        method: 'GET',
        path: '/v1/video/task-1',
        query: {},
        contentType: null,
        body: null,
      },
    })
    fireEvent.click(screen.getByRole('tab', { name: 'Sent provider request' }))
    expect(screen.getByText('GET /v1/video/task-1')).toBeVisible()
    expect(
      screen.getByText('No query parameters or request body.')
    ).toBeVisible()
  })

  it('shows the request body directly under the request line with one copy icon above it', () => {
    mountDetails({
      ...call,
      sanitizedRequest: {
        method: 'POST',
        path: '/v1/images/generations',
        query: {},
        contentType: 'application/json',
        body: { n: 1, prompt: 'a girl' },
      },
    })
    const panel = screen.getByRole('tabpanel', { hidden: false })
    fireEvent.click(screen.getByRole('tab', { name: 'Sent provider request' }))
    const requestPanel = screen.getByRole('tabpanel')
    expect(requestPanel).not.toBe(panel)
    expect(screen.getByText('POST /v1/images/generations')).toBeVisible()
    expect(requestPanel.querySelector('pre')?.textContent).toContain(
      '"prompt": "a girl"'
    )
    const copyButtons = within(requestPanel).getAllByRole('button', {
      name: 'Copy',
    })
    expect(copyButtons).toHaveLength(1)
    // An icon in the JSON block's corner.
    expect(copyButtons[0]).toHaveTextContent('')
    expect(copyButtons[0].parentElement?.previousElementSibling?.tagName).toBe(
      'PRE'
    )
  })

  it('puts "Show full content" of a long request body next to its copy icon, in the block corner', () => {
    mountDetails({
      ...call,
      sanitizedRequest: {
        method: 'POST',
        path: '/v1/video/generations',
        query: {},
        contentType: 'application/json',
        body: { prompt: 'x'.repeat(2000) },
      },
    })
    fireEvent.click(screen.getByRole('tab', { name: 'Sent provider request' }))

    expect(
      screen.getByText(
        'The request Canvas sent after converting it with the provider interface template.'
      ).nextElementSibling
    ).toHaveTextContent('POST /v1/video/generations')
    // The toggle and the copy icon are both icons in the block's corner.
    const toggle = screen.getByRole('button', { name: 'Show full content' })
    expect(toggle).toHaveTextContent('')
    const actions = toggle.parentElement as HTMLElement
    expect(within(actions).getByRole('button', { name: 'Copy' })).toBeVisible()
    expect(actions.previousElementSibling?.tagName).toBe('PRE')
    fireEvent.click(toggle)
    expect(screen.getByRole('button', { name: 'Collapse' })).toBeVisible()
  })

  it.each([
    [false, 'This call predates the change; the response body was not saved.'],
    [
      true,
      'The body was empty, binary, or over the read limit and was not saved.',
    ],
  ])(
    'explains a missing failure body (recorded=%s)',
    (responseBodyRecorded, text) => {
      mountDetails({
        ...call,
        finalHttpStatus: 502,
        sanitizedResponse: null,
        responseBodyRecorded,
        providerResponseDiagnostic: {
          contentType: 'application/octet-stream',
          summary: { kind: 'scalar', byteLength: 20 },
        },
      })
      expect(screen.getByText(text, { exact: false })).toBeVisible()
      expect(
        screen.getByText('(application/octet-stream · 20 bytes)')
      ).toBeVisible()
    }
  )

  it('collapses long response strings with a localized length and copies the full value', () => {
    const writeText = vi.fn()
    Object.assign(navigator, { clipboard: { writeText } })
    const long = 'x'.repeat(250)
    mountDetails({ ...call, sanitizedResponse: { message: long } })
    fireEvent.click(
      screen.getByRole('tab', { name: 'Received provider response' })
    )
    expect(screen.getByText(/… \(250 characters in total\)/)).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }))
    expect(writeText).toHaveBeenCalledWith(
      JSON.stringify({ message: long }, null, 2)
    )
  })

  it('shows persisted schema diagnostics after a later non-2xx response without exposing a response body', async () => {
    mountDetails({
      ...call,
      finalHttpStatus: 500,
      providerResponseDiagnostic: {
        contentType: 'application/json; charset=utf-8',
        schema: {
          field: '/data/taskId',
          rule: 'required',
          detail: 'Provider response violated a frozen OpenAPI Schema rule',
        },
        summary: {
          kind: 'object',
          byteLength: 48,
          declaredByteLength: 512,
          fields: ['data'],
        },
      },
    })
    fireEvent.click(screen.getByRole('tab', { name: 'Overview' }))
    expect(
      screen.getByText('Canvas error code').closest('div')
    ).toHaveTextContent('missing required field /data/taskId')
    expect(
      screen.queryByText(
        'Provider response violated a frozen OpenAPI Schema rule'
      )
    ).not.toBeInTheDocument()
    expect(screen.queryByText('raw-provider-body')).not.toBeInTheDocument()
    expect(screen.queryByText('secret-value')).not.toBeInTheDocument()
  })

  it('lists the results this call left unfinished or failed, with their reason, points and failed downloads', () => {
    const outcome = (
      overrides: Partial<TaskOutputOutcome>
    ): TaskOutputOutcome => ({
      outputIndex: 0,
      executionStatus: 'SUCCEEDED',
      status: 'SUCCEEDED',
      billingStatus: 'SETTLED',
      errorCode: null,
      points: '9',
      wholeRequest: false,
      recovered: false,
      retrieval: null,
      ...overrides,
    })
    mountDetails(call, [
      outcome({
        outputIndex: 0,
        executionStatus: 'CONFIRMED_FAILED',
        status: 'CONFIRMED_FAILED',
        billingStatus: 'RELEASED_FAILED',
        errorCode: 'PROVIDER_OUTPUT_MISSING',
      }),
      outcome({
        outputIndex: 1,
        retrieval: {
          step: 'DOWNLOAD',
          failures: 1,
          lastAt: '2026-11-05T15:34:31.000Z',
          lastDetails: { failure: 'TIMEOUT' },
          lastReasonCode: 'PROVIDER_OUTPUT_DOWNLOAD_FAILED',
          nextRetryAt: null,
        },
      }),
      outcome({ outputIndex: 2, recovered: true }),
      outcome({
        outputIndex: 3,
        executionStatus: 'CONFIRMED_FAILED',
        status: 'CONFIRMED_FAILED',
        billingStatus: 'RELEASED_FAILED',
        errorCode: 'PROVIDER_OUTPUT_MISSING',
        wholeRequest: true,
      }),
    ])
    const section = screen
      .getByRole('heading', { name: 'Results' })
      .closest('section') as HTMLElement
    const rows = within(section).getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent(
      'Result 1Confirmed failed · Provider returned fewer results than requested · Released after failure 9 points'
    )
    expect(
      within(rows[0] as HTMLElement).getByText('Confirmed failed')
    ).toHaveClass('text-destructive')
    expect(rows[1]).toHaveTextContent('Succeeded · Settled 9 points')
    expect(rows[1]).toHaveTextContent(
      /Result download failures: 1, last at .+: Connection timed out; then succeeded/
    )
    expect(rows[2]).toHaveTextContent(
      'Succeeded · Delivered by an administrator · Settled 9 points'
    )
    expect(rows[3]).toHaveTextContent(
      'Billed per whole request, no points of its own'
    )
  })

  it('shows where and why the last download failed and what the host answered', () => {
    const failed = (
      outputIndex: number,
      lastDetails: NonNullable<TaskOutputOutcome['retrieval']>['lastDetails']
    ): TaskOutputOutcome => ({
      outputIndex,
      executionStatus: 'CONFIRMED_FAILED',
      status: 'CONFIRMED_FAILED',
      billingStatus: 'RELEASED_FAILED',
      errorCode: 'PROVIDER_OUTPUT_DOWNLOAD_FAILED',
      points: '9',
      wholeRequest: false,
      recovered: false,
      retrieval: {
        step: 'DOWNLOAD',
        failures: 5,
        lastAt: '2026-12-27T05:29:01.000Z',
        lastDetails,
        lastReasonCode: 'PROVIDER_OUTPUT_DOWNLOAD_FAILED',
        nextRetryAt: null,
      },
    })
    const answer = '{"message":"dependency <b>failed</b>"}'
    mountDetails(call, [
      failed(0, {
        httpStatus: 424,
        host: 'files.example',
        responseBody: answer,
      }),
      failed(1, {
        failure: 'CONNECTION',
        host: 'files.example',
        errorCode: 'ECONNRESET',
      }),
    ])
    const section = screen
      .getByRole('heading', { name: 'Results' })
      .closest('section') as HTMLElement
    const rows = within(section).getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('HTTP 424 · files.example')
    expect(within(rows[0] as HTMLElement).getByText(answer)).toBeVisible()
    expect(rows[1]).toHaveTextContent(
      'Connection failed · ECONNRESET · files.example'
    )
    expect(rows[1]).not.toHaveTextContent('API provider response')
  })

  it('names the judgement as the provider response one and marks failures red', () => {
    mountDetails({
      ...call,
      upstreamErrorCode: 'InvalidParameter',
      errorCategory: 'PROVIDER_INTERNAL_ERROR',
      executionJudgement: { source: 'SYSTEM', status: 'CONFIRMED_FAILED' },
    } as typeof call)
    fireEvent.click(screen.getByRole('tab', { name: 'Overview' }))
    expect(screen.queryByText('Execution judgement')).toBeNull()
    const judgement = screen
      .getByText('Provider response judgement')
      .closest('div') as HTMLElement
    expect(within(judgement).getByText(/Confirmed failed/)).toHaveClass(
      'text-destructive'
    )
    expect(screen.getByText('InvalidParameter')).toHaveClass('text-destructive')
    expect(screen.queryByRole('heading', { name: 'Results' })).toBeNull()
  })

  it('marks a failed result red only on the call it was last submitted in', async () => {
    mocks.getCanvasTaskCalls.mockResolvedValue({
      page: 1,
      pageSize: 20,
      total: 2,
      items: [
        {
          ...call,
          localCallId: 'first',
          outputIndices: [0, 1],
          startedAt: '2026-09-06T00:00:00Z',
        },
        {
          ...call,
          localCallId: 'retry',
          outputIndices: [1],
          startedAt: '2026-09-06T00:01:00Z',
        },
      ],
    })
    // Cloud names each result's latest submission, so a retry on another page is not mistaken for this one.
    mount({
      outputs: [
        {
          outputIndex: 0,
          executionStatus: 'SUCCEEDED',
          latestSubmissionCallId: 'first',
        },
        {
          outputIndex: 1,
          executionStatus: 'CONFIRMED_FAILED',
          latestSubmissionCallId: 'retry',
        },
      ],
    })
    await screen.findAllByText(/^Submit task/)
    const rows = screen.getAllByRole('row')
    const related = rows
      .map((row) => within(row).queryAllByText(/^Result \d$/))
      .filter((cells) => cells.length)
    // First call: results 1 and 2, neither red there; retry: result 2, red.
    expect(related[0]?.map((cell) => cell.className)).toEqual(['', ''])
    expect(related[1]?.[0]).toHaveClass('text-destructive')
  })

  it('names every error code Cloud records on a result, never as an unknown category', () => {
    const outcome = (
      outputIndex: number,
      errorCode: string
    ): TaskOutputOutcome => ({
      outputIndex,
      executionStatus: 'UNKNOWN',
      status: 'UNKNOWN',
      billingStatus: 'FROZEN',
      errorCode,
      points: '9',
      wholeRequest: false,
      recovered: false,
      retrieval: null,
    })
    mountDetails(call, [
      outcome(0, 'INVALID_REQUEST'),
      outcome(2, 'PROVIDER_SUBMISSION_OUTCOME_UNKNOWN'),
    ])
    expect(screen.queryByText(/Unknown error category/)).toBeNull()
    expect(screen.getByText(/Invalid request/)).toBeVisible()
    expect(
      screen.getByText(/Unknown whether the provider accepted the submission/)
    ).toBeVisible()
  })

  it('leaves out a result whose latest submission is another call, even when that call is on another page', async () => {
    mocks.getCanvasTaskCalls.mockResolvedValue({
      page: 1,
      pageSize: 20,
      total: 21,
      items: [{ ...call, localCallId: 'first', outputIndices: [0] }],
    })
    mount({
      outputs: [
        {
          outputIndex: 0,
          executionStatus: 'CONFIRMED_FAILED',
          latestSubmissionCallId: 'on-page-2',
        },
      ],
      outcomes: [
        {
          outputIndex: 0,
          executionStatus: 'CONFIRMED_FAILED',
          status: 'CONFIRMED_FAILED',
          billingStatus: 'RELEASED_FAILED',
          errorCode: 'PROVIDER_OUTPUT_MISSING',
          points: '9',
          wholeRequest: false,
          recovered: false,
          retrieval: null,
        },
      ],
    })
    await screen.findAllByText(/^Submit task/)
    expect(screen.getByText('Result 1')).not.toHaveClass('text-destructive')
    expect(screen.queryByRole('heading', { name: 'Results' })).toBeNull()
  })
})
