/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { PARAM_RULE_MODES } from '@pixmiao/model-catalog/request-validator'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { Input } from '@/components/ui/input'

import type { ParamRule } from '../../catalog-edit-logic'
import {
  catalogAspectRatioLabel,
  catalogVideoModeLabel,
} from '../catalog-plan-labels'
import { EditField, ValuePills } from './EditFields'

function toggled<T>(list: T[], value: T): T[] {
  return list.includes(value)
    ? list.filter((entry) => entry !== value)
    : [...list, value]
}

// A rule keeps showing a value the model's own choices no longer list, so it can still be seen and taken out.
function withRuleValues<T>(choices: T[], values: T[] | undefined): T[] {
  return [...new Set([...choices, ...(values ?? [])])]
}

// An empty list or range means "no change", so it leaves the rule instead of being written as an empty value.
function withPart<T extends object, K extends keyof T>(
  target: T,
  key: K,
  value: T[K] | undefined
): T {
  const next = { ...target }
  const empty =
    value === undefined ||
    (Array.isArray(value) && value.length === 0) ||
    (typeof value === 'object' && Object.keys(value as object).length === 0)
  if (empty) delete next[key]
  else next[key] = value
  return next
}

/**
 * Catalog `paramSchema.rules` of a video model (CATALOG-PARAM-RULES-001): for the modes or resolutions a rule names,
 * it changes the aspect ratios or the lengths the canvas offers; a later rule wins. The resolutions themselves stay
 * fixed, as prices follow them. The length a rule changes follows how the model offers lengths: bounds of the overall
 * range, or some of its fixed choices.
 */
export function ParamRulesField(props: {
  rules: ParamRule[]
  qualities: string[]
  ratioChoices: string[]
  range: ParamRule['set']['durationRange']
  durationChoices: number[]
  error?: string
  was?: string
  onChange: (next: ParamRule[] | undefined) => void
}) {
  const { t } = useTranslation()
  // Rules have no identity of their own, and a row must keep its focus while it is typed in.
  const rowIds = useRef<string[]>([])
  while (rowIds.current.length < props.rules.length) {
    rowIds.current.push(crypto.randomUUID())
  }
  const modeLabels = Object.fromEntries(
    PARAM_RULE_MODES.map((mode) => [mode, catalogVideoModeLabel(t, mode)])
  )
  const ratioOptions = [...props.ratioChoices, 'adaptive']
  const ratioLabels = Object.fromEntries(
    ratioOptions.map((ratio) => [ratio, catalogAspectRatioLabel(t, ratio)])
  )
  const durationOptions = (rule: ParamRule) =>
    withRuleValues(props.durationChoices, rule.set.durations).sort(
      (left, right) => left - right
    )
  const write = (next: ParamRule[]) =>
    props.onChange(next.length ? next : undefined)
  const update = (index: number, change: (rule: ParamRule) => ParamRule) =>
    write(
      props.rules.map((rule, position) =>
        position === index ? change(rule) : rule
      )
    )
  return (
    <EditField
      label={t('Rules')}
      wide
      help={t(
        'Optional. A rule changes the aspect ratios or the length for the modes or resolutions it names; leave a part empty to keep the model’s own. A later rule wins.'
      )}
      error={props.error}
      was={props.was}
    >
      {() => (
        <div className='space-y-3'>
          {props.rules.map((rule, index) => (
            <div
              key={rowIds.current[index]}
              role='group'
              aria-label={t('Rule {{n}}', { n: index + 1 })}
              className='space-y-2 rounded-md border p-3'
            >
              <div className='flex items-center justify-between gap-2'>
                <span className='text-sm font-medium'>
                  {t('Rule {{n}}', { n: index + 1 })}
                </span>
                <button
                  type='button'
                  className='text-muted-foreground text-sm hover:underline'
                  onClick={() => {
                    rowIds.current.splice(index, 1)
                    write(
                      props.rules.filter((_, position) => position !== index)
                    )
                  }}
                >
                  {t('Delete')}
                </button>
              </div>
              <ValuePills
                label={t('For modes')}
                options={[...PARAM_RULE_MODES]}
                labels={modeLabels}
                selected={rule.when.mode ?? []}
                onToggle={(value) =>
                  update(index, (current) => ({
                    ...current,
                    when: withPart(
                      current.when,
                      'mode',
                      toggled(current.when.mode ?? [], value)
                    ),
                  }))
                }
              />
              {props.qualities.length ? (
                <ValuePills
                  label={t('For resolutions')}
                  options={props.qualities}
                  selected={rule.when.quality ?? []}
                  onToggle={(value) =>
                    update(index, (current) => ({
                      ...current,
                      when: withPart(
                        current.when,
                        'quality',
                        toggled(current.when.quality ?? [], value)
                      ),
                    }))
                  }
                />
              ) : null}
              <ValuePills
                label={t('Aspect ratios offered')}
                options={withRuleValues(ratioOptions, rule.set.aspectRatios)}
                labels={ratioLabels}
                selected={rule.set.aspectRatios ?? []}
                onToggle={(value) =>
                  update(index, (current) => ({
                    ...current,
                    set: withPart(
                      current.set,
                      'aspectRatios',
                      toggled(current.set.aspectRatios ?? [], value)
                    ),
                  }))
                }
              />
              {durationOptions(rule).length ? (
                <ValuePills
                  label={t('Lengths offered')}
                  options={durationOptions(rule).map(String)}
                  labels={Object.fromEntries(
                    durationOptions(rule).map((value) => [
                      String(value),
                      t('{{seconds}} s', { seconds: value }),
                    ])
                  )}
                  selected={(rule.set.durations ?? []).map(String)}
                  onToggle={(value) =>
                    update(index, (current) => ({
                      ...current,
                      set: withPart(
                        current.set,
                        'durations',
                        toggled(
                          current.set.durations ?? [],
                          Number(value)
                        ).sort((left, right) => left - right)
                      ),
                    }))
                  }
                />
              ) : null}
              {props.range || rule.set.durationRange ? (
                <div className='flex flex-wrap items-center gap-2'>
                  {(['min', 'max', 'step'] as const).map((part) => (
                    <Input
                      key={part}
                      className='w-28'
                      type='number'
                      aria-label={
                        {
                          min: t('Shortest (seconds)'),
                          max: t('Longest (seconds)'),
                          step: t('Step (seconds)'),
                        }[part]
                      }
                      placeholder={t('Keep {{value}}', {
                        value: props.range?.[part] ?? '—',
                      })}
                      value={rule.set.durationRange?.[part] ?? ''}
                      onChange={(event) =>
                        update(index, (current) => ({
                          ...current,
                          set: withPart(
                            current.set,
                            'durationRange',
                            withPart(
                              current.set.durationRange ?? {},
                              part,
                              event.target.value === ''
                                ? undefined
                                : Number(event.target.value)
                            )
                          ),
                        }))
                      }
                    />
                  ))}
                </div>
              ) : null}
            </div>
          ))}
          <button
            type='button'
            className='text-primary text-sm hover:underline'
            onClick={() => write([...props.rules, { when: {}, set: {} }])}
          >
            {t('Add a rule')}
          </button>
        </div>
      )}
    </EditField>
  )
}
