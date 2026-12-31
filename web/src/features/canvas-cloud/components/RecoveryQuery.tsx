/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { toIntlLocale } from '@/i18n/languages'
import { cn } from '@/lib/utils'

import {
  isStillGenerating,
  recoveryQueryProblem,
  recoveryResultLabelKeys,
  UPSTREAM_TASK_ID_MAX_LENGTH,
} from '../result-recovery'
import type {
  CanvasAdminResultRecoveryOptions,
  CanvasAdminTaskRecoveryQuery,
} from '../types'
import type {
  RecoveryQueryError,
  useRecoveryQuery,
} from '../use-recovery-query'

type QueryItem = CanvasAdminTaskRecoveryQuery['items'][number]

const errorLabels: Record<RecoveryQueryError, string> = {
  empty: 'Enter an upstream task ID',
  taken: 'This ID belongs to another task and cannot be used',
  changed:
    'The task or its points changed and were refreshed. Check them and submit again.',
  failed: 'Submission failed. Please try again.',
}

/** Looks results up at the provider by upstream task ID and picks the found ones to deliver. */
export function RecoveryQuery(props: {
  mediaType: CanvasAdminResultRecoveryOptions['mediaType']
  /** A separation that has not split yet asks with one ID and finds one result per track. */
  unsplit: boolean
  state: ReturnType<typeof useRecoveryQuery>
  onChange: () => void
}) {
  const { t } = useTranslation()
  const { state } = props
  const several = state.rows.length > 1
  // The only result of a task needs no name; the only one left of several does.
  const named = several || state.rows.some((row) => row.outputIndex > 0)
  const label = (outputIndex: number) =>
    t(recoveryResultLabelKeys[props.mediaType], { count: outputIndex + 1 })
  const settled = !state.waiting && !state.failed
  const found = (outputIndex: number) =>
    settled
      ? state.results.find((item) => item.outputIndex === outputIndex)
      : undefined
  const pick = (item: QueryItem) => (
    <Checkbox
      aria-label={t('Deliver {{value}}', { value: label(item.outputIndex) })}
      disabled={!item.file}
      checked={state.chosen.includes(item.outputIndex)}
      onCheckedChange={(checked) => {
        state.setChosen(item.outputIndex, checked === true)
        props.onChange()
      }}
    />
  )
  const queryButton = (
    <Button
      type='button'
      variant='outline'
      className='shrink-0'
      disabled={state.waiting}
      onClick={() => {
        props.onChange()
        state.query()
      }}
    >
      {state.waiting ? t('Querying...') : t('Look up results')}
    </Button>
  )
  return (
    <div className='space-y-2'>
      {state.rows.map((row) => {
        const id = `recovery-id-${row.outputIndex}`
        const item = props.unsplit ? undefined : found(row.outputIndex)
        const invalid =
          state.error === 'taken' ||
          (state.error === 'empty' && row.id.trim() === '')
        return (
          <div key={row.outputIndex} className='space-y-1'>
            <div className='flex items-center gap-2'>
              {item && several ? pick(item) : null}
              {named ? (
                <label
                  htmlFor={id}
                  className='min-w-12 shrink-0 text-sm font-medium'
                >
                  {label(row.outputIndex)}
                </label>
              ) : null}
              <Input
                id={id}
                className='font-mono'
                autoComplete='off'
                spellCheck={false}
                value={row.id}
                maxLength={UPSTREAM_TASK_ID_MAX_LENGTH}
                placeholder={t('Provider task ID to look up')}
                aria-label={
                  named ? undefined : t('Provider task ID to look up')
                }
                aria-invalid={invalid}
                aria-describedby={invalid ? 'recovery-query-error' : undefined}
                disabled={state.waiting}
                onChange={(event) => {
                  state.setId(row.outputIndex, event.target.value)
                  props.onChange()
                }}
              />
              {several ? null : queryButton}
            </div>
            {item ? (
              <FoundResult
                item={item}
                className={several ? 'ps-22' : 'ps-2.5'}
              />
            ) : null}
          </div>
        )
      })}
      {several ? queryButton : null}
      {settled && props.unsplit
        ? state.results.map((item) => (
            <div
              key={item.outputIndex}
              className='flex items-center gap-2 text-sm'
            >
              {state.results.length > 1 ? pick(item) : null}
              <span className='min-w-12 shrink-0 font-medium'>
                {label(item.outputIndex)}
              </span>
              <FoundResult item={item} />
            </div>
          ))
        : null}
      {state.error ? (
        <p
          id='recovery-query-error'
          className='text-destructive text-xs'
          role='alert'
        >
          {t(errorLabels[state.error])}
        </p>
      ) : null}
      {state.failed && !state.waiting ? (
        <p className='text-destructive text-xs' role='alert'>
          {t('The lookup did not finish. Try again.')}
        </p>
      ) : null}
    </div>
  )
}

/** The found file in one line, or why there is none. */
function FoundResult(props: { item: QueryItem; className?: string }) {
  const { t, i18n } = useTranslation()
  const { item } = props
  const locale = toIntlLocale(i18n.language)
  const problem = recoveryQueryProblem(item)
  const { file } = item
  let text = problem ? t(problem) : ''
  if (!problem && file) {
    text = [
      file.mimeType.split('/')[1]?.toUpperCase(),
      file.widthPx && file.heightPx ? `${file.widthPx}×${file.heightPx}` : null,
      new Intl.NumberFormat(locale, {
        style: 'unit',
        unit: 'megabyte',
        maximumFractionDigits: 1,
      }).format(Math.max(0.1, file.sizeBytes / 1024 / 1024)),
      file.durationMs === null
        ? null
        : t('{{seconds}} s', {
            seconds: new Intl.NumberFormat(locale, {
              maximumFractionDigits: 1,
            }).format(file.durationMs / 1000),
          }),
    ]
      .filter(Boolean)
      .join(' · ')
  }
  return (
    <p
      role='status'
      className={cn(
        'text-xs',
        problem && !isStillGenerating(item)
          ? 'text-destructive'
          : 'text-muted-foreground',
        props.className
      )}
    >
      {text}
    </p>
  )
}
