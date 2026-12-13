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

// AUDIO-EMOTION-001: a number option is a slider with its value beside it, as the canvas shows it.
const model = {
  productKey: 'p.audio.m',
  displayName: 'm',
  capability: 'audio.generate',
  release: {
    channelId: 'c',
    execution: { providerModel: { modelId: 'm' } },
    publicInteraction: {
      defaultParams: { speechSpeed: 1 },
      paramSchema: {
        options: [
          {
            key: 'speechSpeed',
            label: 'Speed',
            type: 'number',
            min: 0.5,
            max: 2,
            step: 0.1,
          },
        ],
      },
      referenceLimits: { supportsAudioReference: true },
    },
  },
} as unknown as CatalogModelDefinition

describe('Canvas preview number option', () => {
  it('slides from the default within the range and shows the step’s decimals', () => {
    render(<CanvasPreview model={model} sent={sent} />)
    const slider = screen.getByRole('slider', { name: 'Speed' })
    expect(slider).toHaveAttribute('min', '0.5')
    expect(slider).toHaveAttribute('max', '2')
    expect(slider).toHaveAttribute('step', '0.1')
    expect(screen.getByText('1.0')).toBeInTheDocument()
    fireEvent.change(slider, { target: { value: '1.3' } })
    expect(screen.getByText('1.3')).toBeInTheDocument()
  })
})

// AUDIO-EMOTION-001: the preview names an audio model's audios and prompt, and shows each option's hint.
describe('Canvas preview names from the model', () => {
  it('lists the audio slots in order, the prompt name and an option hint', () => {
    const interaction = model.release.publicInteraction
    const named = {
      ...model,
      release: {
        ...model.release,
        publicInteraction: {
          ...interaction,
          paramSchema: {
            promptLabel: '要朗读的台词',
            options: [
              {
                ...(interaction.paramSchema.options as object[])[0],
                hint: '建议 0.9–1.1',
              },
            ],
          },
          referenceLimits: {
            supportsAudioReference: true,
            minAudioReferences: 1,
            maxAudioReferences: 2,
            audioSlots: [
              { role: 'voice', label: '音色', required: true },
              {
                role: 'emotion',
                label: '情绪',
                required: false,
                hint: '可不加',
              },
            ],
          },
        },
      },
    } as unknown as CatalogModelDefinition
    render(<CanvasPreview model={named} sent={sent} />)
    expect(
      screen.getByText(
        'Reference audio, in order: 音色; 情绪 (optional): 可不加'
      )
    ).toBeInTheDocument()
    expect(
      screen.getByText('The prompt box asks for 要朗读的台词')
    ).toBeInTheDocument()
    expect(screen.getByText('建议 0.9–1.1')).toBeInTheDocument()
  })

  it('shows neither line for a model that names nothing', () => {
    render(<CanvasPreview model={model} sent={sent} />)
    expect(
      screen.queryByText(/^Reference audio, in order:/)
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText(/^The prompt box asks for/)
    ).not.toBeInTheDocument()
  })
})
