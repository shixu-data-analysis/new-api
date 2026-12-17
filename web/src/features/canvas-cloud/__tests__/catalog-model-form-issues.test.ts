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
import type { TFunction } from 'i18next'
import { describe, expect, it } from 'vitest'

import type { SentFields } from '../catalog-edit-logic'
import type {
  CatalogModelDefinition,
  CurrentCatalogView,
} from '../catalog-edit-types'
import { modelFormIssues } from '../catalog-model-form-issues'

const t = ((key: string) => key) as unknown as TFunction

const sent: SentFields = {
  aspectRatio: [],
  quality: [],
  apiQuality: [],
  durationSeconds: [],
  generateAudio: [],
  watermark: [],
  batchSize: [],
  background: [],
  modelFields: [{ key: 'emotion', field: 'emotion', type: 'string' }],
}

function issuesOf(
  option: Record<string, unknown>,
  emotion: unknown = 'calm',
  referenceLimits: Record<string, unknown> = {},
  paramSchema: Record<string, unknown> = {},
  capability = 'audio.generate'
) {
  const draft = {
    productKey: 'test.audio.voice',
    displayName: 'Test audio',
    capability,
    release: {
      channelId: '',
      execution: { providerModel: { modelId: 'test-audio' } },
      publicInteraction: {
        paramSchema: {
          ...paramSchema,
          options: [{ key: 'emotion', type: 'text', ...option }],
        },
        defaultParams: { emotion },
        referenceLimits,
      },
    },
  } as unknown as CatalogModelDefinition
  const catalog = {
    bundle: { providers: [], channels: [], models: [] },
    retiredModelKeys: [],
  } as unknown as CurrentCatalogView
  return modelFormIssues(
    {
      draft,
      kind: 'edit',
      source: draft,
      others: [],
      groupChoice: '',
      newGroup: { name: '', apiKey: '' },
      catalog,
      sent,
      sizeParam: undefined,
    },
    t
  )
}

// AUDIO-GENERATE-001: the form says which part of a text option the Cloud would refuse on save.
describe('a text option in the model form', () => {
  it('takes a named option with a maximum and distinct named suggestions', () => {
    const issues = issuesOf({
      label: 'Emotion',
      maxLength: 50,
      values: [
        { value: 'calm', label: 'Calm' },
        { value: 'happy', label: 'Happy' },
      ],
    })
    expect(
      Object.keys(issues).filter((key) => key.includes('options'))
    ).toEqual([])
  })

  it('marks the name, the maximum and the suggestions it would refuse', () => {
    const issues = issuesOf({
      label: 'x'.repeat(41),
      maxLength: 0,
      values: [{ value: 'calm', label: 'Calm' }],
    })
    expect(issues['paramSchema.options.emotion.label']).toBe(
      'Write a name of at most {{max}} characters'
    )
    expect(issues['paramSchema.options.emotion.maxLength']).toBe(
      'Write a whole number from 1 to {{max}}'
    )
    // With no characters allowed, no suggestion fits.
    expect(issues['paramSchema.options.emotion.values']).toBeDefined()
  })

  it('marks a suggestion written twice or with a long name', () => {
    const twice = issuesOf({
      label: 'Emotion',
      maxLength: 50,
      values: [
        { value: 'calm', label: 'Calm' },
        { value: 'calm', label: 'Quiet' },
      ],
    })
    expect(twice['paramSchema.options.emotion.values']).toBeDefined()
    const longName = issuesOf({
      label: 'Emotion',
      maxLength: 50,
      values: [{ value: 'calm', label: 'x'.repeat(41) }],
    })
    expect(longName['paramSchema.options.emotion.values']).toBeDefined()
  })

  it('marks a default the Cloud would refuse: blank or past the maximum', () => {
    const option = { label: 'Emotion', maxLength: 2 }
    expect(issuesOf(option, 'ok')['defaultParams.emotion']).toBeUndefined()
    expect(issuesOf(option, ' ')['defaultParams.emotion']).toBe(
      'Write default text within the maximum characters'
    )
    expect(issuesOf(option, 'calm')['defaultParams.emotion']).toBe(
      'Write default text within the maximum characters'
    )
  })
})

// AUDIO-EMOTION-001: a number option's range and default, and the slots that name an audio model's reference audios.
describe('a number option and audio slots in the model form', () => {
  const slider = {
    type: 'number',
    label: 'Strength',
    min: 0,
    max: 1.6,
    step: 0.1,
  }

  it('takes a named range with a default inside it', () => {
    const issues = issuesOf(slider, 0.6)
    expect(
      Object.keys(issues).filter((key) => key.includes('emotion'))
    ).toEqual([])
  })

  it('marks a range that cannot be offered, and then leaves the default alone', () => {
    for (const range of [
      { min: 1, max: 1 },
      { step: 0 },
      { step: 2 },
      { max: Number.NaN },
    ]) {
      const issues = issuesOf({ ...slider, ...range }, 0.6)
      expect(issues['paramSchema.options.emotion.range']).toBe(
        'Write a smallest value below the largest, and a positive step no wider than the range'
      )
      expect(issues['defaultParams.emotion']).toBeUndefined()
    }
  })

  it('marks a default outside the range, a default that is not a number, and a long name', () => {
    for (const value of [2, -0.1, '0.6', undefined]) {
      expect(issuesOf(slider, value)['defaultParams.emotion']).toBe(
        'Write a default from the smallest to the largest value'
      )
    }
    expect(
      issuesOf({ ...slider, label: 'x'.repeat(41) }, 0.6)[
        'paramSchema.options.emotion.label'
      ]
    ).toBe('Write a name of at most {{max}} characters')
  })

  it('checks audio slots by the Catalog rules: roles, names, order and counts', () => {
    const key = 'referenceLimits.audioSlots'
    const voice = { role: 'voice', label: '音色', required: true }
    const emotion = { role: 'emotion', label: '情绪', required: false }
    const on = {
      supportsAudioReference: true,
      minAudioReferences: 1,
      maxAudioReferences: 2,
    }
    const issue = (limits: Record<string, unknown>) =>
      issuesOf(slider, 0.6, limits)[key]
    expect(issue({ ...on, audioSlots: [voice, emotion] })).toBeUndefined()
    const incomplete =
      'Give each slot its own role of lowercase letters, digits and hyphens, a name of at most {{max}} characters, and a hint of at most {{hint}} characters'
    for (const audioSlots of [
      [],
      [voice, { ...emotion, role: 'Emotion' }],
      [voice, { ...emotion, role: 'voice' }],
      [voice, { ...emotion, label: '' }],
      [voice, { ...emotion, hint: 'x'.repeat(101) }],
      [voice, { ...emotion, required: 'yes' }],
    ]) {
      expect(issue({ ...on, audioSlots })).toBe(incomplete)
    }
    expect(issue({ ...on, audioSlots: [emotion, voice] })).toBe(
      'List the required slots first'
    )
    expect(
      issue({
        ...on,
        maxAudioReferences: 3,
        audioSlots: [voice, emotion, { ...emotion, role: 'background' }],
      })
    ).toBe(
      'Keep at most one optional slot: each audio fills the next slot in order'
    )
    const counts =
      'Take reference audio, with the fewest reference audios at the required slots ({{required}}) and the most at the slots ({{count}})'
    expect(
      issue({ ...on, maxAudioReferences: 3, audioSlots: [voice, emotion] })
    ).toBe(counts)
    expect(
      issue({ ...on, minAudioReferences: 0, audioSlots: [voice, emotion] })
    ).toBe(counts)
    expect(
      issue({
        ...on,
        supportsAudioReference: false,
        audioSlots: [voice, emotion],
      })
    ).toBe(counts)
    expect(issue({ minAudioReferences: 0 })).toBeUndefined()
    // The Catalog check refuses slots on another kind of model; so does the form.
    const video = issuesOf(
      slider,
      0.6,
      { ...on, audioSlots: [voice, emotion] },
      {},
      'video.generate'
    )
    expect(video[key]).toBe('Only an audio model names its reference audios')
  })

  it("checks an option's hint and an audio model's prompt name", () => {
    const hintKey = 'paramSchema.options.emotion.hint'
    expect(
      issuesOf({ ...slider, hint: '建议 0.9–1.1' }, 0.6)[hintKey]
    ).toBeUndefined()
    for (const hint of [' ', 'x'.repeat(101)]) {
      expect(issuesOf({ ...slider, hint }, 0.6)[hintKey]).toBe(
        'Write a hint of at most {{max}} characters'
      )
    }
    const labelKey = 'paramSchema.promptLabel'
    expect(
      issuesOf(slider, 0.6, {}, { promptLabel: '要朗读的台词' })[labelKey]
    ).toBeUndefined()
    expect(
      issuesOf(slider, 0.6, {}, { promptLabel: 'x'.repeat(41) })[labelKey]
    ).toBe('Write a name of at most {{max}} characters')
  })

  // SEED-AUDIO-002: a blank default prompt is none, said here in the form's language.
  it("checks a separation's default prompt", () => {
    const key = 'paramSchema.defaultPrompt'
    expect(
      issuesOf(slider, 0.6, {}, { defaultPrompt: '分成人声和伴奏' })[key]
    ).toBeUndefined()
    expect(issuesOf(slider, 0.6, {}, { defaultPrompt: '  ' })[key]).toBe(
      'Fill in the default prompt'
    )
  })
})
