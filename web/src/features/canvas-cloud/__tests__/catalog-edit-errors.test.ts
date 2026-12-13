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

  // TEXT-IMAGE-INPUT-001: a material the model takes must reach the upstream.
  it('names the material a model takes that its interface does not send, at the model limit', () => {
    const failure = {
      message: 'Catalog bundle validation failed',
      diagnostics: [
        {
          jsonPath: '$.models[0].release.publicInteraction.referenceLimits',
          valueSummary:
            'Model a takes image references, but its Profile chat@1.0.0 declares no advanced.media.image.delivery',
        },
      ],
    }
    expect(catalogEditErrorText(failure, t)).toBe(
      'This model takes images, but its interface configuration does not send them; set the image delivery and where the request puts them, or turn image references off'
    )
    expect(catalogErrorField(failure)).toBe(
      'referenceLimits.maxImageReferences'
    )
  })

  // AUDIO-EMOTION-001: a Profile reading audios by role reads every slot's role.
  it('names the audio slot whose role the interface does not read, at the slots', () => {
    const failure = {
      message: 'Catalog bundle validation failed',
      diagnostics: [
        {
          jsonPath: '$.models[0].release.publicInteraction.referenceLimits',
          valueSummary:
            'Model a declares the audio slot mood, but the submit request of its Profile tts@1.0.0 reads no audio with that role',
        },
      ],
    }
    const named = ((key: string, values?: { role?: string }) =>
      key.replace('{{role}}', values?.role ?? '')) as unknown as TFunction
    expect(catalogEditErrorText(failure, named)).toBe(
      'The interface configuration reads no audio with the slot role mood; change the slot role or read that role in the request'
    )
    expect(catalogErrorField(failure)).toBe('referenceLimits.audioSlots')
  })

  it('asks for the prompt minimum a model leaves unstated', () => {
    expect(
      catalogEditErrorText(
        {
          message:
            'Model a.publicInteraction.referenceLimits.minPromptCharacters is required: 1 or more when the upstream needs a prompt, 0 when it takes none',
        },
        t
      )
    ).toBe(
      'Fill in the fewest prompt characters: 1 or more when the upstream needs a prompt, 0 when it takes none'
    )
  })

  it('asks for a bound when a duration range has neither', () => {
    expect(
      catalogEditErrorText(
        {
          message:
            'Model a.publicInteraction.paramSchema.durationRange must set min or max; a model that leaves the length to the upstream declares no range',
        },
        t
      )
    ).toBe(
      'Set the shortest or the longest duration; without a range the upstream decides the length'
    )
  })

  // CATALOG-MODEL-LIMITS-001: a contract limit on a value each model declares cannot be edited on the page.
  it.each([
    [
      "profiles/a.profile.json: operation create (POST /v1/videos) body.seconds limits request.durationSeconds with maximum; remove it, the model's paramSchema.durationRange or paramSchema.durations sets the limit",
      'The API contract limits the duration, which each model declares itself; import a Catalog without this limit',
    ],
    [
      "Adapter Profile a@1.0.0 in a@1.0.0: operation create (POST /v1/videos) body.content limits media.images, media.videos with minItems; remove it, the model's referenceLimits sets the limit",
      'The API contract limits the number of reference materials, which each model declares itself; import a Catalog without this limit',
    ],
    [
      "profiles/a.profile.json: operation create (POST /v1/images) body.prompt limits request.prompt with maxLength; remove it, the model's referenceLimits.minPromptCharacters and maxPromptCharacters sets the limit",
      'The API contract limits the prompt length, which each model declares itself; import a Catalog without this limit',
    ],
  ])(
    'names a contract limit on a model-declared value: %s',
    (message, text) => {
      expect(catalogEditErrorText({ message }, t)).toBe(text)
    }
  )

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

  // TEXT-IMAGE-TOKENS-EDIT-001: the shared validator's text image messages point to their fields.
  it.each([
    [
      'Model ds.chat must declare supportsImageReference: true and imageInputTokens together',
      'Fill in the input Tokens per reference image, or turn image references off',
      'paramSchema.imageInputTokens',
    ],
    [
      'Model ds.chat takes images and must declare maxImageReferences',
      'A text model that takes images must set the most images',
      'referenceLimits.maxImageReferences',
    ],
  ])(
    'explains a text image refusal on its field: %s',
    (message, text, field) => {
      expect(catalogEditErrorText({ message }, t)).toBe(text)
      expect(catalogErrorField({ message })).toBe(field)
    }
  )
})
