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
