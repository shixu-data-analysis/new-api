/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import type { AudioSlot } from '@pixmiao/model-catalog/request-validator'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { Input } from '@/components/ui/input'

import { EditField, SwitchField } from './EditFields'

/**
 * What each reference audio of an audio model is for, in order (Catalog `referenceLimits.audioSlots`,
 * AUDIO-EMOTION-001): the canvas names each audio by its slot and sends it with the slot's role. The fewest and most
 * reference audios follow the slots, so the administrator sets them here once; the model form checks the rest.
 */
export function AudioSlotsField(props: {
  limits: Record<string, unknown>
  error?: string
  set: (keys: string[], value: unknown) => void
}) {
  const { t } = useTranslation()
  // The slots have no identity of their own, and a row must keep its focus while it is typed in.
  const rowIds = useRef<string[]>([])
  const slots = (
    Array.isArray(props.limits.audioSlots) ? props.limits.audioSlots : []
  ) as AudioSlot[]
  while (rowIds.current.length < slots.length) {
    rowIds.current.push(crypto.randomUUID())
  }
  // Every required slot must be filled, and no audio goes past the last slot.
  const write = (next: AudioSlot[]) => {
    props.set(['referenceLimits', 'audioSlots'], next.length ? next : undefined)
    if (!next.length) return
    const required = next.filter((slot) => slot.required).length
    props.set(['referenceLimits', 'minAudioReferences'], required || undefined)
    props.set(['referenceLimits', 'maxAudioReferences'], next.length)
  }
  const update = (index: number, change: (slot: AudioSlot) => AudioSlot) =>
    write(
      slots.map((slot, position) => (position === index ? change(slot) : slot))
    )
  const withHint = (slot: AudioSlot, hint: string) => {
    const { hint: _hint, ...rest } = slot
    return hint === '' ? rest : { ...rest, hint }
  }
  const moveUp = (index: number) => {
    const ids = rowIds.current
    ;[ids[index - 1], ids[index]] = [ids[index], ids[index - 1]]
    const next = [...slots]
    ;[next[index - 1], next[index]] = [next[index], next[index - 1]]
    write(next)
  }
  return (
    <EditField
      label={t('Audio slots')}
      wide
      help={t(
        'Optional. What each reference audio is for, in order, such as a voice and then an emotion; the user drags the audios into order. Required slots come first. The fewest and most reference audios follow the slots.'
      )}
      error={props.error}
    >
      {(id, describedBy) => (
        <div className='space-y-2'>
          {slots.map((slot, index) => (
            <div
              key={rowIds.current[index]}
              className='flex flex-wrap items-center gap-2'
            >
              <Input
                id={index === 0 ? id : undefined}
                aria-describedby={describedBy}
                aria-label={t('Role sent to the interface')}
                aria-invalid={props.error ? true : undefined}
                className='w-40 font-mono'
                placeholder={t('Role sent to the interface')}
                value={slot.role}
                onChange={(event) =>
                  update(index, (current) => ({
                    ...current,
                    role: event.target.value,
                  }))
                }
              />
              <Input
                aria-label={t('Name on the canvas')}
                className='w-32'
                placeholder={t('Name on the canvas')}
                value={slot.label}
                onChange={(event) =>
                  update(index, (current) => ({
                    ...current,
                    label: event.target.value,
                  }))
                }
              />
              <SwitchField
                label={t('Required')}
                checked={slot.required}
                onChange={(next) =>
                  update(index, (current) => ({ ...current, required: next }))
                }
              />
              <Input
                aria-label={t('Hint on the canvas')}
                className='min-w-48 flex-1'
                placeholder={t('Hint on the canvas')}
                value={slot.hint ?? ''}
                onChange={(event) =>
                  update(index, (current) =>
                    withHint(current, event.target.value)
                  )
                }
              />
              {index > 0 ? (
                <button
                  type='button'
                  className='text-muted-foreground text-sm hover:underline'
                  onClick={() => moveUp(index)}
                >
                  {t('Move up')}
                </button>
              ) : null}
              <button
                type='button'
                className='text-muted-foreground text-sm hover:underline'
                onClick={() => {
                  rowIds.current.splice(index, 1)
                  write(slots.filter((_, position) => position !== index))
                }}
              >
                {t('Delete')}
              </button>
            </div>
          ))}
          <button
            type='button'
            className='text-primary text-sm hover:underline'
            onClick={() =>
              write([
                ...slots,
                { role: '', label: '', required: slots.length === 0 },
              ])
            }
          >
            {t('Add a slot')}
          </button>
        </div>
      )}
    </EditField>
  )
}
