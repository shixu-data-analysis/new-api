/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { useTranslation } from 'react-i18next'

import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { toIntlLocale } from '@/i18n/languages'

import { billingUnitLabelKey } from '../lib/billing-unit-labels'
import { unitChargesMaterials } from '../lib/input-surcharge'
import { inputTiersSummary } from '../lib/token-rate-summary'
import { formatExactRmbReference } from '../number-format'
import type {
  CanvasBillingUnit,
  CanvasInputSurchargeSetting,
  CanvasModelPricingModel,
} from '../types'
import { InputSurchargeControls } from './InputSurchargeControls'

const FIXED_UNIT_HINT_KEYS: Partial<Record<CanvasBillingUnit, string>> = {
  REQUEST: 'Image models are always billed per request',
  MILLION_TOKENS: 'This model is always billed per million tokens',
}

/** The line above the pricing table: billing unit, pricing rate snapshot and unit notices. */
export function ModelPricingUnitSummary(props: {
  model: CanvasModelPricingModel
  billingUnit: CanvasBillingUnit
  unitChosen: boolean
  unitChange: boolean
  pointsPerRmb: string | undefined
  onUnitChange: (unit: CanvasBillingUnit) => void
  /** How reference materials are charged; null charges none. Not offered for million-Token pricing. */
  inputSurcharge: CanvasInputSurchargeSetting | null
  onInputSurchargeChange: (next: CanvasInputSurchargeSetting | null) => void
  /** Whether prices follow a generated specification, which names the reference video choice. */
  pricedBySpecification: boolean
}) {
  const { t, i18n } = useTranslation()
  const { model } = props
  const fixed =
    model.allowedBillingUnits.length === 1 && model.billingUnitState !== 'MIXED'
  const unitLabel = t(billingUnitLabelKey(props.billingUnit))
  const hint = FIXED_UNIT_HINT_KEYS[props.billingUnit]
  const rate = props.pointsPerRmb ? (
    <span>
      {t('{{label}}: ', { label: t('Pricing rate snapshot') })}
      {formatExactRmbReference(
        props.pointsPerRmb,
        toIntlLocale(i18n.resolvedLanguage ?? i18n.language),
        4
      )}{' '}
      {t('points per RMB')}
    </span>
  ) : null
  let notice: string | null = null
  if (model.billingUnitState === 'MIXED') {
    notice = `${t(
      'Published pricing contains mixed billing units. Choose one unit and re-enter every scope and price plan before publishing.'
    )} ${model.publishedBillingUnits
      .map((unit) => t(billingUnitLabelKey(unit)))
      .join(' · ')}`
  } else if (props.unitChange) {
    notice = t(
      'The billing unit was changed. Re-enter every pricing scope and price plan before publishing.'
    )
  }
  return (
    <div className='text-muted-foreground flex flex-col gap-2 text-sm'>
      <div className='flex flex-wrap items-center gap-x-3 gap-y-2'>
        {fixed ? (
          <span>
            {t('{{label}}: ', { label: t('Billing unit') })}
            {hint
              ? t('{{label}} ({{detail}})', {
                  label: unitLabel,
                  detail: t(hint),
                })
              : unitLabel}
          </span>
        ) : (
          <span className='inline-flex items-center gap-2'>
            <Label htmlFor='model-pricing-unit' className='text-foreground'>
              {t('Billing unit')}
            </Label>
            <Select
              value={props.unitChosen ? props.billingUnit : ''}
              onValueChange={(value) =>
                props.onUnitChange(value as CanvasBillingUnit)
              }
            >
              <SelectTrigger id='model-pricing-unit' className='h-8 w-36'>
                <SelectValue placeholder={t('Billing unit')}>
                  {props.unitChosen ? unitLabel : undefined}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {model.allowedBillingUnits.map((unit) => (
                  <SelectItem key={unit} value={unit}>
                    {t(billingUnitLabelKey(unit))}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </span>
        )}
        {rate}
        {/* Set in the model configuration, so shown here only (a text model's tiers and two cache writes). */}
        {props.billingUnit === 'MILLION_TOKENS' && model.inputTiers?.length ? (
          <span>
            {t('{{label}}: ', { label: t('Input tiers') })}
            {inputTiersSummary(model.inputTiers, t)}
          </span>
        ) : null}
        {props.billingUnit === 'MILLION_TOKENS' &&
        model.tokenCategories.includes('cacheWrite1h') ? (
          <span>
            {t('{{label}}: ', { label: t('Cache write') })}
            {t('5-minute and 1-hour writes priced apart')}
          </span>
        ) : null}
        {props.billingUnit === 'MILLION_TOKENS' &&
        (model.inputTiers?.length ||
          model.tokenCategories.includes('cacheWrite1h')) ? (
          <span>{t('Change them in the model configuration')}</span>
        ) : null}
        {unitChargesMaterials(props.billingUnit) && props.unitChosen ? (
          <InputSurchargeControls
            pricedBySpecification={props.pricedBySpecification}
            byGeneratedSeconds={
              model.capability === 'video.generate' &&
              props.billingUnit === 'SECOND'
            }
            availability={model.inputSurcharge?.availability}
            value={props.inputSurcharge}
            onChange={props.onInputSurchargeChange}
          />
        ) : null}
      </div>
      {props.billingUnit === 'REQUEST' && model.fixedRequestBatchSize ? (
        <p role='note'>
          {t(
            'This model always returns {{count}} images per request. Enter the price of one whole request ({{count}} images), not the price of one image.',
            { count: model.fixedRequestBatchSize }
          )}
        </p>
      ) : null}
      {notice ? (
        <p
          role={model.billingUnitState === 'MIXED' ? 'alert' : 'status'}
          className='text-foreground rounded-lg border border-amber-500/40 bg-amber-500/10 p-3'
        >
          {notice}
        </p>
      ) : null}
    </div>
  )
}
