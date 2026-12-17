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
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Megaphone } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'

import {
  getCanvasAdminRechargePurchaseNotice,
  rechargePurchaseNoticeQueryKeys,
  setCanvasAdminRechargePurchaseNotice,
} from '../api'
import type { CanvasRechargePurchaseNoticeSettings } from '../types'
import { CanvasFormDialog } from './CanvasFormDialog'

// The same limits and rules as Cloud's recharge-purchase-notice schema; Cloud still decides.
const LIMITS = { title: 40, body: 300, contactLabel: 20, contactValue: 300 }
type Field = 'title' | 'body' | 'contact'

const validLinkOrText = (value: string) => {
  if (!/^https?:/i.test(value)) return true
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return false
  }
  return url.protocol === 'https:' && !url.username && !url.password
}

/** 充值码 › 购买提示: opens the settings once they are read, so the form never starts from a stale or empty copy. */
export function RechargePurchaseNoticeSettingsButton() {
  const { t } = useTranslation()
  const [settings, setSettings] =
    useState<CanvasRechargePurchaseNoticeSettings | null>(null)
  const [loading, setLoading] = useState(false)

  const open = async () => {
    setLoading(true)
    try {
      setSettings(await getCanvasAdminRechargePurchaseNotice())
    } catch {
      toast.error(t('Unable to load the purchase notice. Please try again.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <Button
        type='button'
        variant='outline'
        size='sm'
        disabled={loading}
        onClick={() => void open()}
      >
        <Megaphone aria-hidden='true' />
        {t('Purchase notice')}
      </Button>
      {settings ? (
        <RechargePurchaseNoticeDialog
          settings={settings}
          onClose={() => setSettings(null)}
        />
      ) : null}
    </>
  )
}

function RechargePurchaseNoticeDialog(props: {
  settings: CanvasRechargePurchaseNoticeSettings
  onClose: () => void
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const id = useId()
  const [enabled, setEnabled] = useState(props.settings.enabled)
  const [title, setTitle] = useState(props.settings.title)
  const [body, setBody] = useState(props.settings.body)
  const [contactLabel, setContactLabel] = useState(
    props.settings.contact?.label ?? ''
  )
  const [contactValue, setContactValue] = useState(
    props.settings.contact?.value ?? ''
  )
  const [tried, setTried] = useState(false)
  const [confirmDiscard, setConfirmDiscard] = useState(false)

  const label = contactLabel.trim()
  const value = contactValue.trim()
  const errors: Partial<Record<Field, string>> = {}
  if (enabled && !title.trim()) errors.title = t('Enter a title to show it.')
  if (enabled && !body.trim()) errors.body = t('Enter the text to show it.')
  if (Boolean(label) !== Boolean(value)) {
    errors.contact = t(
      'Fill in both the contact name and the contact, or neither.'
    )
  } else if (value && !validLinkOrText(value)) {
    errors.contact = t('A link must be a full https:// address.')
  }
  // Compared as they would be saved, so spaces alone are not a change worth asking about.
  const saved = props.settings
  const isDirty =
    enabled !== saved.enabled ||
    title.trim() !== saved.title ||
    body.trim() !== saved.body ||
    label !== (saved.contact?.label ?? '') ||
    value !== (saved.contact?.value ?? '')
  const errorOf = (field: Field) => (tried ? errors[field] : undefined)
  const invalid = (field: Field) => Boolean(errorOf(field))

  const save = useMutation({
    mutationFn: () =>
      setCanvasAdminRechargePurchaseNotice({
        enabled,
        title: title.trim(),
        body: body.trim(),
        contact: label ? { label, value } : null,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: rechargePurchaseNoticeQueryKeys.customer,
      })
      toast.success(t('Settings saved'))
      props.onClose()
    },
    onError: () => {
      toast.error(t('Unable to save the settings. Please try again.'))
    },
  })
  const busy = save.isPending
  const close = () => {
    if (busy) return
    if (isDirty && !confirmDiscard) {
      setConfirmDiscard(true)
      return
    }
    props.onClose()
  }

  const submit = () => {
    setTried(true)
    if (Object.keys(errors).length) return
    save.mutate()
  }

  const errorText = (field: Field) => {
    const message = errorOf(field)
    if (!message) return null
    return (
      <p
        id={`${id}-${field}-error`}
        role='alert'
        className='text-destructive text-xs'
      >
        {message}
      </p>
    )
  }
  const describedBy = (field: Field, help: string) =>
    errorOf(field) ? `${help} ${id}-${field}-error` : help

  return (
    <CanvasFormDialog
      title={t('Purchase notice')}
      onRequestClose={close}
      onSubmit={submit}
      footer={
        confirmDiscard ? (
          <>
            <span className='text-muted-foreground me-auto text-sm'>
              {t('Discard the unsaved changes?')}
            </span>
            <Button
              type='button'
              variant='outline'
              onClick={() => setConfirmDiscard(false)}
            >
              {t('Keep editing')}
            </Button>
            <Button type='button' variant='destructive' onClick={props.onClose}>
              {t('Discard changes')}
            </Button>
          </>
        ) : (
          <>
            <Button
              type='button'
              variant='outline'
              disabled={busy}
              onClick={close}
            >
              {t('Cancel')}
            </Button>
            <Button type='submit' disabled={busy}>
              {t('Save')}
            </Button>
          </>
        )
      }
    >
      <div className='min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4'>
        <div className='flex items-start justify-between gap-3 rounded-lg border p-3'>
          <div className='space-y-0.5'>
            <Label htmlFor={`${id}-enabled`}>
              {t('Show before the shop opens')}
            </Label>
            <p
              id={`${id}-enabled-help`}
              className='text-muted-foreground text-xs'
            >
              {t(
                'Customers see it each time they choose to buy recharge codes, before the shop opens. It shows as written in every language.'
              )}
            </p>
          </div>
          <Switch
            id={`${id}-enabled`}
            checked={enabled}
            aria-describedby={`${id}-enabled-help`}
            onCheckedChange={setEnabled}
          />
        </div>

        <div className='space-y-1.5'>
          <Label htmlFor={`${id}-title`}>{t('Title')}</Label>
          <Input
            id={`${id}-title`}
            value={title}
            maxLength={LIMITS.title}
            aria-invalid={invalid('title')}
            aria-describedby={describedBy('title', `${id}-title-help`)}
            onChange={(event) => setTitle(event.target.value)}
          />
          <p id={`${id}-title-help`} className='text-muted-foreground text-xs'>
            {t('Up to {{count}} characters.', { count: LIMITS.title })}
          </p>
          {errorText('title')}
        </div>

        <div className='space-y-1.5'>
          <Label htmlFor={`${id}-body`}>{t('Body')}</Label>
          <Textarea
            id={`${id}-body`}
            value={body}
            rows={5}
            maxLength={LIMITS.body}
            aria-invalid={invalid('body')}
            aria-describedby={describedBy('body', `${id}-body-help`)}
            onChange={(event) => setBody(event.target.value)}
          />
          <p id={`${id}-body-help`} className='text-muted-foreground text-xs'>
            {t(
              'Up to {{count}} characters. Line breaks are kept. Write the amounts and fees here.',
              { count: LIMITS.body }
            )}
          </p>
          {errorText('body')}
        </div>

        <div className='grid gap-3 sm:grid-cols-[8rem_1fr]'>
          <div className='space-y-1.5'>
            <Label htmlFor={`${id}-contact-label`}>{t('Contact name')}</Label>
            <Input
              id={`${id}-contact-label`}
              value={contactLabel}
              maxLength={LIMITS.contactLabel}
              placeholder='QQ'
              aria-invalid={invalid('contact')}
              aria-describedby={describedBy('contact', `${id}-contact-help`)}
              onChange={(event) => setContactLabel(event.target.value)}
            />
          </div>
          <div className='space-y-1.5'>
            <Label htmlFor={`${id}-contact-value`}>{t('Contact')}</Label>
            <Input
              id={`${id}-contact-value`}
              value={contactValue}
              maxLength={LIMITS.contactValue}
              aria-invalid={invalid('contact')}
              aria-describedby={describedBy('contact', `${id}-contact-help`)}
              onChange={(event) => setContactValue(event.target.value)}
            />
          </div>
        </div>
        <p id={`${id}-contact-help`} className='text-muted-foreground text-xs'>
          {t(
            'Optional. A number or text gets a Copy button; an https:// link gets an Open button. Leave both empty to show only Buy directly.'
          )}
        </p>
        {errorText('contact')}
      </div>
    </CanvasFormDialog>
  )
}
