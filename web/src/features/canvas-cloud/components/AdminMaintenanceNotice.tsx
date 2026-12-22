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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { DateTimePicker } from '@/components/datetime-picker'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { FormNavigationGuard } from '@/features/system-settings/components/form-navigation-guard'
import { toIntlLocale } from '@/i18n/languages'
import {
  getServerErrorCode,
  getServerErrorField,
} from '@/lib/server-error-message'

import {
  announcementQueryKeys,
  getCanvasAdminMaintenanceNotice,
  maintenanceNoticeQueryKeys,
  setCanvasAdminMaintenanceNotice,
} from '../api'
import { formatCanvasDateTimeMinutes } from '../formatters'
import { maintenanceNoticePhase } from '../lib/maintenance-notice-phase'
import { utcOffsetLabel } from '../lib/time-of-day'
import {
  maintenanceAnnouncement,
  shiftedPublication,
} from '../maintenance-announcement'
import type {
  CanvasMaintenanceNoticeSettings,
  CanvasAnnouncementInput,
} from '../types'
import { AnnouncementEditorDialog } from './AnnouncementEditorDialog'

// The same values and limits as Cloud's maintenance-notice schema; Cloud still decides.
const LEAD_HOURS = [0, 1, 6, 12, 24, 48, 72]
const NOTE_MAX = 60
// The fields Cloud may refuse that the form cannot check first: the times, against Cloud's clock and the saved window.
type Field = 'startsAt' | 'endsAt'

/** 运营 › 系统公告 › 维护预告 (MAINTENANCE-NOTICE-001): one planned window the Desktop counts down to. */
export function AdminMaintenanceNotice() {
  const { t } = useTranslation()
  const query = useQuery({
    queryKey: maintenanceNoticeQueryKeys.admin,
    queryFn: ({ signal }) => getCanvasAdminMaintenanceNotice(signal),
    // A read that finds a newer version starts the form again, so only the page's 刷新 or a save reads it again.
    refetchOnReconnect: false,
  })

  let content = <Skeleton className='h-96 max-w-xl' />
  if (query.data) {
    // A newer version starts the form again from what Cloud holds: after the administrator's own save, the reload after
    // a conflict, or the page's 刷新.
    content = (
      <MaintenanceNoticeForm
        key={query.data.version ?? 'none'}
        settings={query.data}
      />
    )
  } else if (query.isError) {
    content = (
      <div className='flex max-w-xl items-center justify-between gap-3 rounded-lg border p-4'>
        <span className='text-sm'>
          {t('Unable to load the maintenance notice. Please try again.')}
        </span>
        <Button
          type='button'
          variant='outline'
          size='sm'
          onClick={() => void query.refetch()}
        >
          {t('Retry')}
        </Button>
      </div>
    )
  }

  return (
    <div className='space-y-3'>
      <p className='text-muted-foreground text-sm'>
        {t(
          'Desktop shows the maintenance time and a countdown in its tab bar; once maintenance starts it shows the expected recovery time.'
        )}
      </p>
      {content}
    </div>
  )
}

function MaintenanceNoticeForm(props: {
  settings: CanvasMaintenanceNoticeSettings
}) {
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const id = useId()
  const saved = props.settings
  const toDate = (value: string | null) => (value ? new Date(value) : undefined)
  const [draftOpen, setDraftOpen] = useState(false)
  const [publish, setPublish] = useState(false)
  const [pending, setPending] = useState<CanvasAnnouncementInput>()
  const [enabled, setEnabled] = useState(saved.enabled)
  const [startsAt, setStartsAt] = useState(toDate(saved.startsAt))
  const [endsAt, setEndsAt] = useState(toDate(saved.endsAt))
  const [leadHours, setLeadHours] = useState(saved.leadHours)
  const [note, setNote] = useState(saved.note)
  const [tried, setTried] = useState(false)
  const [serverError, setServerError] = useState<Field | null>(null)
  const [now, setNow] = useState(() => Date.now())

  // The status counts down while the page is open.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const phase = maintenanceNoticePhase(saved, now)
  // A running maintenance keeps its start (Cloud refuses a move); only its end, the note or switching it off can change.
  // When it begins with the page open, a draft of the start is dropped for good, so it cannot return once it ends.
  const running = phase.phase === 'running'
  const [runningSeen, setRunningSeen] = useState(running)
  if (running && !runningSeen) {
    setRunningSeen(true)
    setStartsAt(toDate(saved.startsAt))
    if (serverError === 'startsAt') setServerError(null)
  }
  const durationBase = running ? endsAt : startsAt
  const startIso = startsAt?.toISOString() ?? null
  const endIso = endsAt?.toISOString() ?? null
  const startChanged =
    phase.phase === 'ended' || !saved.enabled || startIso !== saved.startsAt
  const localErrors: Partial<Record<Field, string>> = {}
  if (enabled && !startsAt) localErrors.startsAt = t('Choose the start time.')
  else if (enabled && startChanged && startsAt && startsAt.getTime() <= now) {
    localErrors.startsAt = t('The start must be in the future.')
  }
  if (enabled && !endsAt) localErrors.endsAt = t('Choose the end time.')
  else if (startsAt && endsAt && endsAt <= startsAt) {
    localErrors.endsAt = t('The end must be after the start.')
  } else if (enabled && endsAt && endsAt.getTime() <= now) {
    localErrors.endsAt = t('The end must be in the future.')
  }
  // Cloud's refusal shows until the field changes; a local error on the same field says more.
  const errors =
    serverError && !localErrors[serverError]
      ? {
          ...localErrors,
          [serverError]: t(
            'Cloud did not accept this value. Check it and save again.'
          ),
        }
      : localErrors
  const linked = phase.phase === 'ended' ? undefined : saved.linkedAnnouncement
  const template =
    !linked &&
    !running &&
    enabled &&
    startsAt &&
    endsAt &&
    startsAt.getTime() > now &&
    endsAt > startsAt
      ? maintenanceAnnouncement(startsAt, endsAt)
      : undefined
  const publishing = publish && !!template
  const invalidTime =
    publishing &&
    pending?.publishAt &&
    startsAt &&
    (Date.parse(pending.publishAt) <= now ||
      Date.parse(pending.publishAt) >= startsAt.getTime())
  const isDirty =
    publishing ||
    enabled !== saved.enabled ||
    startIso !== saved.startsAt ||
    endIso !== saved.endsAt ||
    leadHours !== saved.leadHours ||
    note.trim() !== saved.note
  const errorOf = (field: Field) =>
    tried || field === serverError ? errors[field] : undefined

  const scheduled = linked?.status === 'SCHEDULED'
  const stopHint = scheduled
    ? t('Scheduled publication will be canceled and kept on record.')
    : t('The announcement will be taken offline and kept on record.')
  const stopAction = running
    ? t('End maintenance now')
    : t('Cancel maintenance')
  let saveLabel = t('Save')
  if (publishing) {
    saveLabel = pending?.publishAt
      ? t('Save and schedule')
      : t('Save and publish now')
  } else if (linked && isDirty) saveLabel = t('Save and sync announcement')
  const shifted =
    scheduled && saved.startsAt && startIso
      ? shiftedPublication(linked.publishedAt, saved.startsAt, startIso)
      : null
  function refresh(result: CanvasMaintenanceNoticeSettings) {
    queryClient.setQueryData(maintenanceNoticeQueryKeys.admin, result)
    void queryClient.invalidateQueries({ queryKey: announcementQueryKeys.all })
  }
  const save = useMutation({
    mutationFn: (stop: boolean) => {
      if (stop) {
        return setCanvasAdminMaintenanceNotice({
          enabled: false,
          startsAt: saved.startsAt,
          endsAt: saved.endsAt,
          leadHours: saved.leadHours,
          note: saved.note,
          expectedVersion: saved.version,
        })
      }
      return setCanvasAdminMaintenanceNotice({
        expectedVersion: saved.version,
        enabled,
        startsAt: startIso,
        endsAt: endIso,
        leadHours,
        note: note.trim(),
        ...(publishing && template
          ? {
              announcement: {
                tagId: null,
                autoPopup: false,
                publishAt: null,
                ...pending,
                title: pending?.title || template.title,
                body: pending?.body ?? template.body,
              },
            }
          : {}),
      })
    },
    onSuccess: (result, stop) => {
      refresh(result)
      let message = t('Settings saved')
      if (!stop && publishing) {
        message = pending?.publishAt
          ? t('Announcement scheduled')
          : t('Announcement published')
      }
      toast.success(message)
    },
    onError: (error) => {
      if (getServerErrorCode(error) === 'MAINTENANCE_NOTICE_CONFLICT') {
        void queryClient.invalidateQueries({
          queryKey: maintenanceNoticeQueryKeys.admin,
        })
        toast.error(
          t(
            'The maintenance notice changed meanwhile. It was reloaded; make your change again.'
          )
        )
        return
      }
      const field = getServerErrorField(error)
      if (field === 'announcement') {
        toast.error(t('Check the announcement and its publication time.'))
        return
      }
      if (field === 'startsAt' || field === 'endsAt') {
        setServerError(field)
        return
      }
      toast.error(t('Unable to save the settings. Please try again.'))
    },
  })
  const [ending, setEnding] = useState(false)
  const busy = save.isPending

  const submit = () => {
    setTried(true)
    setServerError(null)
    if (Object.keys(localErrors).length || invalidTime) return
    if (
      publishing &&
      pending?.publishAt &&
      Date.parse(pending.publishAt) <= Date.now()
    ) {
      setNow(Date.now())
      return
    }
    save.mutate(false)
  }
  const revert = () => {
    setPublish(false)
    setPending(undefined)
    setEnabled(saved.enabled)
    setStartsAt(toDate(saved.startsAt))
    setEndsAt(toDate(saved.endsAt))
    setLeadHours(saved.leadHours)
    setNote(saved.note)
    setTried(false)
    setServerError(null)
  }

  const locale = toIntlLocale(i18n.resolvedLanguage ?? i18n.language)
  const hours = new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: 'hour',
    unitDisplay: 'long',
  })
  const until = (value: string) => {
    const minutes = Math.max(1, Math.ceil((Date.parse(value) - now) / 60_000))
    return minutes < 60
      ? t('{{count}} minutes', { count: minutes })
      : t('{{hours}} hr {{minutes}} min', {
          hours: Math.floor(minutes / 60),
          minutes: minutes % 60,
        })
  }
  const status = (() => {
    switch (phase.phase) {
      case 'scheduled':
        return {
          label: t('Maintenance scheduled'),
          variant: 'secondary' as const,
          detail: t('Shows in Desktop from {{time}}.', {
            time: formatCanvasDateTimeMinutes(phase.showsFrom),
          }),
        }
      case 'showing':
        return {
          label: t('Notice showing'),
          variant: 'warning' as const,
          detail: t('Shown in Desktop · starts in {{duration}}', {
            duration: until(phase.startsAt),
          }),
        }
      case 'running':
        return {
          label: t('Under maintenance'),
          variant: 'warning' as const,
          detail: t('Expected to end at {{time}}', {
            time: formatCanvasDateTimeMinutes(phase.endsAt),
          }),
        }
      case 'ended':
        return {
          label: t('Ended'),
          variant: 'outline' as const,
          detail: t('Ended; Desktop no longer shows it.'),
        }
      default:
        return {
          label: t('Not shown'),
          variant: 'outline' as const,
          detail: t('Desktop shows no maintenance notice.'),
        }
    }
  })()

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

  return (
    <>
      <form
        noValidate
        className='max-w-xl space-y-5 rounded-lg border p-5'
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <FormNavigationGuard when={isDirty} />
        <div className='flex flex-wrap items-center justify-between gap-3'>
          <div className='flex min-w-0 items-center gap-2'>
            <Badge variant={status.variant}>{status.label}</Badge>
            <span className='text-muted-foreground text-sm tabular-nums'>
              {status.detail}
            </span>
          </div>
          {saved.enabled && phase.phase !== 'ended' ? (
            <>
              <Button
                type='button'
                size='sm'
                variant={running ? 'destructive' : 'outline'}
                disabled={busy}
                onClick={() => setEnding(true)}
              >
                {stopAction}
              </Button>
              <AlertDialog open={ending} onOpenChange={setEnding}>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>{stopAction}</AlertDialogTitle>
                    <AlertDialogDescription>
                      {t(
                        'The notice will disappear. Service operation is unaffected. Unsaved changes will be discarded.'
                      )}{' '}
                      {linked && stopHint}
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>{t('Back')}</AlertDialogCancel>
                    <AlertDialogAction
                      variant='destructive'
                      disabled={busy}
                      onClick={() => save.mutate(true)}
                    >
                      {t('Confirm')}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </>
          ) : (
            <div className='flex items-center gap-2'>
              <Label htmlFor={`${id}-enabled`}>{t('Show notice')}</Label>
              <Switch
                id={`${id}-enabled`}
                checked={enabled}
                disabled={busy}
                onCheckedChange={setEnabled}
              />
            </div>
          )}
        </div>

        <div className='space-y-1.5'>
          {/* One picker per row: a date, a time and a clear button do not fit half of this card. */}
          <div className='space-y-3'>
            <div className='space-y-1.5'>
              <Label>{t('Start time')}</Label>
              {running && startsAt ? (
                // A fixed fact, so text; the reason shows beside it.
                <p className='text-sm tabular-nums'>
                  {formatCanvasDateTimeMinutes(startsAt.toISOString())}
                </p>
              ) : (
                <DateTimePicker
                  className='w-full sm:w-80'
                  futureOnly
                  placeholder={t('Start time')}
                  value={startsAt}
                  onChange={(value) => {
                    setStartsAt(value)
                    if (serverError === 'startsAt') setServerError(null)
                  }}
                />
              )}
              {running ? (
                <p className='text-muted-foreground text-xs'>
                  {t('Maintenance is under way, so the start cannot change.')}
                </p>
              ) : null}
              {!running && (
                <div className='flex flex-wrap gap-2'>
                  {[5, 10, 30].map((n) => (
                    <Button
                      key={n}
                      size='sm'
                      type='button'
                      variant='outline'
                      onClick={() => {
                        const start =
                          Math.floor(Date.now() / 60000) * 60000 + n * 60000
                        const duration =
                          enabled && startsAt && endsAt && endsAt > startsAt
                            ? endsAt.getTime() - startsAt.getTime()
                            : 1800000
                        setStartsAt(new Date(start))
                        setEndsAt(new Date(start + duration))
                        setEnabled(true)
                      }}
                    >
                      {t('In {{minutes}} minutes', { minutes: n })}
                    </Button>
                  ))}
                </div>
              )}
              {errorText('startsAt')}
            </div>
            <div className='space-y-1.5'>
              <Label>{t('End time')}</Label>
              <DateTimePicker
                className='w-full sm:w-80'
                futureOnly
                placeholder={t('End time')}
                value={endsAt}
                onChange={(value) => {
                  setEndsAt(value)
                  if (serverError === 'endsAt') setServerError(null)
                }}
              />
              <div className='flex flex-wrap gap-2'>
                {[15, 30, 60].map((n) => (
                  <Button
                    key={n}
                    size='sm'
                    type='button'
                    variant='outline'
                    disabled={!durationBase || busy}
                    onClick={() => {
                      if (durationBase) {
                        setEndsAt(new Date(durationBase.getTime() + n * 60000))
                      }
                    }}
                  >
                    {running ? t('Extend') : t('Maintenance')}{' '}
                    {n === 60
                      ? t('1 hour')
                      : t('{{count}} minutes', { count: n })}
                  </Button>
                ))}
              </div>
              {errorText('endsAt')}
            </div>
          </div>
          <p className='text-muted-foreground text-xs'>
            {t(
              'Enter in this computer’s time ({{offset}}); each customer sees it in their own time.',
              {
                offset: utcOffsetLabel(
                  Intl.DateTimeFormat().resolvedOptions().timeZone
                ),
              }
            )}
          </p>
        </div>

        <div className='space-y-1.5'>
          <Label htmlFor={`${id}-lead`}>{t('Show ahead')}</Label>
          <NativeSelect
            id={`${id}-lead`}
            className='w-full sm:w-48'
            value={String(leadHours)}
            aria-describedby={`${id}-lead-help`}
            onChange={(event) => setLeadHours(Number(event.target.value))}
          >
            {LEAD_HOURS.map((value) => (
              <NativeSelectOption key={value} value={String(value)}>
                {value === 0 ? t('Show immediately') : hours.format(value)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <p id={`${id}-lead-help`} className='text-muted-foreground text-xs'>
            {t('How long before the start it appears in the Desktop tab bar.')}
          </p>
        </div>

        <div className='space-y-1.5'>
          <div className='flex items-center justify-between gap-2'>
            <Label htmlFor={`${id}-note`}>{t('Note (optional)')}</Label>
            <span className='text-muted-foreground text-xs tabular-nums'>
              {note.length} / {NOTE_MAX}
            </span>
          </div>
          <Input
            id={`${id}-note`}
            value={note}
            maxLength={NOTE_MAX}
            aria-describedby={`${id}-note-help`}
            onChange={(event) => setNote(event.target.value)}
          />
          <p id={`${id}-note-help`} className='text-muted-foreground text-xs'>
            {t('Shown in the maintenance notice customers open.')}
          </p>
        </div>

        {!running && enabled && startsAt && endsAt && endsAt > startsAt && (
          <p className='text-muted-foreground text-sm'>
            {t('Estimated maintenance: {{duration}}', {
              duration: t('{{count}} minutes', {
                count: Math.round(
                  (endsAt.getTime() - startsAt.getTime()) / 60000
                ),
              }),
            })}{' '}
            ·{' '}
            {!leadHours || startsAt.getTime() - leadHours * 3600000 <= now
              ? t('Show immediately')
              : t('Shows in Desktop from {{time}}.', {
                  time: formatCanvasDateTimeMinutes(
                    new Date(
                      startsAt.getTime() - leadHours * 3600000
                    ).toISOString()
                  ),
                })}
          </p>
        )}
        {(linked || template) && (
          <div className='flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-sm'>
            {linked ? (
              <span>
                {t('Maintenance announcement')} ·{' '}
                {scheduled
                  ? formatCanvasDateTimeMinutes(linked.publishedAt)
                  : t('Published')}
              </span>
            ) : (
              <Label className='flex items-center gap-2'>
                <Checkbox
                  checked={publish}
                  disabled={busy}
                  onCheckedChange={(value) => setPublish(value === true)}
                />
                {t('Also publish a maintenance announcement')}
              </Label>
            )}
            {publishing && pending?.publishAt && (
              <span className='text-muted-foreground'>
                {t('Publish time')} ·{' '}
                {formatCanvasDateTimeMinutes(pending.publishAt)}
              </span>
            )}
            {(linked || publishing) && (
              <Button
                type='button'
                variant='link'
                size='sm'
                className='h-auto p-0'
                disabled={busy || (!!linked && isDirty)}
                onClick={() => setDraftOpen(true)}
              >
                {linked ? t('Edit announcement') : t('Preview and edit')}
              </Button>
            )}
            {invalidTime && (
              <p role='alert' className='text-destructive w-full'>
                {t(
                  'Choose a future publication time before maintenance starts.'
                )}
              </p>
            )}
            {linked && shifted !== null && startChanged && (
              <p className='text-muted-foreground w-full'>
                {shifted <= now ? (
                  t(
                    'The new publication time has passed. Saving will publish immediately.'
                  )
                ) : (
                  <>
                    {t('Publish time')} ·{' '}
                    {formatCanvasDateTimeMinutes(
                      new Date(shifted).toISOString()
                    )}
                  </>
                )}
              </p>
            )}
          </div>
        )}
        <div className='flex justify-end gap-2'>
          <Button
            type='button'
            variant='outline'
            disabled={busy || !isDirty}
            onClick={revert}
          >
            {t('Revert changes')}
          </Button>
          <Button type='submit' disabled={busy || !isDirty || !!invalidTime}>
            {saveLabel}
          </Button>
        </div>
      </form>
      {draftOpen && startsAt && endsAt && (linked || template) && (
        <AnnouncementEditorDialog
          announcement={linked}
          maintenanceDraft={
            linked
              ? undefined
              : {
                  startsAt: startsAt.toISOString(),
                  endsAt: endsAt.toISOString(),
                }
          }
          pending={pending}
          onApply={
            linked
              ? undefined
              : (input) =>
                  setPending({
                    ...input,
                    title: input.title === template?.title ? '' : input.title,
                  })
          }
          onClose={() => setDraftOpen(false)}
        />
      )}
    </>
  )
}
