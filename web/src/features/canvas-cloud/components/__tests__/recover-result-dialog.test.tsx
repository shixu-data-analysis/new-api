import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  CanvasAdminResultRecoveryOptions,
  CanvasAdminTaskRecordDetail,
} from '../../types'
import { RecoverResultDialog } from '../RecoverResultDialog'

const api = vi.hoisted(() => ({
  getCanvasTaskRecoveryCharge: vi.fn(),
  requestCanvasTaskResultRecovery: vi.fn(),
}))
vi.mock('../../api', () => api)

const close = vi.fn()

function options(
  overrides: Partial<CanvasAdminResultRecoveryOptions> = {}
): CanvasAdminResultRecoveryOptions {
  return {
    mediaType: 'VIDEO',
    targets: [
      { outputIndex: 0, upstreamTaskId: 'upstream-a' },
      { outputIndex: 2, upstreamTaskId: 'upstream-c' },
    ],
    pricing: 'HELD_POINTS',
    maxTracks: null,
    heldPoints: '1400',
    ...overrides,
  }
}

function mount(resultRecovery: CanvasAdminResultRecoveryOptions | null) {
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <RecoverResultDialog
        task={{ id: 'task-1', resultRecovery } as CanvasAdminTaskRecordDetail}
        open
        onOpenChange={close}
      />
    </QueryClientProvider>
  )
}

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
          releasedOutputIndices: [],
          releasedPoints: '0',
        })
    )
    mount(
      options({
        mediaType: 'AUDIO',
        pricing: 'BILLED_SECONDS',
        targets: [{ outputIndex: 0, upstreamTaskId: null }],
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
          items: [{ outputIndex: 0, url: 'https://cdn.example.com/a.wav' }],
          billedSeconds: '18.12',
          calculatedPoints: '95',
          points: '95',
        }
      )
    )
  })

  it('warns that the real usage of a Token-billed task is unknown until the points are changed', async () => {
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
        targets: [{ outputIndex: 0, upstreamTaskId: 'upstream-a' }],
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

  it('says so when no result can be recovered any more', () => {
    mount(null)
    expect(screen.getByText('No result can be recovered now.')).toBeVisible()
    expect(
      screen.queryByRole('button', { name: 'Deliver' })
    ).not.toBeInTheDocument()
  })
})
