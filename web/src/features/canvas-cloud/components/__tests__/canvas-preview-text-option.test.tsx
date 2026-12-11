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

// AUDIO-GENERATE-001: a text option is written freely, and its suggestions fill the text in.
function audioModel(values?: Array<{ value: string; label: string }>) {
  return {
    productKey: 'p.audio.m',
    displayName: 'm',
    capability: 'audio.generate',
    release: {
      channelId: 'c',
      execution: { providerModel: { modelId: 'm' } },
      publicInteraction: {
        defaultParams: { emotion: 'calm' },
        paramSchema: {
          options: [
            {
              key: 'emotion',
              label: 'Emotion',
              type: 'text',
              maxLength: 100,
              ...(values ? { values } : {}),
            },
          ],
        },
        referenceLimits: { supportsAudioReference: true },
      },
    },
  } as unknown as CatalogModelDefinition
}

describe('Canvas preview text option', () => {
  it('shows the default text, and a suggestion replaces it', () => {
    render(
      <CanvasPreview
        model={audioModel([{ value: 'happy', label: 'Happy' }])}
        sent={sent}
      />
    )
    const text = screen.getByRole('textbox', { name: 'Emotion' })
    expect(text).toHaveValue('calm')
    expect(text).toHaveAttribute('maxlength', '100')
    fireEvent.click(screen.getByRole('button', { name: 'Happy' }))
    expect(text).toHaveValue('happy')
    fireEvent.change(text, { target: { value: 'whispering' } })
    expect(text).toHaveValue('whispering')
  })

  it('offers no suggestions when the option has none', () => {
    render(<CanvasPreview model={audioModel()} sent={sent} />)
    expect(
      screen.queryByRole('group', { name: 'Suggested text' })
    ).not.toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Emotion' })).toHaveValue('calm')
  })
})
