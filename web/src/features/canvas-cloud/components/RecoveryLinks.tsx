/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { Plus, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

import {
  recoveryLinkProblem,
  RECOVERY_URL_MAX_LENGTH,
  recoveryResultLabelKeys,
} from '../result-recovery'
import type { CanvasAdminResultRecoveryOptions } from '../types'

/** One link per result, each naming the provider task to look for; a separation takes one per track. */
export function RecoveryLinks(props: {
  options: CanvasAdminResultRecoveryOptions
  /** The links by result position. */
  links: string[]
  showErrors: boolean
  onChange: (links: string[]) => void
}) {
  const { t } = useTranslation()
  const { options, links } = props
  const tracks = options.maxTracks !== null
  const upstreamTaskId = options.targets[0]?.upstreamTaskId ?? null
  const rows = tracks
    ? Array.from({ length: Math.max(1, links.length) }, (_, outputIndex) => ({
        outputIndex,
        upstreamTaskId,
      }))
    : options.targets
  // The only result of a task needs no name; the only one left of several does.
  const named = rows.length > 1 || rows.some((row) => row.outputIndex > 0)
  const setLink = (outputIndex: number, link: string) => {
    const next = Array.from(
      { length: Math.max(links.length, outputIndex + 1) },
      (_, index) => links[index] ?? ''
    )
    next[outputIndex] = link
    props.onChange(next)
  }
  return (
    <div className='space-y-2'>
      {rows.map((row) => {
        const id = `recovery-link-${row.outputIndex}`
        const link = links[row.outputIndex] ?? ''
        const label = t(recoveryResultLabelKeys[options.mediaType], {
          count: row.outputIndex + 1,
        })
        const problem =
          props.showErrors && link.trim() !== ''
            ? recoveryLinkProblem(link)
            : null
        const invalid = problem !== null
        return (
          <div key={row.outputIndex} className='space-y-1'>
            <div className='flex items-center gap-2'>
              {named ? (
                <label
                  htmlFor={id}
                  className='min-w-12 shrink-0 text-sm font-medium'
                >
                  {label}
                </label>
              ) : null}
              <Input
                id={id}
                type='url'
                inputMode='url'
                autoComplete='off'
                value={link}
                aria-label={named ? undefined : t('Download link')}
                aria-invalid={invalid}
                aria-describedby={invalid ? `${id}-error` : undefined}
                title={row.upstreamTaskId ?? undefined}
                placeholder={
                  row.upstreamTaskId
                    ? t('Download link of {{id}}', { id: row.upstreamTaskId })
                    : t('Download link')
                }
                onChange={(event) =>
                  setLink(row.outputIndex, event.target.value)
                }
              />
              {tracks && rows.length > 1 ? (
                <Button
                  type='button'
                  variant='ghost'
                  size='icon-sm'
                  aria-label={t('Remove {{value}}', { value: label })}
                  onClick={() =>
                    props.onChange(
                      links.filter((_, index) => index !== row.outputIndex)
                    )
                  }
                >
                  <Trash2 aria-hidden='true' />
                </Button>
              ) : null}
            </div>
            {invalid ? (
              <p
                id={`${id}-error`}
                className='text-destructive text-xs'
                role='alert'
              >
                {problem === 'too-long'
                  ? t('The link must not exceed {{max}} characters.', {
                      max: RECOVERY_URL_MAX_LENGTH,
                    })
                  : t(
                      'Enter an HTTP or HTTPS URL without a user name or password.'
                    )}
              </p>
            ) : null}
          </div>
        )
      })}
      {options.maxTracks !== null && rows.length < options.maxTracks ? (
        <Button
          type='button'
          variant='outline'
          size='sm'
          onClick={() => setLink(rows.length, '')}
        >
          <Plus aria-hidden='true' />
          {t('Add a track')}
        </Button>
      ) : null}
    </div>
  )
}
