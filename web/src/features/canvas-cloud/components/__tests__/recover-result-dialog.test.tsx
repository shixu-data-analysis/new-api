import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  CanvasAdminResultRecoveryOptions,
  CanvasAdminTaskRecordDetail,
  CanvasAdminTaskRecoveryQuery,
} from '../../types'
import { RecoverResultDialog } from '../RecoverResultDialog'

const api = vi.hoisted(() => ({
  getCanvasTaskRecoveryCharge: vi.fn(),
  requestCanvasTaskResultRecovery: vi.fn(),
  requestCanvasTaskRecoveryQuery: vi.fn(),
  issueCanvasTaskRecoveryUpload: vi.fn(),
  uploadIssuedCanvasFile: vi.fn(),
}))
vi.mock('../../api', () => api)
const toastError = vi.hoisted(() => vi.fn())
vi.mock('sonner', () => ({ toast: { error: toastError, success: vi.fn() } }))

const close = vi.fn()

function options(
  overrides: Partial<CanvasAdminResultRecoveryOptions> = {}
): CanvasAdminResultRecoveryOptions {
  return {
    mediaType: 'VIDEO',
    targets: [
      { outputIndex: 0, upstreamTaskId: 'upstream-a', released: false },
      { outputIndex: 2, upstreamTaskId: 'upstream-c', released: false },
    ],
    pricing: 'HELD_POINTS',
    maxTracks: null,
    queryable: false,
    heldPoints: '1400',
    ...overrides,
  }
}

function mount(
  resultRecovery: CanvasAdminResultRecoveryOptions | null,
  resultRecoveryQuery: CanvasAdminTaskRecoveryQuery | null = null
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const dialog = (query: CanvasAdminTaskRecoveryQuery | null) => (
    <QueryClientProvider client={client}>
      <RecoverResultDialog
        task={
          {
            id: 'task-1',
            resultRecovery,
            resultRecoveryQuery: query,
          } as CanvasAdminTaskRecordDetail
        }
        open
        onOpenChange={close}
      />
    </QueryClientProvider>
  )
  const view = render(dialog(resultRecoveryQuery))
  return {
    client,
    refresh: (query: CanvasAdminTaskRecoveryQuery) =>
      view.rerender(dialog(query)),
  }
}

const video = {
  mediaType: 'VIDEO' as const,
  mimeType: 'video/mp4',
  sizeBytes: 12.5 * 1024 * 1024,
  widthPx: 1920,
  heightPx: 1080,
  durationMs: 5000,
}
type QueryItem = CanvasAdminTaskRecoveryQuery['items'][number]
const item = (
  outputIndex: number,
  upstreamTaskId: string,
  overrides: Partial<QueryItem> = {}
): QueryItem => ({
  outputIndex,
  upstreamTaskId,
  failureReasonCode: null,
  file: video,
  ...overrides,
})
const finished = (
  items: QueryItem[],
  overrides: Partial<CanvasAdminTaskRecoveryQuery> = {}
): CanvasAdminTaskRecoveryQuery => ({
  id: 'query-1',
  status: 'APPLIED',
  failureReasonCode: null,
  createdAt: '2026-12-31T10:00:00.000Z',
  completedAt: '2026-12-31T10:00:05.000Z',
  items,
  ...overrides,
})

const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })

describe('RecoverResultDialog', () => {
  beforeEach(() => {
    api.requestCanvasTaskResultRecovery.mockResolvedValue({})
    api.getCanvasTaskRecoveryCharge.mockImplementation(
      (_taskId: string, input: { outputIndices: number[] }) =>
        Promise.resolve({
          calculatedPoints: String(700 * input.outputIndices.length),
          maxPoints: String(700 * input.outputIndices.length),
          usageUnknown: false,
          releasedOutputIndices: input.outputIndices.length === 1 ? [2] : [],
          releasedPoints: input.outputIndices.length === 1 ? '700' : '0',
        })
    )
  })
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('delivers several results with the points Cloud worked out, each link kept with its own result', async () => {
    mount(options())
    expect(screen.queryByLabelText('Deduct points')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Deliver' })).toBeDisabled()
    expect(
      screen.getByPlaceholderText('Download link of upstream-c')
    ).toBeVisible()

    fill('Video 1', ' https://cdn.example.com/a.mp4 ')
    expect(
      await screen.findByText(
        '1 other results are not delivered; their points are released'
      )
    ).toBeVisible()
    expect(screen.getByText('Frozen 1,400 · releases 700')).toBeVisible()

    fill('Video 3', 'https://cdn.example.com/c.mp4')
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Deliver and deduct 1,400 points',
      })
    )
    await waitFor(() =>
      expect(api.requestCanvasTaskResultRecovery).toHaveBeenCalledWith(
        'task-1',
        {
          method: 'LINK',
          items: [
            { outputIndex: 0, url: 'https://cdn.example.com/a.mp4' },
            { outputIndex: 2, url: 'https://cdn.example.com/c.mp4' },
          ],
          calculatedPoints: '1400',
          points: '1400',
        }
      )
    )
    await waitFor(() => expect(close).toHaveBeenCalledWith(false))
  })

  it('refuses points above the frozen ones, and asks why the calculated points change', async () => {
    mount(options())
    fill('Video 1', 'https://cdn.example.com/a.mp4')
    await screen.findByRole('button', { name: 'Deliver and deduct 700 points' })
    fill('Deduct points', '701')
    expect(screen.getByText('Enter a whole number from 0 to 700.')).toHaveClass(
      'text-destructive'
    )
    expect(screen.getByRole('button', { name: 'Deliver' })).toBeDisabled()
    expect(
      screen.queryByLabelText('Reason for the change')
    ).not.toBeInTheDocument()

    fill('Deduct points', '0')
    expect(screen.getByText('Frozen 1,400 · releases 1,400')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Deliver' })).toBeDisabled()
    fill('Reason for the change', ' Broken picture ')
    fireEvent.click(
      screen.getByRole('button', { name: 'Deliver and deduct 0 points' })
    )
    await waitFor(() =>
      expect(api.requestCanvasTaskResultRecovery).toHaveBeenCalledWith(
        'task-1',
        expect.objectContaining({
          calculatedPoints: '700',
          points: '0',
          reason: 'Broken picture',
        })
      )
    )
  })

  it('sends nothing for an address that is not a web link', async () => {
    mount(options())
    fill('Video 1', 'ftp://cdn.example.com/a.mp4')
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Deliver and deduct 700 points',
      })
    )
    expect(screen.getByLabelText('Video 1')).toHaveAttribute(
      'aria-invalid',
      'true'
    )
    expect(api.requestCanvasTaskResultRecovery).not.toHaveBeenCalled()
  })

  it('calculates from the seconds the provider billed, or takes typed points with a reason when they are unknown', async () => {
    api.getCanvasTaskRecoveryCharge.mockImplementation(
      (_taskId: string, input: { billedSeconds?: string }) =>
        Promise.resolve({
          calculatedPoints: input.billedSeconds ? '95' : null,
          maxPoints: '700',
          usageUnknown: false,
          releasedOutputIndices: [],
          releasedPoints: '0',
        })
    )
    mount(
      options({
        mediaType: 'AUDIO',
        pricing: 'BILLED_SECONDS',
        targets: [{ outputIndex: 0, upstreamTaskId: null, released: false }],
        heldPoints: '700',
      })
    )
    fill('Download link', 'https://cdn.example.com/a.wav')
    await waitFor(() =>
      expect(screen.getByLabelText('Deduct points')).toBeEnabled()
    )
    expect(screen.getByRole('button', { name: 'Deliver' })).toBeDisabled()
    fill('Deduct points', '100')
    expect(screen.getByLabelText('Reason for the change')).toBeVisible()

    // Seconds replace what was typed.
    fill('Seconds billed by the provider', '18.12')
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Deliver and deduct 95 points',
      })
    )
    await waitFor(() =>
      expect(api.requestCanvasTaskResultRecovery).toHaveBeenCalledWith(
        'task-1',
        {
          method: 'LINK',
          items: [{ outputIndex: 0, url: 'https://cdn.example.com/a.wav' }],
          billedSeconds: '18.12',
          calculatedPoints: '95',
          points: '95',
        }
      )
    )
  })

  it('warns that the real usage of a Token-billed task is unknown until the points are changed', async () => {
    api.getCanvasTaskRecoveryCharge.mockResolvedValue({
      calculatedPoints: '700',
      maxPoints: '700',
      usageUnknown: true,
      releasedOutputIndices: [],
      releasedPoints: '0',
    })
    mount(options({ pricing: 'TOKEN_USAGE' }))
    fill('Video 1', 'https://cdn.example.com/a.mp4')
    const warning = await screen.findByText(
      'Actual usage is unknown. Check it at the provider.'
    )
    expect(warning).toHaveClass('text-destructive')
    fill('Deduct points', '600')
    expect(warning).not.toBeInTheDocument()
  })

  it('takes one link per track of a separation, in order, up to its limit', async () => {
    mount(
      options({
        mediaType: 'AUDIO',
        targets: [
          { outputIndex: 0, upstreamTaskId: 'upstream-a', released: false },
        ],
        maxTracks: 3,
      })
    )
    const add = screen.getByRole('button', { name: 'Add a track' })
    fireEvent.click(add)
    fireEvent.click(add)
    expect(
      screen.queryByRole('button', { name: 'Add a track' })
    ).not.toBeInTheDocument()
    fill('Audio 1', 'https://cdn.example.com/1.wav')
    fill('Audio 2', 'https://cdn.example.com/2.wav')
    fill('Audio 3', 'https://cdn.example.com/3.wav')
    fireEvent.click(screen.getByRole('button', { name: 'Remove Audio 1' }))
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Deliver and deduct 1,400 points',
      })
    )
    await waitFor(() =>
      expect(api.requestCanvasTaskResultRecovery).toHaveBeenCalledWith(
        'task-1',
        expect.objectContaining({
          items: [
            { outputIndex: 0, url: 'https://cdn.example.com/2.wav' },
            { outputIndex: 1, url: 'https://cdn.example.com/3.wav' },
          ],
        })
      )
    )
  })

  it('works the points out again after a conflict and keeps the links', async () => {
    mount(options())
    fill('Video 1', 'https://cdn.example.com/a.mp4')
    const submit = await screen.findByRole('button', {
      name: 'Deliver and deduct 700 points',
    })
    api.requestCanvasTaskResultRecovery.mockRejectedValueOnce({
      response: { status: 409 },
    })
    api.getCanvasTaskRecoveryCharge.mockResolvedValue({
      calculatedPoints: '650',
      maxPoints: '650',
      usageUnknown: false,
      releasedOutputIndices: [],
      releasedPoints: '0',
    })
    fireEvent.click(submit)
    expect(
      await screen.findByText(
        'The task or its points changed and were refreshed. Check them and submit again.'
      )
    ).toBeVisible()
    expect(
      await screen.findByRole('button', {
        name: 'Deliver and deduct 650 points',
      })
    ).toBeEnabled()
    expect(screen.getByLabelText('Video 1')).toHaveValue(
      'https://cdn.example.com/a.mp4'
    )
    expect(api.requestCanvasTaskResultRecovery).toHaveBeenCalledTimes(1)
    expect(close).not.toHaveBeenCalled()
  })

  describe('with uploaded files', () => {
    const file = (name: string, type = 'video/mp4', content = name) =>
      new File([content], name, { type })
    const choose = (label: string, ...files: File[]) =>
      fireEvent.change(screen.getByLabelText(new RegExp(`^${label}`)), {
        target: { files },
      })
    const open = (overrides?: Partial<CanvasAdminResultRecoveryOptions>) => {
      const view = mount(options(overrides))
      fireEvent.click(screen.getByRole('tab', { name: 'Upload files' }))
      return view
    }
    const upload = { method: 'PUT', url: 'https://storage.test', headers: {} }

    beforeEach(() => {
      URL.createObjectURL = vi.fn(() => 'blob:preview')
      URL.revokeObjectURL = vi.fn()
      api.issueCanvasTaskRecoveryUpload.mockImplementation(
        (_taskId: string, input: { fileName: string }) =>
          Promise.resolve({ fileId: `id-${input.fileName}`, upload })
      )
      api.uploadIssuedCanvasFile.mockResolvedValue(undefined)
    })

    it('gives the files to the results in order, swaps them on request and uploads them before the delivery', async () => {
      open()
      const [first, second] = [file('a.mp4'), file('b.mp4')]
      choose('Choose videos or drop them here', first, second)
      expect(screen.queryByText('Add more files')).not.toBeInTheDocument()
      expect(
        screen.getByRole('combobox', { name: 'The result a.mp4 is' })
      ).toHaveTextContent('Video 1')
      const user = userEvent.setup()
      await user.click(
        screen.getByRole('combobox', { name: 'The result a.mp4 is' })
      )
      await user.click(await screen.findByRole('option', { name: /Video 3/ }))
      await waitFor(() =>
        expect(
          screen.getByRole('combobox', { name: 'The result b.mp4 is' })
        ).toHaveTextContent('Video 1')
      )
      // Nothing leaves the computer before the request is sent.
      expect(api.issueCanvasTaskRecoveryUpload).not.toHaveBeenCalled()
      fireEvent.click(
        await screen.findByRole('button', {
          name: 'Deliver and deduct 1,400 points',
        })
      )
      await waitFor(() => expect(close).toHaveBeenCalledWith(false))
      expect(api.issueCanvasTaskRecoveryUpload).toHaveBeenCalledWith('task-1', {
        fileName: 'a.mp4',
        sizeBytes: 5,
        sha256: expect.stringMatching(/^[0-9a-f]{64}$/),
        md5: expect.stringMatching(/^[0-9a-f]{32}$/),
      })
      expect(api.uploadIssuedCanvasFile).toHaveBeenCalledWith(
        upload,
        first,
        expect.any(AbortSignal)
      )
      expect(api.requestCanvasTaskResultRecovery).toHaveBeenCalledWith(
        'task-1',
        {
          method: 'UPLOAD',
          items: [
            { outputIndex: 2, fileId: 'id-a.mp4' },
            { outputIndex: 0, fileId: 'id-b.mp4' },
          ],
          calculatedPoints: '1400',
          points: '1400',
        }
      )
    })

    it('leaves out files of another kind and files beyond the results, and says so', () => {
      open()
      choose(
        'Choose videos or drop them here',
        file('cover.png', 'image/png'),
        file('a.mp4')
      )
      expect(toastError).toHaveBeenLastCalledWith(
        'Only video files up to 512 MB can be chosen'
      )
      expect(screen.queryByText('cover.png')).not.toBeInTheDocument()
      choose('Add more files', file('b.mp4'), file('c.mp4'))
      expect(toastError).toHaveBeenLastCalledWith(
        'More files than results. The extra ones were not added.'
      )
      expect(screen.queryByText('c.mp4')).not.toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Remove a.mp4' }))
      choose('Add more files', file('c.mp4'))
      expect(
        screen.getByRole('combobox', { name: 'The result c.mp4 is' })
      ).toHaveTextContent('Video 1')
    })

    it('takes one file per track of a separation, up to its limit', async () => {
      open({
        mediaType: 'AUDIO',
        maxTracks: 2,
        targets: [{ outputIndex: 0, upstreamTaskId: null, released: false }],
      })
      choose('Choose audio files', file('voice.wav', 'audio/wav'))
      choose('Add more files', file('music.wav', 'audio/wav'))
      expect(screen.queryByText('Add more files')).not.toBeInTheDocument()
      expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
      fireEvent.click(
        await screen.findByRole('button', { name: /^Deliver and/ })
      )
      await waitFor(() =>
        expect(api.requestCanvasTaskResultRecovery).toHaveBeenCalledWith(
          'task-1',
          expect.objectContaining({
            items: [
              { outputIndex: 0, fileId: 'id-voice.wav' },
              { outputIndex: 1, fileId: 'id-music.wav' },
            ],
          })
        )
      )
    })

    it('does not upload a file again on a second try, unless Cloud no longer keeps it', async () => {
      open()
      choose('Choose videos or drop them here', file('a.mp4'))
      const send = async () => {
        const calls = api.requestCanvasTaskResultRecovery.mock.calls.length
        const button = await screen.findByRole('button', {
          name: 'Deliver and deduct 700 points',
        })
        await waitFor(() => expect(button).toBeEnabled())
        fireEvent.click(button)
        await waitFor(() =>
          expect(api.requestCanvasTaskResultRecovery).toHaveBeenCalledTimes(
            calls + 1
          )
        )
      }
      api.requestCanvasTaskResultRecovery
        .mockRejectedValueOnce(new Error('offline'))
        .mockRejectedValueOnce({
          response: {
            status: 409,
            data: { message: 'RECOVERY_UPLOAD_EXPIRED' },
          },
        })
      await send()
      expect(
        await screen.findByText('Submission failed. Please try again.')
      ).toBeVisible()
      await send()
      expect(api.issueCanvasTaskRecoveryUpload).toHaveBeenCalledTimes(1)
      await screen.findByText(/The task or its points changed/)
      await send()
      expect(api.issueCanvasTaskRecoveryUpload).toHaveBeenCalledTimes(2)
    })

    it('delivers nothing after the dialog closed during an upload', async () => {
      let finish = () => {}
      api.uploadIssuedCanvasFile.mockReturnValue(
        new Promise<void>((resolve) => {
          finish = resolve
        })
      )
      open()
      choose('Choose videos or drop them here', file('a.mp4'))
      fireEvent.click(
        await screen.findByRole('button', {
          name: 'Deliver and deduct 700 points',
        })
      )
      expect(
        await screen.findByText('Uploading file 1 of 1…')
      ).toBeInTheDocument()
      await waitFor(() => expect(api.uploadIssuedCanvasFile).toHaveBeenCalled())
      cleanup()
      expect(api.uploadIssuedCanvasFile.mock.calls[0][2].aborted).toBe(true)
      finish()
      await new Promise((resolve) => setTimeout(resolve, 20))
      expect(api.requestCanvasTaskResultRecovery).not.toHaveBeenCalled()
    })
  })

  describe('by provider task ID', () => {
    const queryable = options({ queryable: true })

    it('looks the IDs up, shows what was found and delivers the chosen results from the query', async () => {
      const { refresh, client } = mount(queryable)
      const pending = { ...finished([]), status: 'PENDING' as const }
      api.requestCanvasTaskRecoveryQuery.mockResolvedValue({
        id: 'task-1',
        resultRecoveryQuery: pending,
      })
      expect(screen.getByLabelText('Video 1')).toHaveValue('upstream-a')
      fill('Video 3', ' found-c ')
      fireEvent.click(screen.getByRole('button', { name: 'Look up results' }))
      await waitFor(() =>
        expect(api.requestCanvasTaskRecoveryQuery).toHaveBeenCalledWith(
          'task-1',
          [
            { outputIndex: 0, upstreamTaskId: 'upstream-a' },
            { outputIndex: 2, upstreamTaskId: 'found-c' },
          ]
        )
      )
      // The task record, which the page watches until the query ends, carries the waiting query.
      await waitFor(() =>
        expect(
          client.getQueryData(['canvas-cloud', 'task-record', 'task-1'])
        ).toMatchObject({ resultRecoveryQuery: { status: 'PENDING' } })
      )
      refresh(pending)
      expect(screen.getByRole('button', { name: 'Querying...' })).toBeDisabled()

      refresh(finished([item(0, 'upstream-a'), item(2, 'found-c')]))
      expect(
        screen.getAllByText('MP4 · 1920×1080 · 12.5 MB · 5 s')
      ).toHaveLength(2)
      expect(
        await screen.findByRole('button', {
          name: 'Deliver and deduct 1,400 points',
        })
      ).toBeEnabled()
      fireEvent.click(screen.getByRole('checkbox', { name: 'Deliver Video 3' }))
      fireEvent.click(
        await screen.findByRole('button', {
          name: 'Deliver and deduct 700 points',
        })
      )
      await waitFor(() =>
        expect(api.requestCanvasTaskResultRecovery).toHaveBeenCalledWith(
          'task-1',
          {
            method: 'UPSTREAM_ID',
            queryId: 'query-1',
            outputIndices: [0],
            calculatedPoints: '700',
            points: '700',
          }
        )
      )
    })

    it('hides an outcome when its ID changes, and says why a result has no file', () => {
      mount(
        queryable,
        finished([
          item(0, 'upstream-a', {
            file: null,
            failureReasonCode: 'PROVIDER_RESULT_NOT_READY',
          }),
          item(2, 'upstream-c', {
            file: null,
            failureReasonCode: 'PROVIDER_REPORTED_FAILURE',
          }),
        ])
      )
      expect(
        screen.getByText('Still generating. The system keeps checking.')
      ).not.toHaveClass('text-destructive')
      const failed = screen.getByText(
        'The API provider reports that the task failed'
      )
      expect(failed).toHaveClass('text-destructive')
      for (const box of screen.getAllByRole('checkbox')) {
        expect(box).toHaveAttribute('aria-disabled', 'true')
      }
      expect(screen.queryByLabelText('Deduct points')).not.toBeInTheDocument()
      fill('Video 3', 'other')
      expect(failed).not.toBeInTheDocument()
    })

    it('refuses an empty ID and one of another task', async () => {
      mount(
        options({
          queryable: true,
          targets: [{ outputIndex: 0, upstreamTaskId: null, released: false }],
        })
      )
      fireEvent.click(screen.getByRole('button', { name: 'Look up results' }))
      expect(screen.getByText('Enter an upstream task ID')).toHaveClass(
        'text-destructive'
      )
      expect(api.requestCanvasTaskRecoveryQuery).not.toHaveBeenCalled()

      api.requestCanvasTaskRecoveryQuery.mockRejectedValue({
        response: {
          status: 409,
          data: {
            code: 'INVALID_STATE_TRANSITION',
            message: 'UPSTREAM_TASK_OF_ANOTHER_TASK',
          },
        },
      })
      fill('Provider task ID to look up', 'theirs')
      fireEvent.click(screen.getByRole('button', { name: 'Look up results' }))
      expect(
        await screen.findByText(
          'This ID belongs to another task and cannot be used'
        )
      ).toBeVisible()
      expect(
        screen.getByLabelText('Provider task ID to look up')
      ).toHaveAttribute('aria-invalid', 'true')
    })

    it('settles usage above the frozen points as calculated, and caps changed points at the frozen ones', async () => {
      api.getCanvasTaskRecoveryCharge.mockResolvedValue({
        calculatedPoints: '1000',
        maxPoints: '900',
        usageUnknown: false,
        releasedOutputIndices: [],
        releasedPoints: '0',
      })
      mount(
        options({
          queryable: true,
          pricing: 'BILLED_SECONDS',
          heldPoints: '900',
          targets: [
            { outputIndex: 0, upstreamTaskId: 'upstream-a', released: false },
          ],
        }),
        finished([item(0, 'upstream-a')])
      )
      expect(
        await screen.findByText('Frozen 900 · deducts 100 more')
      ).toBeVisible()
      // The query read the seconds, so nobody enters them.
      expect(
        screen.queryByLabelText('Seconds billed by the provider')
      ).not.toBeInTheDocument()
      fill('Deduct points', '950')
      expect(
        screen.getByText('Enter a whole number from 0 to 900.')
      ).toBeVisible()
      fill('Deduct points', '1000')
      expect(
        screen.getByRole('button', { name: 'Deliver and deduct 1,000 points' })
      ).toBeEnabled()
      expect(
        screen.queryByLabelText('Reason for the change')
      ).not.toBeInTheDocument()
    })

    it('picks among the tracks one ID returned for a separation', async () => {
      mount(
        options({
          mediaType: 'AUDIO',
          queryable: true,
          maxTracks: 4,
          targets: [
            { outputIndex: 0, upstreamTaskId: 'upstream-a', released: false },
          ],
        }),
        finished([0, 1, 2].map((index) => item(index, 'upstream-a')))
      )
      fireEvent.click(screen.getByRole('checkbox', { name: 'Deliver Audio 2' }))
      fireEvent.click(
        await screen.findByRole('button', {
          name: 'Deliver and deduct 1,400 points',
        })
      )
      await waitFor(() =>
        expect(api.requestCanvasTaskResultRecovery).toHaveBeenCalledWith(
          'task-1',
          expect.objectContaining({ outputIndices: [0, 2] })
        )
      )
    })

    it('keeps links available beside the lookup', async () => {
      mount(queryable, finished([item(0, 'upstream-a')]))
      fireEvent.click(screen.getByRole('tab', { name: 'Enter links' }))
      expect(screen.queryByLabelText('Deduct points')).not.toBeInTheDocument()
      fill('Video 1', 'https://cdn.example.com/a.mp4')
      fireEvent.click(
        await screen.findByRole('button', {
          name: 'Deliver and deduct 700 points',
        })
      )
      await waitFor(() =>
        expect(api.requestCanvasTaskResultRecovery).toHaveBeenCalledWith(
          'task-1',
          expect.objectContaining({ method: 'LINK' })
        )
      )
    })
  })

  describe('results whose points were released', () => {
    const nothing = {
      calculatedPoints: '0',
      maxPoints: '0',
      usageUnknown: false,
      releasedOutputIndices: [] as number[],
      releasedPoints: '0',
    }

    it('delivers them free of charge, without points or seconds to enter', async () => {
      api.getCanvasTaskRecoveryCharge.mockResolvedValue(nothing)
      mount(
        options({
          pricing: 'BILLED_SECONDS',
          heldPoints: '0',
          targets: [
            { outputIndex: 0, upstreamTaskId: 'upstream-a', released: true },
          ],
        })
      )
      fill('Download link', 'https://cdn.example.com/a.mp4')
      expect(
        await screen.findByText(/^Delivered free of charge\./)
      ).toBeVisible()
      expect(screen.queryByLabelText('Deduct points')).not.toBeInTheDocument()
      expect(
        screen.queryByLabelText('Seconds billed by the provider')
      ).not.toBeInTheDocument()
      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Deliver' })).toBeEnabled()
      )
      fireEvent.click(screen.getByRole('button', { name: 'Deliver' }))
      await waitFor(() =>
        expect(api.requestCanvasTaskResultRecovery).toHaveBeenCalledWith(
          'task-1',
          {
            method: 'LINK',
            items: [{ outputIndex: 0, url: 'https://cdn.example.com/a.mp4' }],
            calculatedPoints: '0',
            points: '0',
          }
        )
      )
    })

    it('says so when a free delivery releases the points of another result, and asks for points once one still holds them', async () => {
      api.getCanvasTaskRecoveryCharge.mockImplementation(
        (_taskId: string, input: { outputIndices: number[] }) =>
          Promise.resolve(
            input.outputIndices.includes(2)
              ? { ...nothing, calculatedPoints: '700', maxPoints: '700' }
              : {
                  ...nothing,
                  releasedOutputIndices: [2],
                  releasedPoints: '700',
                }
          )
      )
      mount(
        options({
          heldPoints: '700',
          targets: [
            { outputIndex: 0, upstreamTaskId: 'upstream-a', released: true },
            { outputIndex: 2, upstreamTaskId: 'upstream-c', released: false },
          ],
        })
      )
      fill('Video 1', 'https://cdn.example.com/a.mp4')
      expect(
        await screen.findByText(
          '1 other results are not delivered; their points are released'
        )
      ).toBeVisible()
      expect(screen.getByText(/^Delivered free of charge\./)).toBeVisible()
      fill('Video 3', 'https://cdn.example.com/c.mp4')
      expect(
        await screen.findByRole('button', {
          name: 'Deliver and deduct 700 points',
        })
      ).toBeEnabled()
      expect(screen.getByLabelText('Deduct points')).toHaveValue('700')
    })
  })

  it('says so when no result can be recovered any more', () => {
    mount(null)
    expect(screen.getByText('No result can be recovered now.')).toBeVisible()
    expect(
      screen.queryByRole('button', { name: 'Deliver' })
    ).not.toBeInTheDocument()
  })
})
