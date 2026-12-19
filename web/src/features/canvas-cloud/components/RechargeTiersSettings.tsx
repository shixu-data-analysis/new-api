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
import { LayoutGrid, Plus, Trash2 } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select'

import {
  getCanvasAdminRechargeTiers,
  rechargeTiersQueryKeys,
  setCanvasAdminRechargeTiers,
} from '../api'
import type {
  CanvasRechargeTier,
  CanvasRechargeTierKind,
  CanvasRechargeTiersSettings,
  CanvasRechargeTiersSettingsInput,
} from '../types'
import { CanvasFormDialog } from './CanvasFormDialog'
import { CanvasLocalizedSelectValue } from './CanvasLocalizedSelectValue'

// The same limits and rules as Cloud's recharge-tiers schema; Cloud still decides.
const LIMITS = {
  tiers: 12,
  amountYuan: 100_000,
  purchaseUrl: 500,
  contactLabel: 20,
  contactValue: 300,
}
const KIND_LABEL_KEY: Record<CanvasRechargeTierKind, string> = {
  PURCHASE: 'Buy online',
  CONTACT: 'Contact support',
}

interface TierRow {
  key: number
  amount: string
  kind: CanvasRechargeTierKind
  purchaseUrl: string
}

/** A tier as it is saved: only 在线购买 keeps its link. */
const savedTier = (
  amountYuan: number,
  kind: CanvasRechargeTierKind,
  purchaseUrl: string
): CanvasRechargeTier =>
  kind === 'PURCHASE'
    ? { amountYuan, kind, purchaseUrl }
    : { amountYuan, kind, purchaseUrl: null }

const httpsLink = (value: string) => {
  if (!URL.canParse(value)) return false
  const url = new URL(value)
  return url.protocol === 'https:' && !url.username && !url.password
}

const validPercent = (value: string) => {
  const match = /^(\d{1,3})(?:\.\d{1,2})?$/.exec(value)
  return match !== null && Number(value) <= 100
}

/** 充值码 › 充值档位: opens the settings once they are read, so the form never starts from a stale or empty copy. */
export function RechargeTiersSettingsButton() {
  const { t } = useTranslation()
  const [settings, setSettings] = useState<CanvasRechargeTiersSettings | null>(
    null
  )
  const [loading, setLoading] = useState(false)

  const open = async () => {
    setLoading(true)
    try {
      setSettings(await getCanvasAdminRechargeTiers())
    } catch {
      toast.error(t('Unable to load the recharge tiers. Please try again.'))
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
        <LayoutGrid aria-hidden='true' />
        {t('Recharge tiers')}
      </Button>
      {settings ? (
        <RechargeTiersDialog
          settings={settings}
          onClose={() => setSettings(null)}
        />
      ) : null}
    </>
  )
}

function RechargeTiersDialog(props: {
  settings: CanvasRechargeTiersSettings
  onClose: () => void
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const id = useId()
  const nextKey = useRef(props.settings.tiers.length)
  const [rows, setRows] = useState<TierRow[]>(() =>
    props.settings.tiers.map((tier, index) => ({
      key: index,
      amount: String(tier.amountYuan),
      kind: tier.kind,
      purchaseUrl: tier.purchaseUrl ?? '',
    }))
  )
  const [fee, setFee] = useState(props.settings.serviceFeePercent)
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
  const input: CanvasRechargeTiersSettingsInput = {
    tiers: rows.map((row) =>
      savedTier(Number(row.amount.trim()), row.kind, row.purchaseUrl.trim())
    ),
    serviceFeePercent: fee.trim(),
    contact: label || value ? { label, value } : null,
  }

  // Keys: tier-<key>-amount, tier-<key>-url, fee and contact.
  const errors: Record<string, string> = {}
  const seen = new Set<number>()
  rows.forEach((row, index) => {
    const tier = input.tiers[index]
    if (
      !/^\d+$/.test(row.amount.trim()) ||
      tier.amountYuan < 1 ||
      tier.amountYuan > LIMITS.amountYuan
    ) {
      errors[`tier-${row.key}-amount`] = t(
        'Enter a whole amount from 1 to {{max}}.',
        { max: LIMITS.amountYuan }
      )
    } else if (seen.has(tier.amountYuan)) {
      errors[`tier-${row.key}-amount`] = t('Each amount can be offered once.')
    }
    seen.add(tier.amountYuan)
    if (tier.kind === 'PURCHASE' && !httpsLink(tier.purchaseUrl)) {
      errors[`tier-${row.key}-url`] = t(
        'A link must be a full https:// address.'
      )
    }
  })
  if (!validPercent(input.serviceFeePercent)) {
    errors.fee = t('Enter a percent from 0 to 100 with up to two decimals.')
  }
  if (Boolean(label) !== Boolean(value)) {
    errors.contact = t(
      'Fill in both the contact name and the contact, or neither.'
    )
  } else if (/^https?:/i.test(value) && !httpsLink(value)) {
    errors.contact = t('A link must be a full https:// address.')
  } else if (!value && rows.some((row) => row.kind === 'CONTACT')) {
    errors.contact = t('Contact support tiers need the contact.')
  }

  // Compared as they would be saved, so spaces alone are not a change worth asking about. The saved copy is rebuilt
  // field by field, so the key order Cloud stores does not count as a change.
  const saved = props.settings
  const isDirty =
    JSON.stringify(input) !==
    JSON.stringify({
      tiers: saved.tiers.map((tier) =>
        savedTier(tier.amountYuan, tier.kind, tier.purchaseUrl ?? '')
      ),
      serviceFeePercent: saved.serviceFeePercent,
      contact: saved.contact
        ? { label: saved.contact.label, value: saved.contact.value }
        : null,
    } satisfies CanvasRechargeTiersSettingsInput)
  const errorOf = (field: string) => (tried ? errors[field] : undefined)

  const save = useMutation({
    mutationFn: () => setCanvasAdminRechargeTiers(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: rechargeTiersQueryKeys.customer,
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

  const updateRow = (key: number, change: Partial<TierRow>) =>
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...change } : row))
    )
  const addRow = () => {
    const key = nextKey.current++
    setRows((current) => [
      ...current,
      { key, amount: '', kind: 'PURCHASE', purchaseUrl: '' },
    ])
  }

  const errorText = (field: string) => {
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
  const describedBy = (field: string, help?: string) =>
    [help, errorOf(field) ? `${id}-${field}-error` : undefined]
      .filter(Boolean)
      .join(' ') || undefined

  return (
    <CanvasFormDialog
      title={t('Recharge tiers')}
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
      <div className='min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-4'>
        <fieldset className='space-y-2'>
          <legend className='mb-2 text-sm font-medium'>
            {t('Recharge tiers')}
          </legend>
          {rows.length ? (
            <div
              aria-hidden='true'
              className='text-muted-foreground hidden gap-2 text-xs sm:grid sm:grid-cols-[6.5rem_8.5rem_minmax(0,1fr)_2rem]'
            >
              <span>{t('Amount (CNY)')}</span>
              <span>{t('How to get it')}</span>
              <span>{t('Purchase link')}</span>
            </div>
          ) : (
            <p className='text-muted-foreground text-sm'>
              {t(
                'No tiers. Customers see the single purchase link until you add one.'
              )}
            </p>
          )}
          {rows.map((row) => {
            const amountField = `tier-${row.key}-amount`
            const urlField = `tier-${row.key}-url`
            return (
              <div key={row.key} className='space-y-1'>
                <div className='grid grid-cols-[6.5rem_minmax(0,1fr)_2rem] gap-2 sm:grid-cols-[6.5rem_8.5rem_minmax(0,1fr)_2rem]'>
                  <Input
                    value={row.amount}
                    inputMode='numeric'
                    aria-label={t('Amount (CNY)')}
                    aria-invalid={Boolean(errorOf(amountField))}
                    aria-describedby={describedBy(amountField)}
                    onChange={(event) =>
                      updateRow(row.key, { amount: event.target.value })
                    }
                  />
                  <Select
                    value={row.kind}
                    onValueChange={(kind) =>
                      updateRow(row.key, {
                        kind: kind as CanvasRechargeTierKind,
                      })
                    }
                  >
                    <SelectTrigger
                      className='w-full min-w-0'
                      aria-label={t('How to get it')}
                    >
                      <CanvasLocalizedSelectValue
                        value={row.kind}
                        valueLabelKey={KIND_LABEL_KEY[row.kind]}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value='PURCHASE'>
                        {t('Buy online')}
                      </SelectItem>
                      <SelectItem value='CONTACT'>
                        {t('Contact support')}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <div className='col-span-2 col-start-1 row-start-2 sm:col-span-1 sm:col-start-auto sm:row-start-auto'>
                    {row.kind === 'PURCHASE' ? (
                      <Input
                        value={row.purchaseUrl}
                        maxLength={LIMITS.purchaseUrl}
                        placeholder='https://'
                        aria-label={t('Purchase link')}
                        aria-invalid={Boolean(errorOf(urlField))}
                        aria-describedby={describedBy(urlField)}
                        onChange={(event) =>
                          updateRow(row.key, {
                            purchaseUrl: event.target.value,
                          })
                        }
                      />
                    ) : (
                      <p className='text-muted-foreground flex h-8 items-center text-sm'>
                        {t('Uses the contact below')}
                      </p>
                    )}
                  </div>
                  <Button
                    type='button'
                    variant='ghost'
                    size='icon'
                    className='col-start-3 row-start-1 sm:col-start-auto sm:row-start-auto'
                    aria-label={t('Remove ¥{{amount}} tier', {
                      amount: row.amount.trim(),
                      interpolation: { escapeValue: false },
                    })}
                    onClick={() =>
                      setRows((current) =>
                        current.filter((item) => item.key !== row.key)
                      )
                    }
                  >
                    <Trash2 aria-hidden='true' />
                  </Button>
                </div>
                {errorText(amountField)}
                {row.kind === 'PURCHASE' ? errorText(urlField) : null}
              </div>
            )
          })}
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <Button
              type='button'
              variant='outline'
              size='sm'
              disabled={rows.length >= LIMITS.tiers}
              onClick={addRow}
            >
              <Plus aria-hidden='true' />
              {t('Add tier')}
            </Button>
            <p className='text-muted-foreground text-xs'>
              {t(
                'Up to {{count}} tiers. Points follow the current issuance rate.',
                { count: LIMITS.tiers }
              )}
            </p>
          </div>
        </fieldset>

        <div className='space-y-1.5'>
          <Label htmlFor={`${id}-fee`}>
            {t('Online purchase service fee')}
          </Label>
          <div className='flex w-32 items-center gap-2'>
            <Input
              id={`${id}-fee`}
              value={fee}
              inputMode='decimal'
              aria-invalid={Boolean(errorOf('fee'))}
              aria-describedby={describedBy('fee', `${id}-fee-help`)}
              onChange={(event) => setFee(event.target.value)}
            />
            <span className='text-muted-foreground text-sm'>%</span>
          </div>
          <p id={`${id}-fee-help`} className='text-muted-foreground text-xs'>
            {t('Shown on the tier cards. Enter 0 to show no service fee.')}
          </p>
          {errorText('fee')}
        </div>

        <div className='space-y-1.5'>
          <div className='grid gap-3 sm:grid-cols-[8rem_1fr]'>
            <div className='space-y-1.5'>
              <Label htmlFor={`${id}-contact-label`}>{t('Contact name')}</Label>
              <Input
                id={`${id}-contact-label`}
                value={contactLabel}
                maxLength={LIMITS.contactLabel}
                placeholder='QQ'
                aria-invalid={Boolean(errorOf('contact'))}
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
                aria-invalid={Boolean(errorOf('contact'))}
                aria-describedby={describedBy('contact', `${id}-contact-help`)}
                onChange={(event) => setContactValue(event.target.value)}
              />
            </div>
          </div>
          <p
            id={`${id}-contact-help`}
            className='text-muted-foreground text-xs'
          >
            {t(
              'A number or text gets a Copy button; an https:// link gets an Open button. Contact support tiers use it.'
            )}
          </p>
          {errorText('contact')}
        </div>
      </div>
    </CanvasFormDialog>
  )
}
