/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import type { TFunction } from 'i18next'
import { describe, expect, it } from 'vitest'

import {
  catalogEditErrorText,
  catalogErrorField,
} from '../components/catalog-edit/catalog-edit-errors'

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

  // DEPTH-VIDEO-001: the shared validator's depth model messages.
  it.each([
    [
      "Model rh.video.depth declares videoOperations.depth; it must not set paramSchema.qualities, since the result's size follows the source",
      'A depth motion capture model takes exactly one reference video and no images, audio or prompt, keeps the other video modes off, makes one result, limits the source length only by its duration range in steps of 1 second and lists no resolutions',
    ],
    [
      'Model rh.video.depth.referenceLimits.videoOperations must declare only one operation',
      'A model can serve only one video toolbar operation',
    ],
  ])(
    'explains a depth model refusal on the video operation field: %s',
    (message, text) => {
      expect(catalogEditErrorText({ message }, t)).toBe(text)
      expect(catalogErrorField({ message })).toBe(
        'referenceLimits.videoOperations'
      )
    }
  )
})
