/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { REFERENCE_VIDEO_BILLING_PARAMETER } from '@pixmiao/model-catalog/request-validator'

/** Whether a model is priced by the video totals only, named by their video input in prices. */
export function videoTotalPricing(categories: readonly string[]): boolean {
  return (
    categories.length > 0 &&
    categories.every(
      (category) => category === 'total' || category === 'totalWithVideoInput'
    )
  )
}

type Translate = (key: string, options?: Record<string, unknown>) => string

/**
 * A priced specification's value as the pages name it: a model priced by reference video (SEED-AUDIO-003) reads
 * 普通／含参考视频; any other value, such as a quality, stays as it is.
 */
export function pricingParameterValue(
  key: string,
  value: unknown,
  t: Translate
): string {
  if (key !== REFERENCE_VIDEO_BILLING_PARAMETER) return String(value)
  return value === true
    ? t('With reference video')
    : t('Without reference video')
}

/** A priced specification's short name from its parameters: "720P", "含参考视频". */
export function pricingSpecName(
  parameters: Record<string, unknown>,
  t: Translate
): string {
  return Object.entries(parameters)
    .map(([key, value]) => pricingParameterValue(key, value, t))
    .join(' · ')
}

export function pricingScopeLabel(
  scope: { key: string; parameters: Record<string, unknown> } | undefined,
  t: Translate
): string {
  if (!scope) return t('Not recorded')
  const entries = Object.entries(scope.parameters)
  if (entries.length > 0) {
    return entries
      .map(([key, value]) => labelledParameter(key, value, t))
      .join(' · ')
  }
  return scope.key === 'default' ? t('Default scope') : scope.key
}

// A reference-video specification names itself; other parameters read "Quality: 720P".
function labelledParameter(key: string, value: unknown, t: Translate): string {
  if (key === REFERENCE_VIDEO_BILLING_PARAMETER) {
    return pricingParameterValue(key, value, t)
  }
  const label = key === 'quality' ? t('Quality') : key
  return `${t('{{label}}: ', { label })}${String(value)}`
}
