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
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'

import { writePath, type SentFields } from '../../catalog-edit-logic'
import type { CatalogModelDefinition } from '../../catalog-edit-types'
import { ModelParametersSection } from '../catalog-edit/ModelEditorSections'

// AUDIO-GENERATE-001: a field the user writes freely, such as the emotion of a read line, with suggestions.
const sent: SentFields = {
  aspectRatio: [],
  quality: [],
  apiQuality: [],
  durationSeconds: [],
  generateAudio: [],
  watermark: [],
  batchSize: [],
  background: [],
  // As IndexTTS2 sends it: inside the workflow node list.
  modelFields: [{ key: 'emotion', field: 'nodeInfoList', type: 'string' }],
}

function audioModel(
  paramSchema: Record<string, unknown>,
  defaultParams: Record<string, unknown>
) {
  return {
    productKey: 'test.audio',
    displayName: 'Test audio',
    capability: 'audio.generate',
    release: {
      channelId: 'test.channel',
      execution: { providerModel: { modelId: 'test-audio' } },
      publicInteraction: { paramSchema, defaultParams, referenceLimits: {} },
    },
  } as unknown as CatalogModelDefinition
}

function renderParameters(
  initial: CatalogModelDefinition,
  errors: Record<string, string> = {},
  fields: SentFields = sent
) {
  const latest: { draft: CatalogModelDefinition } = { draft: initial }
  function Harness() {
    const [draft, setDraft] = useState(initial)
    latest.draft = draft
    return (
      <ModelParametersSection
        draft={draft}
        base={null}
        sent={fields}
        catalogValues={() => []}
        errors={errors}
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
  return {
    schema: () => latest.draft.release.publicInteraction.paramSchema,
    defaults: () => latest.draft.release.publicInteraction.defaultParams,
  }
}

describe('a field the user writes', () => {
  it('turns a fixed value into the default text', async () => {
    const view = renderParameters(audioModel({}, { emotion: 'calm' }))
    await userEvent.click(
      screen.getByRole('button', { name: 'Let the user write' })
    )
    expect(view.schema().options).toEqual([
      { key: 'emotion', label: 'emotion', type: 'text', maxLength: 100 },
    ])
    expect(view.defaults().emotion).toBe('calm')
    expect(screen.getByLabelText('Default text')).toHaveValue('calm')
    // The row and the new option are named by the model's value, not the field that carries it.
    expect(screen.getByText('emotion')).toBeInTheDocument()
    expect(screen.getByText('Sent as nodeInfoList')).toBeInTheDocument()
  })

  it('edits the default text, the limit and the suggestions', async () => {
    const view = renderParameters(
      audioModel(
        {
          options: [
            { key: 'emotion', label: 'Emotion', type: 'text', maxLength: 100 },
          ],
        },
        { emotion: 'calm' }
      )
    )
    await userEvent.clear(screen.getByLabelText('Maximum characters'))
    await userEvent.type(screen.getByLabelText('Maximum characters'), '200')
    await userEvent.type(screen.getByLabelText('Default text'), ' voice')
    await userEvent.click(
      screen.getByRole('button', { name: 'Add a suggestion' })
    )
    await userEvent.type(screen.getByLabelText('Suggested text'), 'happy')
    expect(view.schema().options).toEqual([
      {
        key: 'emotion',
        label: 'Emotion',
        type: 'text',
        maxLength: 200,
        values: [{ value: 'happy', label: '' }],
      },
    ])
    expect(view.defaults().emotion).toBe('calm voice')
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(view.schema().options).toEqual([
      { key: 'emotion', label: 'Emotion', type: 'text', maxLength: 200 },
    ])
  })

  it('goes back to a fixed value without its default text', async () => {
    const view = renderParameters(
      audioModel(
        {
          options: [
            { key: 'emotion', label: 'Emotion', type: 'text', maxLength: 100 },
          ],
        },
        { emotion: 'calm' }
      )
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'Use a fixed value' })
    )
    expect(view.schema().options).toBeUndefined()
    expect(view.defaults().emotion).toBeUndefined()
  })

  // The model form checks suggestions by the shared rule (catalog-model-form-issues); the control shows what it found.
  it('shows what the form found about the suggestions', () => {
    renderParameters(
      audioModel(
        {
          options: [
            {
              key: 'emotion',
              label: 'Emotion',
              type: 'text',
              maxLength: 100,
              values: [{ value: 'happy', label: '' }],
            },
          ],
        },
        { emotion: 'calm' }
      ),
      { 'paramSchema.options.emotion.values': 'Name each suggestion' }
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Name each suggestion')
  })
})

// AUDIO-EMOTION-001: a number field the user sets on a slider, such as the strength of an emotion reference.
describe('a field the user slides', () => {
  const numberSent: SentFields = {
    ...sent,
    modelFields: [{ key: 'emo_weight', field: 'nodeInfoList', type: 'number' }],
  }

  it('turns a fixed number into a range around it, keeping the number as the default', async () => {
    const view = renderParameters(
      audioModel({}, { emo_weight: 0.6 }),
      {},
      numberSent
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'Let the user slide' })
    )
    expect(view.schema().options).toEqual([
      {
        key: 'emo_weight',
        label: 'emo_weight',
        type: 'number',
        min: 0,
        max: 1.2,
        step: 0.1,
      },
    ])
    expect(view.defaults().emo_weight).toBe(0.6)
  })

  it('edits the range and the default, and goes back to a fixed value', async () => {
    const view = renderParameters(
      audioModel(
        {
          options: [
            {
              key: 'emo_weight',
              label: 'Strength',
              type: 'number',
              min: 0,
              max: 1,
              step: 0.1,
            },
          ],
        },
        { emo_weight: 0.6 }
      ),
      { 'paramSchema.options.emo_weight.range': 'Bad range' },
      numberSent
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Bad range')
    fireEvent.change(screen.getByLabelText('Largest value'), {
      target: { value: '1.6' },
    })
    // Other parameters have a default too: the slider's is beside its range.
    const range = screen.getByLabelText('Largest value').closest('.grid')
    fireEvent.change(within(range as HTMLElement).getByLabelText('Default'), {
      target: { value: '0.8' },
    })
    expect(view.schema().options).toEqual([
      {
        key: 'emo_weight',
        label: 'Strength',
        type: 'number',
        min: 0,
        max: 1.6,
        step: 0.1,
      },
    ])
    expect(view.defaults().emo_weight).toBe(0.8)
    await userEvent.click(
      screen.getByRole('button', { name: 'Use a fixed value' })
    )
    expect(view.schema().options).toBeUndefined()
    expect(view.defaults().emo_weight).toBe(0.8)
  })
})

// AUDIO-EMOTION-001: any option may carry one line under its control on the canvas.
describe('an option hint', () => {
  it('is offered once the field is an option, and an emptied hint leaves the key out', () => {
    const option = {
      key: 'emotion',
      label: 'Emotion',
      type: 'text',
      maxLength: 20,
    }
    const view = renderParameters(
      audioModel({ options: [option] }, { emotion: 'calm' }),
      {
        'paramSchema.options.emotion.hint':
          'Write a hint of at most {{max}} characters',
      }
    )
    const field = screen.getByRole('textbox', {
      name: 'Hint under the control',
    })
    expect(
      screen.getByText('Write a hint of at most {{max}} characters')
    ).toBeInTheDocument()
    fireEvent.change(field, { target: { value: '两三个字最自然' } })
    expect(view.schema().options).toEqual([
      { ...option, hint: '两三个字最自然' },
    ])
    fireEvent.change(field, { target: { value: '' } })
    expect(view.schema().options).toEqual([option])
    expect(
      Object.keys((view.schema().options as Array<object>)[0])
    ).not.toContain('hint')
  })

  it('is not offered for a fixed value', () => {
    renderParameters(audioModel({}, { emotion: 'calm' }))
    expect(
      screen.queryByRole('textbox', { name: 'Hint under the control' })
    ).not.toBeInTheDocument()
  })
})
