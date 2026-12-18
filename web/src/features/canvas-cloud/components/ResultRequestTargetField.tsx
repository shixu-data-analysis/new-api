/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { useTranslation } from 'react-i18next'

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select'

import type { ResultRequestTargetState } from '../result-request-target'
import { CanvasLocalizedSelectValue } from './CanvasLocalizedSelectValue'
import { CopyableText } from './CopyableText'

/**
 * Chooses the result of a manual result or a refetch and shows the Provider task that covers it. Says so when the chosen
 * result stopped qualifying, and names the only result of a task with several results.
 */
export function ResultRequestTargetField(props: {
  /** Prefixes the element ids, unique per dialog. */
  id: string
  state: ResultRequestTargetState
  onChoose: (outputIndex: number) => void
  outputCount: number
  /** Keys of what is said when the chosen result stopped qualifying ({{position}}), when none qualifies, and how many do ({{count}}). */
  lostKey: string
  noneKey: string
  countKey: string
  /** Key of a hint under a Provider task ID, if any. */
  upstreamHintKey?: string
}) {
  const { t } = useTranslation()
  const { target, eligible, valid, lost, upstreamTaskId } = props.state
  return (
    <>
      {lost ? (
        <p
          className='border-destructive/35 text-destructive rounded-md border p-3 text-sm'
          role='alert'
        >
          {eligible.length > 0
            ? t(props.lostKey, { position: (target as number) + 1 })
            : t(props.noneKey)}
        </p>
      ) : null}
      {props.outputCount > 1 && eligible.length === 1 && valid ? (
        <div className='space-y-1'>
          <span className='text-sm font-medium'>{t('Result')}</span>
          <p className='text-sm'>
            {t('Result {{position}}', { position: (target as number) + 1 })}
          </p>
        </div>
      ) : null}
      {eligible.length > 1 || (lost && eligible.length > 0) ? (
        <div className='space-y-1'>
          <span id={`${props.id}-output-label`} className='text-sm font-medium'>
            {t('Result')}
          </span>
          <Select
            value={valid ? String(target) : ''}
            onValueChange={(value) => props.onChoose(Number(value))}
          >
            <SelectTrigger
              className='w-full min-w-0'
              aria-labelledby={`${props.id}-output-label`}
              aria-describedby={`${props.id}-output-help`}
            >
              <CanvasLocalizedSelectValue
                value={valid ? String(target) : null}
                displayValue={t('Result {{position}}', {
                  position: (target ?? 0) + 1,
                })}
                placeholderKey='Choose a result'
              />
            </SelectTrigger>
            <SelectContent>
              {eligible.map((index) => (
                <SelectItem key={index} value={String(index)}>
                  {t('Result {{position}}', { position: index + 1 })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p
            id={`${props.id}-output-help`}
            className='text-muted-foreground text-xs'
          >
            {t(props.countKey, { count: eligible.length })}
          </p>
        </div>
      ) : null}
      {valid ? (
        <div className='space-y-1'>
          <span className='text-sm font-medium'>{t('Upstream task ID')}</span>
          {upstreamTaskId ? (
            <div className='font-mono text-sm'>
              <CopyableText
                value={upstreamTaskId}
                copyLabel={t('Upstream task ID')}
              />
            </div>
          ) : (
            <p className='text-sm'>—</p>
          )}
          {upstreamTaskId && props.upstreamHintKey ? (
            <p className='text-muted-foreground text-xs'>
              {t(props.upstreamHintKey)}
            </p>
          ) : null}
          {upstreamTaskId ? null : (
            <p className='text-muted-foreground text-xs'>
              {t('This result has no API provider task ID.')}
            </p>
          )}
        </div>
      ) : null}
    </>
  )
}
