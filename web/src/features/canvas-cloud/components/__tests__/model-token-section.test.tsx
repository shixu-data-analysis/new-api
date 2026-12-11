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
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { SentFields } from '../../catalog-edit-logic'
import type { CatalogModelDefinition } from '../../catalog-edit-types'
import { ModelTokenSection } from '../catalog-edit/ModelEditorSections'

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

function renderTokenSection(capability: string) {
  const draft = {
    productKey: 'test.model',
    displayName: 'Test',
    capability,
    release: {
      channelId: 'test.channel',
      execution: { providerModel: { modelId: 'test' } },
      publicInteraction: {
        paramSchema: {},
        defaultParams: {},
        referenceLimits: {},
      },
    },
  } as unknown as CatalogModelDefinition
  render(
    <ModelTokenSection
      draft={draft}
      base={null}
      sent={sent}
      catalogValues={() => []}
      errors={{}}
      set={() => undefined}
      was={() => undefined}
      usageProtocol='OPENAI_USAGE'
      onJsonError={() => undefined}
    />
  )
}

// AUDIO-GENERATE-001: an audio model is never priced by Token, even on a Channel that returns usage.
describe('Billing by Token', () => {
  it('is offered to a video model on a Channel that returns usage', () => {
    renderTokenSection('video.generate')
    expect(screen.getByText('Billing by Token')).toBeInTheDocument()
  })

  it('is not offered to an audio model', () => {
    renderTokenSection('audio.generate')
    expect(screen.queryByText('Billing by Token')).toBeNull()
  })
})
