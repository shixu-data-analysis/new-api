import { fireEvent, render, screen } from '@testing-library/react'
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
  media: { image: false, video: false, audio: false },
  modelFields: [],
}

function model(qualities: string[]) {
  return {
    productKey: 'p.video.m',
    displayName: 'm',
    capability: 'video.generate',
    release: {
      channelId: 'c',
      execution: { providerModel: { modelId: 'm' } },
      publicInteraction: {
        defaultParams: { quality: '720P' },
        paramSchema: {
          qualities,
          durationRange: { min: 5, max: 15, step: 1 },
          rules: [
            {
              when: { quality: ['720P'] },
              set: { durationRange: { max: 12 } },
            },
          ],
        },
        referenceLimits: { supportsTextToVideo: true },
      },
    },
  } as unknown as CatalogModelDefinition
}

describe('Canvas preview duration', () => {
  it('limits the duration by the resolution shown, also after a picked resolution is removed', () => {
    const { rerender } = render(
      <CanvasPreview model={model(['480P', '720P'])} sent={sent} />
    )
    const slider = () => screen.getByRole('slider', { name: 'Length' })
    expect(slider()).toHaveAttribute('max', '12')
    fireEvent.click(screen.getByRole('button', { name: '480P' }))
    expect(slider()).toHaveAttribute('max', '15')
    rerender(<CanvasPreview model={model(['720P'])} sent={sent} />)
    expect(slider()).toHaveAttribute('max', '12')
  })

  it('opens on the mode a new canvas node starts in, and offers the aspect ratios of the mode shown', () => {
    const modes = model(['720P'])
    const interaction = modes.release.publicInteraction
    interaction.paramSchema = {
      aspectRatios: ['16:9', '9:16'],
      rules: [
        {
          when: { mode: ['image-to-video'] },
          set: { aspectRatios: ['adaptive'] },
        },
      ],
    }
    interaction.defaultParams = { aspectRatio: '16:9' }
    interaction.referenceLimits = {
      supportsTextToVideo: true,
      supportsImageToVideo: true,
    }
    render(<CanvasPreview model={modes} sent={sent} />)
    expect(screen.getByRole('button', { name: '9:16' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Adaptive' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Image to video' }))
    expect(screen.getByRole('button', { name: 'Adaptive' })).toBeVisible()
    expect(screen.queryByRole('button', { name: '9:16' })).toBeNull()
    // The summary above the panel names the ratio as its button does, not by its catalog value.
    expect(screen.getByText('Adaptive · x1')).toBeVisible()
  })

  it('lights the nearest fixed choice when the default is not one of them', () => {
    const choices = model(['720P'])
    choices.release.publicInteraction.paramSchema = {
      qualities: ['720P'],
      durations: [5, 10, 30],
    }
    choices.release.publicInteraction.defaultParams = {
      quality: '720P',
      durationSeconds: 25,
    }
    render(<CanvasPreview model={choices} sent={sent} />)
    expect(screen.queryByRole('slider', { name: 'Length' })).toBeNull()
    expect(screen.getByRole('button', { name: '30S' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
  })
})
