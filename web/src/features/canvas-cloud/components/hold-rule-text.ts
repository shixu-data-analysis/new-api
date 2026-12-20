/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
// SEED-AUDIO-005: hold rules in words, for the pricing page's hold rule section and its publish confirmation.
import type { HoldRule } from '@pixmiao/model-catalog/request-validator'

import { pricingSpecName } from '../pricing-scope-label'
import type { CanvasModelPricingDetail } from '../types'

type PricingScope = CanvasModelPricingDetail['pricingScopes'][number]
type Translate = (key: string, options?: Record<string, unknown>) => string

// What a rule holds, in words: inside the "follow the catalog" choice, and in the summary of a spec.
export function holdRuleText(rule: HoldRule, t: Translate): string {
  if (rule.basis === 'REFERENCE_VIDEO') {
    return t('The reference video length; {{seconds}} s when it is unknown', {
      seconds: rule.seconds,
    })
  }
  if (rule.basis === 'PROMPT_CHARACTERS') {
    return t(
      'Prompt characters ÷ {{rate}} per second; {{seconds}} s without a prompt',
      { rate: rule.charactersPerSecond, seconds: rule.seconds }
    )
  }
  return t('Fixed {{seconds}} s', { seconds: rule.seconds })
}

/** The choice of holding by the Catalog entry, named with what that entry holds. */
export function catalogChoiceText(scope: PricingScope, t: Translate): string {
  if (!scope.catalogHoldRule) return t('Follow the catalog')
  return t('Follow the catalog ({{rule}})', {
    rule: holdRuleText(scope.catalogHoldRule, t),
  })
}

/** The confirmation's lines for the specs whose hold rule changes: "published → new". */
export function holdRuleChangeLines(
  scopes: PricingScope[],
  changes: Record<string, HoldRule | null>,
  t: Translate
): Array<{ label: string; value: string }> {
  return scopes.flatMap((scope) => {
    const next = changes[scope.parameterCombinationId]
    if (next === undefined) return []
    const text = (rule: HoldRule | null | undefined) =>
      rule ? holdRuleText(rule, t) : catalogChoiceText(scope, t)
    return [
      {
        label: pricingSpecName(scope.parameters, t),
        value: `${text(scope.holdRule)} → ${text(next)}`,
      },
    ]
  })
}
