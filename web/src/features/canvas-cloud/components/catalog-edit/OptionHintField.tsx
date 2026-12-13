/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { HINT_MAX_LENGTH } from '@pixmiao/model-catalog/request-validator'
import { useTranslation } from 'react-i18next'

import { Input } from '@/components/ui/input'

import { EditField } from './EditFields'

type HintedOption = { key: string; hint?: string }

/**
 * The line the canvas shows under an option's control, such as a suggested value (Catalog option `hint`,
 * AUDIO-EMOTION-001). It exists only while the field is an option the user sets; an empty hint leaves the key out.
 */
export function OptionHintField(props: {
  optionKey: string
  options: HintedOption[]
  error?: string
  onOptions: (options: HintedOption[]) => void
}) {
  const { t } = useTranslation()
  const option = props.options.find((entry) => entry.key === props.optionKey)
  if (!option) return null
  const withHint = (entry: HintedOption, hint: string) => {
    const { hint: _hint, ...rest } = entry
    return hint === '' ? rest : { ...rest, hint }
  }
  return (
    <EditField
      label={t('Hint under the control')}
      wide
      help={t(
        'Optional. One line under this control on the canvas, such as a suggested value; at most {{max}} characters.',
        { max: HINT_MAX_LENGTH }
      )}
      error={props.error}
    >
      {(id, describedBy) => (
        <Input
          id={id}
          aria-describedby={describedBy}
          aria-invalid={props.error ? true : undefined}
          value={option.hint ?? ''}
          onChange={(event) =>
            props.onOptions(
              props.options.map((entry) =>
                entry.key === props.optionKey
                  ? withHint(entry, event.target.value)
                  : entry
              )
            )
          }
        />
      )}
    </EditField>
  )
}
