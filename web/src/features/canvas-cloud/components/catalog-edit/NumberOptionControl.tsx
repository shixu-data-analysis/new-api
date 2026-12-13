/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { useTranslation } from 'react-i18next'

import { Input } from '@/components/ui/input'

import { EditField } from './EditFields'

/** A model option the user sets on a slider (Catalog `number`, AUDIO-EMOTION-001). */
export type NumberOption = {
  key: string
  label: string
  type: 'number'
  min: number
  max: number
  step: number
}

/**
 * The controls of a number option: its name on the canvas, its range, the slider's step and the default. The model form
 * checks them by the shared validator's rule, so these controls only edit them and show what it found.
 */
export function NumberOptionControl(props: {
  option: NumberOption
  value: unknown
  error?: string
  errorOf?: (part: 'label' | 'range') => string | undefined
  onOption: (option: NumberOption) => void
  onDefault: (value: number | undefined) => void
  onStop: () => void
}) {
  const { t } = useTranslation()
  const labelError = props.errorOf?.('label')
  const rangeError = props.errorOf?.('range')
  const bound = (part: 'min' | 'max' | 'step', label: string) => (
    <EditField label={label}>
      {(id) => (
        <Input
          id={id}
          aria-invalid={rangeError ? true : undefined}
          className='font-mono'
          type='number'
          value={Number.isFinite(props.option[part]) ? props.option[part] : ''}
          onChange={(event) =>
            props.onOption({
              ...props.option,
              [part]:
                event.target.value === ''
                  ? Number.NaN
                  : Number(event.target.value),
            })
          }
        />
      )}
    </EditField>
  )
  return (
    <div className='grid gap-3 md:col-span-2'>
      <EditField label={t('Name on the canvas')} error={labelError}>
        {(id, describedBy) => (
          <Input
            id={id}
            aria-describedby={describedBy}
            aria-invalid={labelError ? true : undefined}
            value={props.option.label}
            onChange={(event) =>
              props.onOption({ ...props.option, label: event.target.value })
            }
          />
        )}
      </EditField>
      <div className='grid grid-cols-2 gap-3 sm:grid-cols-4'>
        {bound('min', t('Smallest value'))}
        {bound('max', t('Largest value'))}
        {bound('step', t('Slider step'))}
        <EditField label={t('Default')} error={props.error}>
          {(id, describedBy) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              aria-invalid={props.error ? true : undefined}
              className='font-mono'
              type='number'
              step={props.option.step}
              value={typeof props.value === 'number' ? props.value : ''}
              onChange={(event) =>
                props.onDefault(
                  event.target.value === ''
                    ? undefined
                    : Number(event.target.value)
                )
              }
            />
          )}
        </EditField>
      </div>
      {rangeError ? (
        <p className='text-destructive text-xs' role='alert'>
          {rangeError}
        </p>
      ) : null}
      <div className='flex flex-wrap items-center gap-3'>
        <p className='text-muted-foreground text-xs'>
          {t(
            'The canvas shows a slider; any number from the smallest to the largest value is accepted.'
          )}
        </p>
        <button
          type='button'
          className='text-primary text-sm hover:underline'
          onClick={props.onStop}
        >
          {t('Use a fixed value')}
        </button>
      </div>
    </div>
  )
}
