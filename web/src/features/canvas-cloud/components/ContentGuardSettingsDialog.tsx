/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'

import type { ContentGuardSettingsInput } from '../content-guard-api'
import { formatCanvasDateTimeMinutes } from '../formatters'
import { CanvasFormDialog } from './CanvasFormDialog'
import { NotificationSendTo } from './NotificationSendTo'

// The ranges Cloud accepts (contentGuardSettingsSchema).
const REJECTIONS_RANGE = { min: 2, max: 20 }
const SIMILARITY_RANGE = { min: 50, max: 100 }
const HOURS_RANGE = { min: 1, max: 168 }
const MESSAGE_MAX_LENGTH = 300

const inRange = (value: string, range: { min: number; max: number }) =>
  /^\d+$/.test(value) &&
  Number(value) >= range.min &&
  Number(value) <= range.max

/** A number inside a sentence, as 客服设置 lays out its alert times. */
function InlineNumber(props: {
  label: string
  value: string
  invalid: boolean
  describedBy?: string
  onChange: (value: string) => void
}) {
  return (
    <Input
      className='w-16 text-center tabular-nums'
      inputMode='numeric'
      aria-label={props.label}
      aria-invalid={props.invalid}
      aria-describedby={props.invalid ? props.describedBy : undefined}
      value={props.value}
      onChange={(event) => props.onChange(event.target.value.trim())}
    />
  )
}

/** 内容拦截 › 设置: when a pause starts, how long it lasts, what the customer reads, and where the alert goes. */
export function ContentGuardSettingsDialog(props: {
  settings: ContentGuardSettingsInput
  saving: boolean
  onSave: (settings: ContentGuardSettingsInput) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const [rejections, setRejections] = useState(
    String(props.settings.rejections)
  )
  const [windowHours, setWindowHours] = useState(
    String(props.settings.windowHours)
  )
  const [pauseHours, setPauseHours] = useState(
    String(props.settings.pauseHours)
  )
  const [similarity, setSimilarity] = useState(
    String(props.settings.similarityPercent)
  )
  const [message, setMessage] = useState(props.settings.message)
  const [tried, setTried] = useState(false)

  const ruleError =
    inRange(rejections, REJECTIONS_RANGE) &&
    inRange(windowHours, HOURS_RANGE) &&
    inRange(pauseHours, HOURS_RANGE)
      ? null
      : t(
          'Enter {{min}}–{{max}} rejections and {{minHours}}–{{maxHours}} hours',
          {
            min: REJECTIONS_RANGE.min,
            max: REJECTIONS_RANGE.max,
            minHours: HOURS_RANGE.min,
            maxHours: HOURS_RANGE.max,
          }
        )
  const similarityError = inRange(similarity, SIMILARITY_RANGE)
    ? null
    : t('Enter {{min}}–{{max}}%', SIMILARITY_RANGE)
  const messageError =
    message.trim().length > MESSAGE_MAX_LENGTH
      ? t('At most {{count}} characters', { count: MESSAGE_MAX_LENGTH })
      : null
  const dirty =
    rejections !== String(props.settings.rejections) ||
    windowHours !== String(props.settings.windowHours) ||
    pauseHours !== String(props.settings.pauseHours) ||
    similarity !== String(props.settings.similarityPercent) ||
    message.trim() !== props.settings.message
  // The built-in text the client shows when the message is left empty, with the pause as it would end now.
  const pauseExample = inRange(pauseHours, HOURS_RANGE)
    ? formatCanvasDateTimeMinutes(
        new Date(Date.now() + Number(pauseHours) * 3_600_000).toISOString()
      )
    : '—'

  const submit = () => {
    setTried(true)
    if (ruleError || similarityError || messageError) return
    props.onSave({
      enabled: props.settings.enabled,
      rejections: Number(rejections),
      similarityPercent: Number(similarity),
      windowHours: Number(windowHours),
      pauseHours: Number(pauseHours),
      message: message.trim(),
    })
  }

  return (
    <CanvasFormDialog
      title={t('Repeated rejection guard')}
      onRequestClose={() => (props.saving ? undefined : props.onClose())}
      onSubmit={submit}
      footer={
        <>
          <Button
            type='button'
            variant='outline'
            disabled={props.saving}
            onClick={props.onClose}
          >
            {t('Cancel')}
          </Button>
          <Button type='submit' disabled={props.saving}>
            {t('Save')}
          </Button>
        </>
      }
    >
      <div className='min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-4'>
        <section className='space-y-2' aria-labelledby={`${id}-rule`}>
          <h3 id={`${id}-rule`} className='text-sm font-medium'>
            {t('When to pause')}
          </h3>
          <div className='flex flex-wrap items-center gap-2 text-sm'>
            <span>{t('Within')}</span>
            <InlineNumber
              label={t('Counted hours')}
              value={windowHours}
              invalid={tried && Boolean(ruleError)}
              describedBy={`${id}-rule-error`}
              onChange={setWindowHours}
            />
            <span>{t('hours, similar content rejected')}</span>
            <InlineNumber
              label={t('Rejections in a row')}
              value={rejections}
              invalid={tried && Boolean(ruleError)}
              describedBy={`${id}-rule-error`}
              onChange={setRejections}
            />
            <span>{t('times in a row pauses submissions for')}</span>
            <InlineNumber
              label={t('Pause hours')}
              value={pauseHours}
              invalid={tried && Boolean(ruleError)}
              describedBy={`${id}-rule-error`}
              onChange={setPauseHours}
            />
            <span>{t('hours')}</span>
          </div>
          {tried && ruleError ? (
            <p
              id={`${id}-rule-error`}
              role='alert'
              className='text-destructive text-xs'
            >
              {ruleError}
            </p>
          ) : null}
          <p className='text-muted-foreground text-xs'>
            {t(
              'Counted per customer and model. A success of the same content starts the count again; different content can be submitted during a pause.'
            )}
          </p>
        </section>

        <section
          className='space-y-2 border-t pt-5'
          aria-labelledby={`${id}-similar`}
        >
          <h3 id={`${id}-similar`} className='text-sm font-medium'>
            {t('Similar content')}
          </h3>
          <div className='flex flex-wrap items-center gap-2 text-sm'>
            <span>{t('Text similarity of at least')}</span>
            <InlineNumber
              label={t('Text similarity (%)')}
              value={similarity}
              invalid={tried && Boolean(similarityError)}
              describedBy={`${id}-similar-error`}
              onChange={setSimilarity}
            />
            <span>{t('%, and the same reference media')}</span>
          </div>
          {tried && similarityError ? (
            <p
              id={`${id}-similar-error`}
              role='alert'
              className='text-destructive text-xs'
            >
              {similarityError}
            </p>
          ) : null}
          <p className='text-muted-foreground text-xs'>
            {t(
              '100 counts only the same text. Short prompts change more with each edit, so they reach a high similarity less often.'
            )}
          </p>
        </section>

        <section className='space-y-2 border-t pt-5'>
          <Label htmlFor={`${id}-message`}>{t('Customer message')}</Label>
          <Textarea
            id={`${id}-message`}
            rows={3}
            value={message}
            placeholder={t('Content guard built-in message', {
              time: pauseExample,
            })}
            aria-invalid={tried && Boolean(messageError)}
            aria-describedby={`${id}-message-help`}
            onChange={(event) => setMessage(event.target.value)}
          />
          <p
            id={`${id}-message-help`}
            className={
              tried && messageError
                ? 'text-destructive text-xs'
                : 'text-muted-foreground text-xs'
            }
            role={tried && messageError ? 'alert' : undefined}
          >
            {tried && messageError
              ? messageError
              : t(
                  'Leave empty to show the built-in text in the box, in the customer’s language. Text entered here is shown as written in every language.'
                )}
          </p>
        </section>

        <section className='border-t pt-5'>
          <NotificationSendTo
            eventId='content_guard.blocked'
            label={t('Alerts go to')}
            help={t('Once per pause, when the first submission is blocked.')}
            onBeforeLeave={() => {
              if (!dirty) return true
              toast.error(t('Save or cancel the changes before leaving.'))
              return false
            }}
          />
        </section>
      </div>
    </CanvasFormDialog>
  )
}
