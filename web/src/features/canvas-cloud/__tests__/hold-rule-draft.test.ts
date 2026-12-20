/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { describe, expect, it } from 'vitest'

import {
  holdRuleChanges,
  holdRuleChoices,
  holdRuleDraftErrors,
  holdRuleDraftsInvalid,
  holdRuleScopes,
  originalHoldRuleDrafts,
} from '../lib/hold-rule-draft'
import type { CanvasModelPricingDetail } from '../types'

// A Seed Audio model: a spec without and one with a reference video; the second holds by its own fixed rule.
function detail(): CanvasModelPricingDetail {
  return {
    pricingScopes: [
      {
        parameterCombinationId: 'plain',
        parameters: { referenceVideo: false },
        catalogHoldRule: { basis: 'FIXED', seconds: 60 },
        holdRule: null,
      },
      {
        parameterCombinationId: 'video',
        parameters: { referenceVideo: true },
        catalogHoldRule: { basis: 'REFERENCE_VIDEO', seconds: 60 },
        holdRule: { basis: 'FIXED', seconds: 90 },
      },
      {
        parameterCombinationId: 'other',
        parameters: {},
        catalogHoldRule: null,
      },
    ],
  } as unknown as CanvasModelPricingDetail
}
const scopes = () => holdRuleScopes(detail(), 'SECOND')
const scope = (id: string) => {
  const found = scopes().find((item) => item.parameterCombinationId === id)
  if (!found) throw new Error(`No spec ${id}`)
  return found
}

describe('hold rule drafts (SEED-AUDIO-005)', () => {
  it('edits only the specs of a per-second price that hold seconds', () => {
    expect(scopes().map((scope) => scope.parameterCombinationId)).toEqual([
      'plain',
      'video',
    ])
    expect(holdRuleScopes(detail(), 'REQUEST')).toEqual([])
  })

  it('offers the video length only with a reference video and the prompt characters only without', () => {
    expect(holdRuleChoices(scope('plain'))).toEqual([
      'CATALOG',
      'PROMPT_CHARACTERS',
      'FIXED',
    ])
    expect(holdRuleChoices(scope('video'))).toEqual([
      'CATALOG',
      'REFERENCE_VIDEO',
      'FIXED',
    ])
  })

  it('starts each spec from its own rule, or from the Catalog numbers when it has none', () => {
    expect(originalHoldRuleDrafts(detail())).toEqual({
      plain: { choice: 'CATALOG', seconds: '60', charactersPerSecond: '' },
      video: { choice: 'FIXED', seconds: '90', charactersPerSecond: '' },
    })
  })

  it('names the seconds or the characters per second the shared check refuses', () => {
    expect(
      holdRuleDraftErrors(scope('plain'), {
        choice: 'FIXED',
        seconds: '0',
        charactersPerSecond: '',
      })
    ).toEqual({
      seconds: {
        message: 'Enter a whole number of seconds from 1 to {{max}}',
        max: 3600,
      },
    })
    expect(
      holdRuleDraftErrors(scope('plain'), {
        choice: 'FIXED',
        seconds: '1.5',
        charactersPerSecond: '',
      })
    ).toHaveProperty('seconds')
    expect(
      holdRuleDraftErrors(scope('plain'), {
        choice: 'PROMPT_CHARACTERS',
        seconds: '60',
        charactersPerSecond: '4.55',
      })
    ).toEqual({
      charactersPerSecond: {
        message:
          'Enter 0.1 to {{max}} characters per second, with one decimal at most',
        max: 50,
      },
    })
    expect(
      holdRuleDraftErrors(scope('plain'), {
        choice: 'PROMPT_CHARACTERS',
        seconds: '60',
        charactersPerSecond: '4.5',
      })
    ).toEqual({})
    expect(
      holdRuleDraftErrors(scope('plain'), {
        choice: 'CATALOG',
        seconds: '',
        charactersPerSecond: '',
      })
    ).toEqual({})
  })

  it('lists the valid rules that differ from the published ones, null returning to the Catalog', () => {
    const drafts = {
      plain: {
        choice: 'PROMPT_CHARACTERS' as const,
        seconds: '60',
        charactersPerSecond: '4.5',
      },
      video: {
        choice: 'CATALOG' as const,
        seconds: '90',
        charactersPerSecond: '',
      },
    }
    expect(holdRuleChanges(scopes(), drafts)).toEqual({
      plain: {
        basis: 'PROMPT_CHARACTERS',
        seconds: 60,
        charactersPerSecond: 4.5,
      },
      video: null,
    })
    expect(holdRuleChanges(scopes(), originalHoldRuleDrafts(detail()))).toEqual(
      {}
    )
  })

  it('leaves an invalid draft out of the changes and reports it', () => {
    const drafts = {
      ...originalHoldRuleDrafts(detail()),
      plain: {
        choice: 'FIXED' as const,
        seconds: '4000',
        charactersPerSecond: '',
      },
    }
    expect(holdRuleChanges(scopes(), drafts)).toEqual({})
    expect(holdRuleDraftsInvalid(scopes(), drafts)).toBe(true)
    expect(
      holdRuleDraftsInvalid(scopes(), originalHoldRuleDrafts(detail()))
    ).toBe(false)
  })
})
