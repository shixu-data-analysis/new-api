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

function issuesOf(option: Record<string, unknown>, emotion: unknown = 'calm') {
  const draft = {
    productKey: 'test.audio.voice',
    displayName: 'Test audio',
    capability: 'audio.generate',
    release: {
      channelId: '',
      execution: { providerModel: { modelId: 'test-audio' } },
      publicInteraction: {
        paramSchema: { options: [{ key: 'emotion', type: 'text', ...option }] },
        defaultParams: { emotion },
        referenceLimits: {},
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
