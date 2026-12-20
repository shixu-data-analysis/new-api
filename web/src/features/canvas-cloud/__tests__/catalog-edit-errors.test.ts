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

  // CATALOG-PARAM-RULES-001: rule messages name the rule as the form numbers it, and stay at the rules field.
  it.each([
    [
      'Model a.publicInteraction.paramSchema.rules[1].when must name a mode or a quality',
      'Rule {{n}} must name a mode or a resolution',
    ],
    [
      'Model a.publicInteraction.paramSchema.rules[0].set must change aspectRatios, durationRange, durations',
      'Rule {{n}} must change the aspect ratios or the length',
    ],
    [
      'Model a.publicInteraction.paramSchema.rules[0].set.durationRange must change min, max or step',
      'Rule {{n}} must change the aspect ratios or the length',
    ],
    [
      'Model a.publicInteraction.paramSchema.rules leave the durationRange for image-to-video / 720P with min above max',
      'For {{at}}, the shortest length exceeds the longest',
    ],
  ])('names the rule a check refused: %s', (message, text) => {
    expect(catalogEditErrorText({ message }, t)).toBe(text)
    expect(catalogErrorField({ message })).toBe('paramSchema.rules')
  })

  it("names a rule's mode as the canvas tabs do", () => {
    const named = ((key: string, values?: { at?: string }) =>
      key.replace('{{at}}', values?.at ?? '')) as unknown as TFunction
    expect(
      catalogEditErrorText(
        {
          message:
            'Model a.publicInteraction.paramSchema.rules leave the durationRange for image-to-video / 720P with min above max',
        },
        named
      )
    ).toBe('For Image to video / 720P, the shortest length exceeds the longest')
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

  // CATALOG-PARAM-RULES-002: adaptive sends no aspect ratio, so a contract requiring that field refuses the model.
  it('names a contract that requires the aspect ratio field of a model offering adaptive, and the model', () => {
    const interpolate = ((key: string, options?: { model?: string }) =>
      key.replace('{{model}}', options?.model ?? '')) as unknown as TFunction
    expect(
      catalogEditErrorText(
        {
          message:
            'Model xm987.video.kling-4.5-preview offers the adaptive aspect ratio, which sends no aspect ratio, but operation createXm987VideoTask (POST /v1/videos) body.ratio is required; make it optional in the contract',
        },
        interpolate
      )
    ).toBe(
      'Model xm987.video.kling-4.5-preview offers Adaptive, which sends no aspect ratio, but the API contract requires the aspect ratio field; import a Catalog whose contract makes it optional, or stop offering Adaptive'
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
      'Model rh.video.depth.publicInteraction.referenceLimits must declare only one toolbar operation, not videoOperations.depth and videoOperations.dub',
      'A model can serve only one toolbar operation',
    ],
    [
      'Model xm.video.dub declares videoOperations.dub; it must declare exactly one option, an enum of its target languages',
      'A dubbing model takes exactly one reference video and no images, audio or prompt, keeps the other video modes off, makes one result, offers its target languages as its one dropdown option, limits the source length only by its duration range in steps of 1 second and lists no resolutions',
    ],
  ])(
    'explains a video tool model refusal on the video operation field: %s',
    (message, text) => {
      expect(catalogEditErrorText({ message }, t)).toBe(text)
      expect(catalogErrorField({ message })).toBe(
        'referenceLimits.videoOperations'
      )
    }
  )

  // SEED-AUDIO-002: the shared validator's separation messages.
  it.each([
    [
      'Model xm.audio.separate declares audioOperations.separate; it must not set audioSlots, since it takes one source',
      'A separation model takes exactly one reference audio and no images or videos, needs a prompt of at least 1 character and a default prompt, sets no audio slots, holds one result at the quote and makes a result per returned track, and limits the source length only by its duration range in steps of 1 second',
      'referenceLimits.audioOperations',
    ],
    [
      'Model xm.audio.separate declares audioOperations.separate but Profile xm.audio declares no advanced.response.billedSecondsPaths',
      'A separation model needs its interface configuration to read the seconds the upstream billed; fill in the billed seconds paths of the interface configuration',
      'referenceLimits.audioOperations',
    ],
    [
      'Model xm.audio.separate declares audioOperations.separate but Profile xm.audio declares advanced.response.subtitlePaths; a separation returns no subtitles',
      'A separation model returns no subtitles; clear the subtitle paths of its interface configuration',
      'referenceLimits.audioOperations',
    ],
    [
      "Model xm.audio.separate declares audioOperations.separate but Profile xm.audio declares advanced.response.companionOutputPaths; a separation's results are its tracks",
      'A separation model returns no companion files; clear the companion path of its interface configuration',
      'referenceLimits.audioOperations',
    ],
    [
      'Model xm.audio.separate declares audioOperations.separate; it must set paramSchema.defaultPrompt',
      'A separation model takes exactly one reference audio and no images or videos, needs a prompt of at least 1 character and a default prompt, sets no audio slots, holds one result at the quote and makes a result per returned track, and limits the source length only by its duration range in steps of 1 second',
      'paramSchema.defaultPrompt',
    ],
    [
      'Model xm.audio.separate paramSchema.defaultPrompt is refused by its own prompt limits: PROMPT_TOO_LONG',
      'The default prompt is outside the prompt limits of this model',
      'paramSchema.defaultPrompt',
    ],
    [
      'Model xm.audio.voice sets paramSchema.defaultPrompt, which only a separation (audioOperations.separate) uses',
      'Only a separation model uses a default prompt; clear it or turn Separation only on',
      'paramSchema.defaultPrompt',
    ],
  ])('explains a separation refusal: %s', (message, text, field) => {
    expect(catalogEditErrorText({ message }, t)).toBe(text)
    expect(catalogErrorField({ message })).toBe(field)
  })

  it.each([
    [
      'Model xm.audio.separate referenceLimits.audioOperations.separate.maxTracks must be a positive safe integer',
      'referenceLimits.audioOperations.separate.maxTracks',
    ],
    [
      'Model xm.audio.separate referenceLimits.audioOperations.separate.estimatedTracks must not exceed maxTracks',
      'referenceLimits.audioOperations.separate.estimatedTracks',
    ],
  ])('points a track count refusal at its field: %s', (message, field) => {
    expect(catalogErrorField({ message })).toBe(field)
  })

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
