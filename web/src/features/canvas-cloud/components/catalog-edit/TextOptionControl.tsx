/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { TEXT_OPTION_MAX_LENGTH } from '@pixmiao/model-catalog/request-validator'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'

import { EditField } from './EditFields'

/** A model option the user writes freely (Catalog `text`), with suggestions shown on the canvas. */
export type TextOption = {
  key: string
  label: string
  type: 'text'
  maxLength: number
  values?: Array<{ value: string; label: string }>
}

/**
 * The controls of a text option: its name on the canvas, its maximum length, the suggestions and the default text. The
 * model form checks the values by the shared validator's rule, so these controls only edit them and show what it found.
 */
export function TextOptionControl(props: {
  option: TextOption
  value: unknown
  error?: string
  errorOf?: (part: 'label' | 'maxLength' | 'values') => string | undefined
  onOption: (option: TextOption) => void
  onDefault: (value: string) => void
  onStop: () => void
}) {
  const { t } = useTranslation()
  const labelError = props.errorOf?.('label')
  const maxLengthError = props.errorOf?.('maxLength')
  const suggestionsError = props.errorOf?.('values')
  // Suggestions have no identity of their own, and a row must keep its focus while it is typed.
  const rowIds = useRef<string[]>([])
  const suggestions = props.option.values ?? []
  while (rowIds.current.length < suggestions.length) {
    rowIds.current.push(crypto.randomUUID())
  }
  const writeSuggestions = (next: Array<{ value: string; label: string }>) =>
    props.onOption({
      ...props.option,
      values: next.length ? next : undefined,
    })
  return (
    <div className='grid gap-3 sm:grid-cols-[minmax(0,1fr)_11rem] md:col-span-2'>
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
      <EditField label={t('Maximum characters')} error={maxLengthError}>
        {(id, describedBy) => (
          <Input
            id={id}
            aria-describedby={describedBy}
            aria-invalid={maxLengthError ? true : undefined}
            type='number'
            min={1}
            max={TEXT_OPTION_MAX_LENGTH}
            value={props.option.maxLength}
            onChange={(event) =>
              props.onOption({
                ...props.option,
                maxLength: Number(event.target.value),
              })
            }
          />
        )}
      </EditField>
      <EditField label={t('Default text')} error={props.error} wide>
        {(id, describedBy) => (
          <Textarea
            id={id}
            aria-describedby={describedBy}
            aria-invalid={props.error ? true : undefined}
            rows={2}
            value={typeof props.value === 'string' ? props.value : ''}
            onChange={(event) => props.onDefault(event.target.value)}
          />
        )}
      </EditField>
      <div className='space-y-2 sm:col-span-2'>
        <p className='text-muted-foreground text-xs'>
          {t(
            'Suggestions are shown on the canvas as common choices; the user can still write other text.'
          )}
        </p>
        {suggestions.map((entry, index) => (
          <div
            key={rowIds.current[index]}
            className='flex flex-wrap items-center gap-2'
          >
            <Input
              aria-label={t('Suggested text')}
              className='w-56'
              value={entry.value}
              onChange={(event) =>
                writeSuggestions(
                  suggestions.map((item, position) =>
                    position === index
                      ? { ...item, value: event.target.value }
                      : item
                  )
                )
              }
            />
            <Input
              aria-label={t('Name on the canvas')}
              className='w-32'
              placeholder={t('Name on the canvas')}
              value={entry.label}
              onChange={(event) =>
                writeSuggestions(
                  suggestions.map((item, position) =>
                    position === index
                      ? { ...item, label: event.target.value }
                      : item
                  )
                )
              }
            />
            <button
              type='button'
              className='text-muted-foreground text-sm hover:underline'
              onClick={() => {
                rowIds.current.splice(index, 1)
                writeSuggestions(
                  suggestions.filter((_, position) => position !== index)
                )
              }}
            >
              {t('Delete')}
            </button>
          </div>
        ))}
        <div className='flex flex-wrap items-center gap-3'>
          <button
            type='button'
            className='text-primary text-sm hover:underline'
            onClick={() =>
              writeSuggestions([...suggestions, { value: '', label: '' }])
            }
          >
            {t('Add a suggestion')}
          </button>
          <button
            type='button'
            className='text-primary text-sm hover:underline'
            onClick={props.onStop}
          >
            {t('Use a fixed value')}
          </button>
        </div>
        {suggestionsError ? (
          <p className='text-destructive text-xs' role='alert'>
            {suggestionsError}
          </p>
        ) : null}
      </div>
    </div>
  )
}
