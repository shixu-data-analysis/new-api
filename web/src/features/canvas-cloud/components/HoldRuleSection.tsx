/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { useTranslation } from 'react-i18next'

import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select'

import {
  holdRuleChoices,
  holdRuleDraftErrors,
  type HoldRuleChoice,
  type HoldRuleDraft,
  type HoldRuleDraftError,
  type HoldRuleDrafts,
} from '../lib/hold-rule-draft'
import { pricingSpecName } from '../pricing-scope-label'
import type { CanvasModelPricingDetail } from '../types'
import { CanvasLocalizedSelectValue } from './CanvasLocalizedSelectValue'
import { catalogChoiceText } from './hold-rule-text'

type PricingScope = CanvasModelPricingDetail['pricingScopes'][number]

const CHOICE_KEYS: Record<Exclude<HoldRuleChoice, 'CATALOG'>, string> = {
  FIXED: 'Fixed seconds',
  REFERENCE_VIDEO: 'Reference video length',
  PROMPT_CHARACTERS: 'Prompt characters',
}

/**
 * "预扣规则" on the current-pricing tab of a per-second model that holds seconds (SEED-AUDIO-005): for each spec, hold by
 * its Catalog entry or by its own rule. The rules are published with the prices through the page's publish bar.
 */
export function HoldRuleSection(props: {
  scopes: PricingScope[]
  drafts: HoldRuleDrafts
  changed: boolean
  attempted: boolean
  onChange: (scopeId: string, draft: HoldRuleDraft) => void
}) {
  const { t } = useTranslation()
  return (
    <section
      aria-labelledby='hold-rule-title'
      data-hold-rule
      className='bg-card grid gap-3 rounded-xl border p-4 text-sm'
    >
      <div className='inline-flex items-center gap-2'>
        <strong id='hold-rule-title' className='font-medium'>
          {t('Hold rule')}
        </strong>
        {props.changed ? (
          <span className='bg-primary/10 text-primary inline-flex h-5 items-center rounded-full px-2 text-xs font-medium'>
            {t('Unpublished')}
          </span>
        ) : null}
      </div>
      <p className='text-muted-foreground text-xs'>
        {t(
          'The seconds held when a task is submitted; it settles by the seconds the API provider billed, refunding any difference or charging the shortfall. A change applies to later quotes.'
        )}
      </p>
      {props.scopes.map((scope) => {
        const draft = props.drafts[scope.parameterCombinationId]
        if (!draft) return null
        return (
          <HoldRuleRow
            key={scope.parameterCombinationId}
            scope={scope}
            draft={draft}
            attempted={props.attempted}
            onChange={(next) =>
              props.onChange(scope.parameterCombinationId, next)
            }
          />
        )
      })}
    </section>
  )
}

function HoldRuleRow(props: {
  scope: PricingScope
  draft: HoldRuleDraft
  attempted: boolean
  onChange: (draft: HoldRuleDraft) => void
}) {
  const { t } = useTranslation()
  const id = `hold-rule-${props.scope.parameterCombinationId}`
  const name = pricingSpecName(props.scope.parameters, t)
  const errors =
    props.attempted || props.draft.touched
      ? holdRuleDraftErrors(props.scope, props.draft)
      : {}
  const errorText = [errors.seconds, errors.charactersPerSecond]
    .filter((error): error is HoldRuleDraftError => Boolean(error))
    .map((error) => t(error.message, { max: error.max }))
    .join(t('; '))
  const set = (change: Partial<HoldRuleDraft>) =>
    props.onChange({ ...props.draft, ...change, touched: true })
  const choiceText = (choice: HoldRuleChoice) =>
    choice === 'CATALOG'
      ? catalogChoiceText(props.scope, t)
      : t(CHOICE_KEYS[choice])
  const catalog = props.draft.choice === 'CATALOG'
  const secondsLabel =
    props.draft.choice === 'FIXED'
      ? t('Held seconds')
      : t('Seconds held when unknown')
  return (
    <div className='grid gap-x-3 gap-y-2 md:grid-cols-[minmax(120px,180px)_220px_120px_120px] md:items-end'>
      <span id={`${id}-name`} className='font-medium md:pb-2'>
        {name}
      </span>
      {/* The Catalog choice names its rule and has no inputs, so it takes their columns too. */}
      <div className={catalog ? 'grid gap-1 md:col-span-3' : 'grid gap-1'}>
        <Label htmlFor={`${id}-basis`}>{t('Hold by')}</Label>
        <Select
          value={props.draft.choice}
          onValueChange={(choice) =>
            choice && set({ choice: choice as HoldRuleChoice })
          }
        >
          <SelectTrigger
            id={`${id}-basis`}
            aria-describedby={`${id}-name`}
            className='w-full'
          >
            <CanvasLocalizedSelectValue
              value={props.draft.choice}
              displayValue={choiceText(props.draft.choice)}
            />
          </SelectTrigger>
          <SelectContent>
            {holdRuleChoices(props.scope).map((choice) => (
              <SelectItem key={choice} value={choice}>
                {choiceText(choice)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {catalog ? null : (
        <>
          <div className='grid gap-1'>
            <Label htmlFor={`${id}-seconds`}>{secondsLabel}</Label>
            <Input
              id={`${id}-seconds`}
              inputMode='numeric'
              value={props.draft.seconds}
              aria-describedby={errorText ? `${id}-error` : undefined}
              aria-invalid={Boolean(errors.seconds) || undefined}
              className='tabular-nums'
              onChange={(event) => set({ seconds: event.target.value.trim() })}
            />
          </div>
          {props.draft.choice === 'PROMPT_CHARACTERS' ? (
            <div className='grid gap-1'>
              <Label htmlFor={`${id}-rate`}>{t('Characters per second')}</Label>
              <Input
                id={`${id}-rate`}
                inputMode='decimal'
                value={props.draft.charactersPerSecond}
                aria-describedby={errorText ? `${id}-error` : undefined}
                aria-invalid={Boolean(errors.charactersPerSecond) || undefined}
                className='tabular-nums'
                onChange={(event) =>
                  set({ charactersPerSecond: event.target.value.trim() })
                }
              />
            </div>
          ) : null}
        </>
      )}
      {errorText ? (
        <p
          id={`${id}-error`}
          role='alert'
          className='text-destructive text-xs md:col-start-2 md:col-end-5'
        >
          {errorText}
        </p>
      ) : null}
    </div>
  )
}
