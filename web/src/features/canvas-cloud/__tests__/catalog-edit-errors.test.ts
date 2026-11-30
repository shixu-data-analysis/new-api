/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import type { TFunction } from 'i18next'
import { describe, expect, it } from 'vitest'

import { catalogEditErrorText } from '../components/catalog-edit/catalog-edit-errors'

const t = ((key: string) => key) as unknown as TFunction

describe('catalog check messages an administrator can cause', () => {
  it.each([
    'publicInteraction.referenceLimits.maxVideoReferences must be a non-negative safe integer',
    'publicInteraction.output.marginTokens must be a non-negative integer',
  ])('names a negative number as not allowed: %s', (message) => {
    expect(catalogEditErrorText({ message }, t)).toBe(
      'It must be a non-negative integer'
    )
  })

  it('names a cap that must be above 0, whatever number was typed', () => {
    expect(
      catalogEditErrorText(
        {
          message:
            'publicInteraction.referenceLimits.maxTotalAudioVideoDurationMs must be a positive safe integer',
        },
        t
      )
    ).toBe('It must be a positive integer')
  })
})
