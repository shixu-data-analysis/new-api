/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
// SEED-AUDIO-005: what each spec of a model that holds seconds holds by, as the pricing page edits it. Cloud checks the rule
// with the same shared check (holdRuleIssue); the page shows its problems by field before it asks for a preview.
import {
  charactersPerSecondAccepts,
  HOLD_RULE_MAX_CHARACTERS_PER_SECOND,
  HOLD_RULE_MAX_SECONDS,
  holdRuleIssue,
  REFERENCE_VIDEO_BILLING_PARAMETER,
  type HoldBasis,
  type HoldRule,
} from '@pixmiao/model-catalog/request-validator'

import type { CanvasModelPricingDetail } from '../types'

type PricingScope = CanvasModelPricingDetail['pricingScopes'][number]

/** The spec's own rule by basis, or CATALOG to hold by its Catalog entry. */
export type HoldRuleChoice = 'CATALOG' | HoldBasis

export interface HoldRuleDraft {
  choice: HoldRuleChoice
  seconds: string
  charactersPerSecond: string
  touched?: boolean
}
export type HoldRuleDrafts = Record<string, HoldRuleDraft>
/** A field's problem: the message to translate and the limit it names. */
export interface HoldRuleDraftError {
  message: string
  max: number
}
export type HoldRuleDraftErrors = Partial<
  Record<'seconds' | 'charactersPerSecond', HoldRuleDraftError>
>

/** Whether the spec is the one priced with a reference video, whose rule may hold by the video's length. */
export function holdsReferenceVideo(scope: PricingScope): boolean {
  return scope.parameters[REFERENCE_VIDEO_BILLING_PARAMETER] === true
}

/** The specs whose hold rule the page edits: those of a per-second price of a model that holds seconds. */
export function holdRuleScopes(
  detail: CanvasModelPricingDetail,
  billingUnit: string
): PricingScope[] {
  if (billingUnit !== 'SECOND') return []
  return detail.pricingScopes.filter((scope) => scope.catalogHoldRule)
}

/** The choices a spec offers: the video's length only with a reference video, the prompt's characters only without. */
export function holdRuleChoices(scope: PricingScope): HoldRuleChoice[] {
  return holdsReferenceVideo(scope)
    ? ['CATALOG', 'REFERENCE_VIDEO', 'FIXED']
    : ['CATALOG', 'PROMPT_CHARACTERS', 'FIXED']
}

// The draft of a rule: a spec without its own starts from the Catalog's numbers, so choosing a basis keeps them.
function holdRuleDraftOf(scope: PricingScope): HoldRuleDraft {
  const rule = scope.holdRule ?? scope.catalogHoldRule
  return {
    choice: scope.holdRule?.basis ?? 'CATALOG',
    seconds: rule ? String(rule.seconds) : '',
    charactersPerSecond:
      rule?.charactersPerSecond === undefined
        ? ''
        : String(rule.charactersPerSecond),
  }
}

export function originalHoldRuleDrafts(
  detail: CanvasModelPricingDetail
): HoldRuleDrafts {
  return Object.fromEntries(
    detail.pricingScopes
      .filter((scope) => scope.catalogHoldRule)
      .map((scope) => [scope.parameterCombinationId, holdRuleDraftOf(scope)])
  )
}

// A number as typed, or NaN, so the shared check names the field.
function typedNumber(value: string): number {
  return /^\d+(?:\.\d+)?$/.test(value.trim())
    ? Number(value.trim())
    : Number.NaN
}

/** The rule the draft sets: null holds by the Catalog's. */
export function holdRuleFromDraft(draft: HoldRuleDraft): HoldRule | null {
  if (draft.choice === 'CATALOG') return null
  return {
    basis: draft.choice,
    seconds: typedNumber(draft.seconds),
    ...(draft.choice === 'PROMPT_CHARACTERS'
      ? { charactersPerSecond: typedNumber(draft.charactersPerSecond) }
      : {}),
  }
}

/**
 * The draft's problem by field, by the shared check; none for the Catalog's rule. The page offers each spec only the bases
 * it accepts, so a refused rule has refused characters per second or seconds.
 */
export function holdRuleDraftErrors(
  scope: PricingScope,
  draft: HoldRuleDraft
): HoldRuleDraftErrors {
  const rule = holdRuleFromDraft(draft)
  if (!rule || !holdRuleIssue(rule, holdsReferenceVideo(scope))) return {}
  if (
    rule.basis === 'PROMPT_CHARACTERS' &&
    !charactersPerSecondAccepts(rule.charactersPerSecond)
  ) {
    return {
      charactersPerSecond: {
        message:
          'Enter 0.1 to {{max}} characters per second, with one decimal at most',
        max: HOLD_RULE_MAX_CHARACTERS_PER_SECOND,
      },
    }
  }
  return {
    seconds: {
      message: 'Enter a whole number of seconds from 1 to {{max}}',
      max: HOLD_RULE_MAX_SECONDS,
    },
  }
}

const sameRule = (left: HoldRule | null, right: HoldRule | null) =>
  left?.basis === right?.basis &&
  left?.seconds === right?.seconds &&
  left?.charactersPerSecond === right?.charactersPerSecond

/**
 * The valid rules that differ from the published ones, by spec: what the publication sends (null returns to the Catalog's).
 * A spec whose draft has a problem is left out; holdRuleDraftsInvalid stops the preview instead.
 */
export function holdRuleChanges(
  scopes: PricingScope[],
  drafts: HoldRuleDrafts
): Record<string, HoldRule | null> {
  const changes: Record<string, HoldRule | null> = {}
  for (const scope of scopes) {
    const draft = drafts[scope.parameterCombinationId]
    if (!draft || Object.keys(holdRuleDraftErrors(scope, draft)).length) {
      continue
    }
    const rule = holdRuleFromDraft(draft)
    if (!sameRule(rule, scope.holdRule ?? null)) {
      changes[scope.parameterCombinationId] = rule
    }
  }
  return changes
}

/** Whether any edited spec's draft has a problem. */
export function holdRuleDraftsInvalid(
  scopes: PricingScope[],
  drafts: HoldRuleDrafts
): boolean {
  return scopes.some((scope) => {
    const draft = drafts[scope.parameterCombinationId]
    return Boolean(
      draft && Object.keys(holdRuleDraftErrors(scope, draft)).length
    )
  })
}
