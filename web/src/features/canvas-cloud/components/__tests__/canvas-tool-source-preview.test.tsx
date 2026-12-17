import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { CatalogModelDefinition } from '../../catalog-edit-types'
import { CanvasPreview } from '../catalog-edit/CanvasPreview'

const sent = {
  aspectRatio: [],
  quality: [],
  apiQuality: [],
  durationSeconds: [],
  generateAudio: [],
  watermark: [],
  batchSize: [],
  background: [],
  media: { image: false, video: true, audio: false },
  modelFields: [],
}

// A depth motion capture model as DEPTH-VIDEO-001 declares it: one source video, no resolutions, up to 30 seconds.
const depthModel = {
  productKey: 'p.video.depth',
  displayName: 'RH-深度动作捕捉',
  capability: 'video.generate',
  release: {
    channelId: 'c',
    execution: { providerModel: { modelId: 'workflow-1' } },
    publicInteraction: {
      defaultParams: { durationSeconds: 5, batchSize: 1 },
      paramSchema: {
        durationRange: { min: 1, max: 30, step: 1 },
        maxBatchSize: 1,
      },
      referenceLimits: {
        supportsVideoReference: true,
        maxVideoReferences: 1,
        videoOperations: { depth: {} },
      },
    },
  },
} as unknown as CatalogModelDefinition

describe('Canvas preview of a depth motion capture model', () => {
  it('shows the toolbar depth panel with the billed source length instead of the generation panel', () => {
    render(<CanvasPreview model={depthModel} sent={sent} />)
    expect(screen.getByText('Start depth motion capture')).toBeInTheDocument()
    expect(screen.getByText('RH-深度动作捕捉')).toBeInTheDocument()
    expect(screen.getByText('10 s')).toBeInTheDocument()
    expect(screen.getByText('Start depth motion capture')).not.toHaveAttribute(
      'aria-disabled',
      'true'
    )
    expect(screen.queryByRole('group', { name: 'Video mode' })).toBeNull()
    expect(screen.queryByRole('group', { name: 'Quality tier' })).toBeNull()
  })

  it('warns when the preview source is longer than the model allows', () => {
    render(<CanvasPreview model={depthModel} sent={sent} />)
    expect(
      screen.queryByText("Longer than this model's limit of 30 seconds")
    ).toBeNull()
    fireEvent.click(
      within(
        screen.getByRole('group', { name: 'Source video (preview)' })
      ).getByRole('button', { name: '0:45' })
    )
    expect(
      screen.getByText("Longer than this model's limit of 30 seconds")
    ).toBeInTheDocument()
    // The canvas does not start an over-long source, so the preview's button looks unavailable too.
    expect(screen.getByText('Start depth motion capture')).toHaveAttribute(
      'aria-disabled',
      'true'
    )
  })

  it('explains a preview source shorter than the model minimum', () => {
    const longOnly = structuredClone(depthModel) as unknown as {
      release: {
        publicInteraction: { paramSchema: { durationRange: { min: number } } }
      }
    }
    longOnly.release.publicInteraction.paramSchema.durationRange.min = 15
    render(
      <CanvasPreview
        model={longOnly as unknown as CatalogModelDefinition}
        sent={sent}
      />
    )
    expect(
      screen.getByText("Shorter than this model's minimum of 15 seconds")
    ).toBeInTheDocument()
  })
})

// SEED-AUDIO-002: a separation on the audio node toolbar and a dub on the video node toolbar.
const separationModel = {
  productKey: 'p.audio.separate',
  displayName: 'XM-seed-audio-1.5',
  capability: 'audio.generate',
  release: {
    channelId: 'c',
    execution: { providerModel: { modelId: 'seed-audio' } },
    publicInteraction: {
      defaultParams: { durationSeconds: 10, batchSize: 1 },
      paramSchema: {
        durationRange: { min: 2, max: 360, step: 1 },
        maxBatchSize: 1,
        promptLabel: '分轨要求',
        defaultPrompt: '分成人声、伴奏和音效',
      },
      referenceLimits: {
        minPromptCharacters: 1,
        supportsAudioReference: true,
        maxAudioReferences: 1,
        audioOperations: { separate: { estimatedTracks: 3, maxTracks: 6 } },
      },
    },
  },
} as unknown as CatalogModelDefinition

const dubModel = {
  productKey: 'p.video.dub',
  displayName: 'XM-seed-audio-1.5',
  capability: 'video.generate',
  release: {
    channelId: 'c',
    execution: { providerModel: { modelId: 'seed-audio' } },
    publicInteraction: {
      defaultParams: {
        durationSeconds: 10,
        batchSize: 1,
        targetLanguage: 'en',
      },
      paramSchema: {
        durationRange: { min: 4, max: 360, step: 1 },
        maxBatchSize: 1,
        options: [
          {
            key: 'targetLanguage',
            label: '目标语言',
            type: 'enum',
            values: [
              { value: 'en', label: '英语' },
              { value: 'ja', label: '日语' },
            ],
          },
        ],
      },
      referenceLimits: {
        supportsVideoReference: true,
        maxVideoReferences: 1,
        videoOperations: { dub: {} },
      },
    },
  },
} as unknown as CatalogModelDefinition

describe('Canvas preview of a separation model', () => {
  it('shows the audio toolbar panel with its prompt, track limit and hold', () => {
    render(<CanvasPreview model={separationModel} sent={sent} />)
    expect(screen.getByText('Start separation')).toBeInTheDocument()
    expect(
      screen.getByRole('group', { name: 'Source audio (preview)' })
    ).toBeInTheDocument()
    expect(screen.getByText('分轨要求')).toBeInTheDocument()
    expect(screen.getByText('分成人声、伴奏和音效')).toBeInTheDocument()
    expect(screen.getByText('Up to 6 tracks')).toBeInTheDocument()
    expect(
      screen.getByText(
        'Holds the source length times 3 tracks and settles the seconds the upstream bills'
      )
    ).toBeInTheDocument()
    // It settles the seconds of the returned tracks, not of the source.
    expect(screen.getByText('By the actual track length')).toBeInTheDocument()
    expect(screen.queryByText('10 s')).toBeNull()
  })

  it('cannot start without its default prompt and shows track counts not filled in yet as unknown', () => {
    const interaction = separationModel.release.publicInteraction
    const unfinished = {
      ...separationModel,
      release: {
        ...separationModel.release,
        publicInteraction: {
          ...interaction,
          paramSchema: { ...interaction.paramSchema, defaultPrompt: undefined },
          referenceLimits: {
            ...interaction.referenceLimits,
            audioOperations: { separate: {} },
          },
        },
      },
    } as unknown as CatalogModelDefinition
    render(<CanvasPreview model={unfinished} sent={sent} />)
    expect(
      screen.getByText('Start separation').closest('[aria-disabled]')
    ).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByText('Fill in the default prompt')).toBeInTheDocument()
    expect(screen.getByText('Up to — tracks')).toBeInTheDocument()
    expect(
      screen.getByText(
        'Holds the source length times — tracks and settles the seconds the upstream bills'
      )
    ).toBeInTheDocument()
  })
})

describe('Canvas preview of a dubbing model', () => {
  it('shows the video toolbar panel with its target languages and billed length', () => {
    render(<CanvasPreview model={dubModel} sent={sent} />)
    expect(screen.getByText('Start dubbing')).toBeInTheDocument()
    expect(screen.getByText('目标语言')).toBeInTheDocument()
    expect(screen.getByText('2 to choose from')).toBeInTheDocument()
    expect(screen.getByText('10 s')).toBeInTheDocument()
    expect(
      screen.getByText('Per second of the source, by the price')
    ).toBeInTheDocument()
  })

  it('cannot start before its target language options are added, as the canvas cannot', () => {
    const interaction = dubModel.release.publicInteraction
    const unfinished = {
      ...dubModel,
      release: {
        ...dubModel.release,
        publicInteraction: {
          ...interaction,
          paramSchema: { ...interaction.paramSchema, options: [] },
        },
      },
    } as unknown as CatalogModelDefinition
    render(<CanvasPreview model={unfinished} sent={sent} />)
    expect(
      screen.getByText('Start dubbing').closest('[aria-disabled]')
    ).toHaveAttribute('aria-disabled', 'true')
    expect(
      screen.getByText('Add the target language options')
    ).toBeInTheDocument()
  })
})
