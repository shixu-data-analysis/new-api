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
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'

import { writePath, type SentFields } from '../../catalog-edit-logic'
import type { CatalogModelDefinition } from '../../catalog-edit-types'
import { pricingScopeLabel, pricingSpecName } from '../../pricing-scope-label'
import { ModelParametersSection } from '../catalog-edit/ModelEditorSections'

// SEED-AUDIO-003: an audio model whose upstream decides the length holds paramSchema.heldSeconds, and its two priced
// specifications read 普通 and 含参考视频.
const sent: SentFields = {
  aspectRatio: [],
  quality: [],
  apiQuality: [],
  durationSeconds: [],
  generateAudio: [],
  watermark: [],
  batchSize: [],
  background: [],
  modelFields: [],
}

function audioModel(paramSchema: Record<string, unknown>) {
  return {
    productKey: 'test.audio',
    displayName: 'Test audio',
    capability: 'audio.generate',
    release: {
      channelId: 'test.channel',
      execution: { providerModel: { modelId: 'test-audio' } },
      publicInteraction: {
        paramSchema,
        defaultParams: { batchSize: 1 },
        referenceLimits: {},
      },
    },
  } as unknown as CatalogModelDefinition
}

function renderParameters(initial: CatalogModelDefinition) {
  const latest: { draft: CatalogModelDefinition } = { draft: initial }
  function Harness() {
    const [draft, setDraft] = useState(initial)
    latest.draft = draft
    return (
      <ModelParametersSection
        draft={draft}
        base={null}
        sent={sent}
        catalogValues={() => []}
        errors={{}}
        set={(keys, value) =>
          setDraft((current) =>
            writePath(
              current,
              ['release', 'publicInteraction', ...keys].join('\u0000'),
              value
            )
          )
        }
        was={() => undefined}
      />
    )
  }
  render(<Harness />)
  return { schema: () => latest.draft.release.publicInteraction.paramSchema }
}

describe('Held seconds of an audio model without a length', () => {
  it('shows the declared seconds and edits them', async () => {
    const view = renderParameters(
      audioModel({ maxBatchSize: 1, heldSeconds: 60 })
    )
    const field = screen.getByLabelText('Held seconds')
    expect(field).toHaveValue(60)
    await userEvent.clear(field)
    await userEvent.type(field, '30')
    expect(view.schema().heldSeconds).toBe(30)
  })

  it('is not offered to a model that declares a length', () => {
    renderParameters(
      audioModel({
        maxBatchSize: 1,
        durationRange: { min: 4, max: 60, step: 1 },
      })
    )
    expect(screen.queryByLabelText('Held seconds')).toBeNull()
  })
})

// SEED-AUDIO-005: paramSchema.holdBasis, what such a model holds by instead of its held seconds.
describe('Hold basis of an audio model that holds seconds', () => {
  function videoAudioModel(paramSchema: Record<string, unknown>) {
    const model = audioModel(paramSchema)
    model.release.publicInteraction.referenceLimits = { maxVideoReferences: 1 }
    return model
  }

  it('writes the reference video switch and the characters per second as one object, and leaves it out once both are cleared', async () => {
    const user = userEvent.setup()
    const view = renderParameters(
      videoAudioModel({ maxBatchSize: 1, heldSeconds: 60 })
    )
    const reference = screen.getByRole('switch', {
      name: 'Hold specs with a reference video by the reference video length',
    })
    await user.click(reference)
    expect(view.schema().holdBasis).toEqual({ referenceVideo: true })
    const rate = screen.getByLabelText(
      'Hold by prompt characters: characters per second'
    )
    await user.type(rate, '4')
    expect(view.schema().holdBasis).toEqual({
      referenceVideo: true,
      charactersPerSecond: 4,
    })
    await user.click(reference)
    await user.clear(rate)
    expect(view.schema()).not.toHaveProperty('holdBasis')
  })

  it('offers the reference video switch only to a model that takes a video, and nothing without held seconds', () => {
    renderParameters(audioModel({ maxBatchSize: 1, heldSeconds: 60 }))
    expect(screen.queryByRole('switch')).toBeNull()
    expect(
      screen.getByLabelText('Hold by prompt characters: characters per second')
    ).toBeInTheDocument()
    cleanup()
    renderParameters(videoAudioModel({ maxBatchSize: 1 }))
    expect(
      screen.queryByLabelText(
        'Hold by prompt characters: characters per second'
      )
    ).toBeNull()
  })
})

describe('Specifications priced by reference video', () => {
  const t = (key: string, options?: Record<string, unknown>) =>
    key === '{{label}}: ' ? `${String(options?.label)}: ` : key

  it('name themselves without a parameter label', () => {
    expect(
      pricingScopeLabel(
        { key: 'referenceVideo=false', parameters: { referenceVideo: false } },
        t
      )
    ).toBe('Without reference video')
    expect(
      pricingScopeLabel(
        { key: 'referenceVideo=true', parameters: { referenceVideo: true } },
        t
      )
    ).toBe('With reference video')
    expect(
      pricingScopeLabel(
        { key: 'quality=720P', parameters: { quality: '720P' } },
        t
      )
    ).toBe('Quality: 720P')
  })

  it('read the same on the model cards', () => {
    expect(pricingSpecName({ referenceVideo: true }, t)).toBe(
      'With reference video'
    )
    expect(pricingSpecName({ quality: '720P' }, t)).toBe('720P')
    expect(pricingSpecName({}, t)).toBe('')
  })
})
