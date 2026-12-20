/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import type { TFunction } from 'i18next'

import {
  catalogDiagnosticSentence,
  catalogVideoModeLabel,
} from '../catalog-plan-labels'

interface CatalogFailureBody {
  code?: string
  message?: string
  diagnostics?: Array<{
    code?: string
    messageKey?: string
    valueSummary?: string
    jsonPath?: string
    params?: Record<string, unknown>
  }>
}

export function catalogEditFailure(error: unknown): CatalogFailureBody {
  const data = (error as { response?: { data?: CatalogFailureBody } } | null)
    ?.response?.data
  return data ?? {}
}

function limitLabel(field: string, t: TFunction): string {
  const labels: Record<string, string> = {
    maxTokens: t('Most output Tokens'),
    contextTokens: t('Context length'),
    maxWidthPx: t('Largest width (px)'),
    maxHeightPx: t('Largest height (px)'),
    maxShortEdgePx: t('Largest short edge (px)'),
    maxPixels: t('Most pixels (width × height)'),
    maxDurationMs: t('Longest (seconds)'),
    maxAspectRatio: t('Largest width/height'),
    maxFrameRate: t('Highest frame rate (fps)'),
    maxBatchSize: t('Most'),
    maxPromptCharacters: t('Most prompt characters'),
    maxTracks: t('Most tracks'),
    max: t('Longest (seconds)'),
  }
  return labels[field] ?? field
}

// The Catalog validator writes English. These are the messages an administrator can cause from the form; others keep their text after a plain lead-in.
function catalogDefinitionMessage(message: string, t: TFunction): string {
  const rules: Array<[RegExp, (match: RegExpExecArray) => string]> = [
    [
      /default parameters are refused by its own limits: (.+)/,
      (match) =>
        t('A default value is outside the limits of this model: {{fields}}', {
          fields: match[1],
        }),
    ],
    [
      /options.*key must be a plain identifier/,
      () =>
        t(
          'An option key must start with a letter, use only letters, numbers and underscores, and differ from existing parameter names such as ratio or quality'
        ),
    ],
    [/options.*key/, () => t('Fill in the option key; it cannot repeat')],
    [
      /options.*values.*at least/,
      () => t('A dropdown option needs at least 2 values'),
    ],
    [
      /options.*requires defaultParams/,
      () => t('Fill in the values first, then set the default'),
    ],
    [/options.*default must/, () => t('The default is not one of the values')],
    [
      /options.*non-empty string/,
      () => t('Fill in the name and the values of the option'),
    ],
    [
      /must include input and output/,
      () => t('The pricing categories must include text input and output'),
    ],
    [
      /must include total/,
      () => t('The pricing categories must include total'),
    ],
    [
      /must be an array with at least (\d+) item/,
      (match) => t('Choose at least {{count}}', { count: match[1] }),
    ],
    [
      /usageEstimate|prices a video input/,
      () =>
        t(
          'The usage estimate disagrees with the current ratio, resolution, image quality or references; change the usage estimate as well'
        ),
    ],
    [
      /rules\[(\d+)\]\.when must name a mode or a quality/,
      (match) =>
        t('Rule {{n}} must name a mode or a resolution', {
          n: Number(match[1]) + 1,
        }),
    ],
    [
      /rules\[(\d+)\]\.set(?:\.durationRange)? must change/,
      (match) =>
        t('Rule {{n}} must change the aspect ratios or the length', {
          n: Number(match[1]) + 1,
        }),
    ],
    [
      /rules leave the durationRange for (\S+(?: \/ \S+)?) with min above max/,
      (match) =>
        t('For {{at}}, the shortest length exceeds the longest', {
          at: match[1]
            .split(' / ')
            .map((part) => catalogVideoModeLabel(t, part))
            .join(' / '),
        }),
    ],
    [
      /min must not exceed max/,
      () => t('The shortest duration cannot exceed the longest'),
    ],
    [
      /must not exceed ([A-Za-z]+)/,
      (match) =>
        t('It cannot exceed: {{field}}', { field: limitLabel(match[1], t) }),
    ],
    [
      /must be a positive (safe )?integer/,
      () => t('It must be a positive integer'),
    ],
    [
      /must be a non-negative (safe )?integer/,
      () => t('It must be a non-negative integer'),
    ],
    [/must be a positive number/, () => t('It must be a positive number')],
    // A text model takes images only with what one image counts and how many it takes (TEXT-IMAGE-INPUT-001).
    [
      /supportsImageReference: true and imageInputTokens together/,
      () =>
        t(
          'Fill in the input Tokens per reference image, or turn image references off'
        ),
    ],
    [
      /takes images and must declare maxImageReferences/,
      () => t('A text model that takes images must set the most images'),
    ],
    // A material the model takes reaches the upstream only when its Profile sends it (modelMediaDeliveryIssue,
    // TEXT-IMAGE-INPUT-001).
    [
      /takes image references, but/,
      () =>
        t(
          'This model takes images, but its interface configuration does not send them; set the image delivery and where the request puts them, or turn image references off'
        ),
    ],
    [
      /takes video references, but/,
      () =>
        t(
          'This model takes videos, but its interface configuration does not send them; set the video delivery and where the request puts them, or turn video references off'
        ),
    ],
    // AUDIO-EMOTION-001: a Profile reading audios by role reads every slot's role.
    [
      /declares the audio slot ([a-z][a-z0-9-]*), but/,
      (match) =>
        t(
          'The interface configuration reads no audio with the slot role {{role}}; change the slot role or read that role in the request',
          { role: match[1] }
        ),
    ],
    [
      /takes audio references, but/,
      () =>
        t(
          'This model takes audio, but its interface configuration does not send it; set the audio delivery and where the request puts it, or turn audio references off'
        ),
    ],
    // Every model states its prompt minimum (promptMinimumIssue, CATALOG-MODEL-LIMITS-001).
    [
      /minPromptCharacters is required/,
      () =>
        t(
          'Fill in the fewest prompt characters: 1 or more when the upstream needs a prompt, 0 when it takes none'
        ),
    ],
    // A range with neither bound offers no length (declaresDuration, CATALOG-MODEL-LIMITS-001).
    [
      /durationRange must set min or max/,
      () =>
        t(
          'Set the shortest or the longest duration; without a range the upstream decides the length'
        ),
    ],
    // The shared modelLimitedFieldIssue: an administrator cannot edit contract limits, so the remedy is a new Catalog.
    [
      /limits request\.durationSeconds with \w+; remove it/,
      () =>
        t(
          'The API contract limits the duration, which each model declares itself; import a Catalog without this limit'
        ),
    ],
    [
      /limits media\.(images|videos|audios)[^;]* with \w+; remove it/,
      () =>
        t(
          'The API contract limits the number of reference materials, which each model declares itself; import a Catalog without this limit'
        ),
    ],
    [
      /limits request\.prompt with \w+; remove it/,
      () =>
        t(
          'The API contract limits the prompt length, which each model declares itself; import a Catalog without this limit'
        ),
    ],
    // The shared adaptiveAspectRatioIssue (CATALOG-PARAM-RULES-002): adaptive sends no aspect ratio, so the contract
    // must not require that field; the administrator can stop offering adaptive or import a fixed contract. The model
    // is named: an edit of a channel's contract may refuse any model on it.
    [
      /^Model (\S+) offers the adaptive aspect ratio, which sends no aspect ratio, but/,
      (match) =>
        t(
          'Model {{model}} offers Adaptive, which sends no aspect ratio, but the API contract requires the aspect ratio field; import a Catalog whose contract makes it optional, or stop offering Adaptive',
          { model: match[1] }
        ),
    ],
    [
      /declares videoOperations\.upscale/,
      () =>
        t(
          'A video upscale model takes exactly one reference video and no images, audio or prompt, keeps the other video modes off, makes one result, limits the source length only by its duration range in steps of 1 second and uses resolutions such as 720P, 2K or 4K'
        ),
    ],
    [
      /declares videoOperations\.depth/,
      () =>
        t(
          'A depth motion capture model takes exactly one reference video and no images, audio or prompt, keeps the other video modes off, makes one result, limits the source length only by its duration range in steps of 1 second and lists no resolutions'
        ),
    ],
    [
      /declares videoOperations\.dub/,
      () =>
        t(
          'A dubbing model takes exactly one reference video and no images, audio or prompt, keeps the other video modes off, makes one result, offers its target languages as its one dropdown option, limits the source length only by its duration range in steps of 1 second and lists no resolutions'
        ),
    ],
    [
      /declares audioOperations\.separate but Profile .*billedSecondsPaths/,
      () =>
        t(
          'A separation model needs its interface configuration to read the seconds the upstream billed; fill in the billed seconds paths of the interface configuration'
        ),
    ],
    // SEED-AUDIO-004: separated tracks carry no speech of their own to subtitle.
    [
      /declares audioOperations\.separate but Profile .*subtitlePaths/,
      () =>
        t(
          'A separation model returns no subtitles; clear the subtitle paths of its interface configuration'
        ),
    ],
    // SEED-AUDIO-005: a separation's results are its tracks; it returns no companion files.
    [
      /declares audioOperations\.separate but Profile .*companionOutputPaths/,
      () =>
        t(
          'A separation model returns no companion files; clear the companion path of its interface configuration'
        ),
    ],
    [
      /declares audioOperations\.separate/,
      () =>
        t(
          'A separation model takes exactly one reference audio and no images or videos, needs a prompt of at least 1 character and a default prompt, sets no audio slots, holds one result at the quote and makes a result per returned track, and limits the source length only by its duration range in steps of 1 second'
        ),
    ],
    [
      /must declare only one toolbar operation/,
      () => t('A model can serve only one toolbar operation'),
    ],
    [
      /sets paramSchema\.defaultPrompt, which only a separation/,
      () =>
        t(
          'Only a separation model uses a default prompt; clear it or turn Separation only on'
        ),
    ],
    [
      /paramSchema\.defaultPrompt is refused by its own prompt limits/,
      () => t('The default prompt is outside the prompt limits of this model'),
    ],
    [
      /must declare imageOperations/,
      () =>
        t(
          'An image model that takes references must state camera angle and relight (both may be off)'
        ),
    ],
  ]
  for (const [pattern, text] of rules) {
    const match = pattern.exec(message)
    if (match) return text(match)
  }
  return t('The catalog check did not pass: {{message}}', { message })
}

/** A short sentence in the reader's language; codes, paths and the original text stay available as detail. */
export function catalogEditErrorText(
  failure: CatalogFailureBody,
  t: TFunction
): string {
  const diagnostic = failure.diagnostics?.[0]
  const code = diagnostic?.code ?? failure.code ?? ''
  switch (code) {
    case 'CATALOG_ADMIN_BASE_VERSION_CHANGED':
      return t(
        'This object has a newer version; load it and apply the changes again.'
      )
    case 'CATALOG_ADMIN_MODEL_KEY_RETIRED':
      return t('This product key belongs to a deleted model.')
    case 'CATALOG_ADMIN_IMMUTABLE_FIELD':
      return t('This field cannot change after creation.')
    case 'CATALOG_ADMIN_HOST_CHANGE_UNCONFIRMED':
      return t('The API Key would be sent to a new domain; confirm it first.')
    case 'CATALOG_ADMIN_REFERENCE_MISSING':
      return t('A referenced object does not exist.')
    case 'CATALOG_PLAN_STALE':
      return t('The data changed after the preview; validate again.')
    case 'CATALOG_PLAN_BLOCKING':
      return t('The preview has problems that block publishing.')
    case 'CATALOG_PLAN_NO_CHANGES':
      return t('There is nothing to publish.')
    case 'CATALOG_PLAN_PUBLICATION_CONFLICT':
      return t('Another change published at the same time; try again.')
    default:
      break
  }
  const sentence = diagnostic
    ? catalogDiagnosticSentence(diagnostic, t)
    : undefined
  if (sentence) return sentence
  const original = diagnostic?.valueSummary ?? failure.message
  return original
    ? catalogDefinitionMessage(original, t)
    : t('This could not be validated. Try again.')
}

/**
 * Where a refused definition points in the model form, as a dotted path under publicInteraction, or 'upstream'.
 * The Cloud names the path in jsonPath for its own rules and in the message for the Catalog validator's.
 */
export function catalogErrorField(
  failure: CatalogFailureBody
): string | undefined {
  const diagnostic = failure.diagnostics?.[0]
  const text = `${diagnostic?.jsonPath ?? ''} ${diagnostic?.valueSummary ?? failure.message ?? ''}`
  const path =
    /publicInteraction\.((?:paramSchema|referenceLimits|mediaConstraints|defaultParams)(?:\.[A-Za-z0-9:_-]+)+)/.exec(
      text
    )
  if (path) return path[1]
  if (/usageEstimate|Token billing|prices a video input/.test(text)) {
    return 'paramSchema.usageEstimate'
  }
  if (/minPromptCharacters/.test(text)) {
    return 'referenceLimits.minPromptCharacters'
  }
  if (/imageInputTokens together/.test(text)) {
    return 'paramSchema.imageInputTokens'
  }
  if (/takes images and must declare maxImageReferences/.test(text)) {
    return 'referenceLimits.maxImageReferences'
  }
  if (/declares the audio slot/.test(text)) return 'referenceLimits.audioSlots'
  const sentKind = /takes (image|video|audio) references, but/.exec(text)?.[1]
  if (sentKind) {
    return `referenceLimits.max${sentKind[0].toUpperCase()}${sentKind.slice(1)}References`
  }
  const tracks = /audioOperations\.separate\.(estimatedTracks|maxTracks)/.exec(
    text
  )?.[1]
  if (tracks) return `referenceLimits.audioOperations.separate.${tracks}`
  if (/defaultPrompt/.test(text)) return 'paramSchema.defaultPrompt'
  if (/imageOperations/.test(text)) return 'referenceLimits.imageOperations'
  if (/videoOperations/.test(text)) return 'referenceLimits.videoOperations'
  if (/audioOperations/.test(text)) return 'referenceLimits.audioOperations'
  if (/providerModel|upstream model/.test(text)) return 'upstream'
  return undefined
}

/** The message for a field: one set on it or on something inside it. */
export function fieldError(
  errors: Record<string, string>,
  keys: string[]
): string | undefined {
  const path = keys.join('.')
  const found = Object.keys(errors).find(
    (key) => key === path || key.startsWith(`${path}.`)
  )
  return found === undefined ? undefined : errors[found]
}
