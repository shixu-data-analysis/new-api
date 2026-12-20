/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'

import {
  originalHoldRuleDrafts,
  type HoldRuleDrafts,
} from '../../lib/hold-rule-draft'
import type { CanvasModelPricingDetail } from '../../types'
import { HoldRuleSection } from '../HoldRuleSection'

// A Seed Audio model: the spec with a reference video holds by the video's length in its Catalog entry.
const detail = {
  pricingScopes: [
    {
      parameterCombinationId: 'video',
      parameters: { referenceVideo: true },
      catalogHoldRule: { basis: 'REFERENCE_VIDEO', seconds: 60 },
      holdRule: null,
    },
  ],
} as unknown as CanvasModelPricingDetail

let latest: HoldRuleDrafts
function Harness(props: { attempted?: boolean }) {
  const [drafts, setDrafts] = useState(() => originalHoldRuleDrafts(detail))
  latest = drafts
  return (
    <HoldRuleSection
      scopes={detail.pricingScopes}
      drafts={drafts}
      changed={false}
      attempted={props.attempted ?? false}
      onChange={(scopeId, next) =>
        setDrafts((current) => ({ ...current, [scopeId]: next }))
      }
    />
  )
}

describe('hold rule section (SEED-AUDIO-005)', () => {
  it('names the Catalog rule in the choice of a spec that holds by its Catalog entry, without inputs', () => {
    render(<Harness />)
    const choice = screen.getByRole('combobox', { name: 'Hold by' })
    expect(choice).toHaveAccessibleDescription('With reference video')
    expect(choice).toHaveTextContent(
      'Follow the catalog (The reference video length; 60 s when it is unknown)'
    )
    expect(screen.queryByLabelText('Held seconds')).toBeNull()
  })

  it('offers the spec with a reference video its length or fixed seconds, never the prompt characters', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('combobox', { name: 'Hold by' }))
    expect(
      screen.getAllByRole('option').map((option) => option.textContent)
    ).toEqual([
      'Follow the catalog (The reference video length; 60 s when it is unknown)',
      'Reference video length',
      'Fixed seconds',
    ])
  })

  it('marks seconds out of range once edited and keeps the typed value in the draft', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('combobox', { name: 'Hold by' }))
    await user.click(
      await screen.findByRole('option', { name: 'Fixed seconds' })
    )
    const seconds = screen.getByLabelText('Held seconds')
    await user.clear(seconds)
    await user.type(seconds, '4000')
    expect(seconds).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Enter a whole number of seconds from 1 to 3600'
    )
    expect(latest.video).toMatchObject({ choice: 'FIXED', seconds: '4000' })
  })
})
