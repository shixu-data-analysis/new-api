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
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'

import { writePath, type SentFields } from '../../catalog-edit-logic'
import type { CatalogModelDefinition } from '../../catalog-edit-types'
import { ModelMediaSection } from '../catalog-edit/ModelEditorSections'

// GENERATION-FEEDBACK-001: the video column can cap the reference videos at the output length.
const sent = {} as SentFields

function renderMedia(video: Record<string, unknown>, audio = false) {
  const initial = {
    productKey: 'test.video',
    displayName: 'Test video',
    capability: 'video.generate',
    release: {
      channelId: 'test.channel',
      execution: { providerModel: { modelId: 'test-video' } },
      publicInteraction: {
        paramSchema: {},
        defaultParams: {},
        referenceLimits: {},
        mediaConstraints: { video },
      },
    },
  } as unknown as CatalogModelDefinition
  const latest: { draft: CatalogModelDefinition } = { draft: initial }
  function Harness() {
    const [draft, setDraft] = useState(initial)
    latest.draft = draft
    return (
      <ModelMediaSection
        draft={draft}
        base={null}
        sent={sent}
        accepted={{ reference: true, video: true, audio }}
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
  return () =>
    (
      latest.draft.release.publicInteraction as unknown as {
        mediaConstraints: { video: Record<string, unknown> }
      }
    ).mediaConstraints.video
}

describe('total within output length', () => {
  it('turns on as true and off by leaving the field out', async () => {
    const video = renderMedia({ maxTotalDurationMs: 15000 })
    const toggle = screen.getByRole('switch', {
      name: 'No output length check',
    })
    expect(toggle).not.toBeChecked()

    await userEvent.click(toggle)
    expect(video().totalDurationWithinOutput).toBe(true)
    expect(
      screen.getByRole('switch', { name: 'Blocked before submitting' })
    ).toBeChecked()

    await userEvent.click(
      screen.getByRole('switch', { name: 'Blocked before submitting' })
    )
    expect('totalDurationWithinOutput' in video()).toBe(false)
    expect(video().maxTotalDurationMs).toBe(15000)
  })

  it('offers the switch only in the video column', () => {
    renderMedia({ totalDurationWithinOutput: true })
    expect(screen.getAllByRole('switch')).toHaveLength(1)
    expect(
      screen.getByRole('row', { name: /Total within output length/ })
    ).toHaveTextContent('—')
  })
})

// MEDIA-OUTPUT-TOTAL-DURATION-001: reference videos and the output together, typed in seconds and stored in milliseconds.
describe('total with output', () => {
  it('offers the cap only in the video column and stores milliseconds', async () => {
    const video = renderMedia({ maxTotalDurationMs: 15000 })
    const row = screen.getByRole('row', {
      name: /Longest total with output \(seconds\)/,
    })
    const inputs = row.querySelectorAll('input')
    expect(inputs).toHaveLength(1)
    expect(row).toHaveTextContent('—')

    await userEvent.type(inputs[0], '30')
    expect(video().maxTotalDurationWithOutputMs).toBe(30000)
    await userEvent.clear(inputs[0])
    expect('maxTotalDurationWithOutputMs' in video()).toBe(false)
  })
})

// MEDIA-PIXEL-AV-LIMITS-001: the pixel count of one image or video frame; audio has none.
describe('pixel count', () => {
  it('shows the pixel rows for images and video, not for audio', () => {
    renderMedia({ minPixels: 409600, maxPixels: 927408 }, true)
    const most = screen.getByRole('row', {
      name: /Most pixels \(width × height\)/,
    })
    expect(most.querySelectorAll('input')).toHaveLength(2)
    expect(most).toHaveTextContent('—')
    expect(
      screen.getByRole('row', { name: /Fewest pixels \(width × height\)/ })
    ).toBeInTheDocument()
  })
})
