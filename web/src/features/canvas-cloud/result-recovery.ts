/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { outputRefetchFailureReasons } from './output-refetch'
import { taskErrorCategoryLabels } from './task-error-categories'
import type {
  CanvasAdminResultRecoveryOptions,
  CanvasAdminTaskRecoveryQuery,
} from './types'

/** The longest result link; mirrors Cloud RECOVERY_URL_MAX_LENGTH. */
export const RECOVERY_URL_MAX_LENGTH = 2048

/** The largest result file; mirrors Cloud RECOVERY_UPLOAD_MAX_BYTES. */
export const RECOVERY_UPLOAD_MAX_BYTES = 512 * 1024 * 1024

/** Names a result by its kind and its place, such as "Video 2" ({{count}} is the place). */
export const recoveryResultLabelKeys: Record<
  CanvasAdminResultRecoveryOptions['mediaType'],
  string
> = {
  IMAGE: 'Image {{count}}',
  VIDEO: 'Video {{count}}',
  AUDIO: 'Audio {{count}}',
}

/** Mirrors Cloud recoveryUrl: credential-free HTTP(S); Cloud downloads an HTTP address over HTTPS. */
export function isRecoveryLink(value: string): boolean {
  let url: URL
  try {
    url = new URL(value.trim())
  } catch {
    return false
  }
  return (
    (url.protocol === 'https:' || url.protocol === 'http:') &&
    !url.username &&
    !url.password &&
    value.trim().length <= RECOVERY_URL_MAX_LENGTH
  )
}

/**
 * The links to deliver. Each belongs to the result it was entered for; the tracks of a separation have no result of
 * their own yet, so the entered ones take positions 0, 1, 2 and so on.
 */
export function recoveryItems(
  options: CanvasAdminResultRecoveryOptions,
  links: readonly string[]
): Array<{ outputIndex: number; url: string }> {
  if (options.maxTracks !== null) {
    return links
      .filter((link) => link?.trim())
      .map((link, outputIndex) => ({ outputIndex, url: link.trim() }))
  }
  return options.targets.flatMap(({ outputIndex }) => {
    const url = links[outputIndex]?.trim()
    return url ? [{ outputIndex, url }] : []
  })
}

/** Mirrors the seconds Cloud accepts: above 0, below 1,000,000, at most three decimals. */
export function isBilledSeconds(value: string): boolean {
  return /^(?=.*[1-9])(?:0|[1-9]\d{0,5})(?:\.\d{1,3})?$/.test(value)
}

/** The longest upstream task ID; mirrors Cloud UPSTREAM_TASK_ID_MAX_LENGTH. */
export const UPSTREAM_TASK_ID_MAX_LENGTH = 255

type QueryItem = CanvasAdminTaskRecoveryQuery['items'][number]

/** The provider still generates the result: nothing went wrong, and Cloud keeps asking. */
export function isStillGenerating(item: QueryItem): boolean {
  return item.failureReasonCode === 'PROVIDER_RESULT_NOT_READY'
}

const queryFailureReasons: Record<string, string> = {
  PROVIDER_OUTPUT_TOO_MANY_TRACKS:
    'The provider returned more tracks than this model allows',
}

/** Translation key of why a query has no file to deliver for a result, or null when it has one. */
export function recoveryQueryProblem(item: QueryItem): string | null {
  const code = item.failureReasonCode
  if (code === null) {
    return item.file ? null : 'The file is no longer kept. Query again.'
  }
  if (isStillGenerating(item)) {
    return 'Still generating. The system keeps checking.'
  }
  return (
    queryFailureReasons[code] ??
    outputRefetchFailureReasons[code] ??
    taskErrorCategoryLabels[code] ??
    'Unknown error category'
  )
}

/**
 * Points an administrator typed, as Cloud takes them: a whole number up to what the delivered results hold, or the
 * calculated points themselves, which may be above it. Null for anything else.
 */
export function typedRecoveryPoints(
  value: string,
  charge: { calculatedPoints: string | null; maxPoints: string }
): string | null {
  if (!/^\d{1,15}$/.test(value)) return null
  const points = BigInt(value)
  return points <= BigInt(charge.maxPoints) ||
    points.toString() === charge.calculatedPoints
    ? points.toString()
    : null
}
