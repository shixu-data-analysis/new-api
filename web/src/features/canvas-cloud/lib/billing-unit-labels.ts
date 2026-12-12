/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import type { CanvasBillingUnit } from '../types'

// Translation keys of a billing unit name, such as "每次请求".
const BILLING_UNIT_LABEL_KEYS: Record<CanvasBillingUnit, string> = {
  REQUEST: 'per request',
  SECOND: 'per second',
  MILLION_TOKENS: 'per million tokens',
  THOUSAND_CHARACTERS: 'per thousand characters',
}

export function billingUnitLabelKey(unit: CanvasBillingUnit): string {
  return BILLING_UNIT_LABEL_KEYS[unit]
}

// A recorded unit is plain text: one this page does not know has no key.
export function recordedBillingUnitLabelKey(value: string): string | undefined {
  return Object.hasOwn(BILLING_UNIT_LABEL_KEYS, value)
    ? BILLING_UNIT_LABEL_KEYS[value as CanvasBillingUnit]
    : undefined
}

// Customer price unit mirrors Canvas Web ("积分／次"); unknown units stay plain points.
export function pointsUnitKey(billingUnit: CanvasBillingUnit): string {
  if (billingUnit === 'SECOND') return 'points per second'
  if (billingUnit === 'MILLION_TOKENS') return 'points per million tokens'
  if (billingUnit === 'REQUEST') return 'points per request'
  if (billingUnit === 'THOUSAND_CHARACTERS') {
    return 'points per thousand characters'
  }
  return 'points'
}
