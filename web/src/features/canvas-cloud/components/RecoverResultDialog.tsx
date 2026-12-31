/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useDebounce } from '@/hooks'
import { toIntlLocale } from '@/i18n/languages'

import {
  type CanvasTaskResultRecoverySource,
  getCanvasTaskRecoveryCharge,
  requestCanvasTaskResultRecovery,
} from '../api'
import { formatExactPointQuantity } from '../number-format'
import {
  isBilledSeconds,
  isRecoveryLink,
  recoveryItems,
  typedRecoveryPoints,
} from '../result-recovery'
import type {
  CanvasAdminResultRecoveryOptions,
  CanvasAdminTaskRecordDetail,
  CanvasAdminTaskRecoveryQuery,
} from '../types'
import { useRecoveryQuery } from '../use-recovery-query'
import { useRecoveryUploads } from '../use-recovery-uploads'
import { RecoveryLinks } from './RecoveryLinks'
import { RecoveryPoints } from './RecoveryPoints'
import { RecoveryQuery } from './RecoveryQuery'
import { RecoveryUploads } from './RecoveryUploads'

/**
 * Delivers results the provider generated and Cloud did not get (TASK-RESULT-RECOVER-001). Cloud works out the points and
 * only records the request here: the executor that next claims the task downloads and checks every file, then settles the
 * request or records why nothing was delivered.
 */
export function RecoverResultDialog(props: {
  task: CanvasAdminTaskRecordDetail
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const options = props.task.resultRecovery
  return (
    <AlertDialog open={props.open} onOpenChange={props.onOpenChange}>
      <AlertDialogContent className='max-h-[90vh] overflow-y-auto data-[size=default]:sm:max-w-lg'>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('Recover results')}</AlertDialogTitle>
          <AlertDialogDescription>
            {t(
              'Delivers results the provider already generated. Nothing is generated again.'
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {options ? (
          <RecoverResultForm
            taskId={props.task.id}
            options={options}
            query={props.task.resultRecoveryQuery}
            onClose={() => props.onOpenChange(false)}
          />
        ) : (
          <>
            <p className='text-destructive text-sm' role='alert'>
              {t('No result can be recovered now.')}
            </p>
            <AlertDialogFooter>
              <AlertDialogCancel>{t('Close')}</AlertDialogCancel>
            </AlertDialogFooter>
          </>
        )}
      </AlertDialogContent>
    </AlertDialog>
  )
}

/** Unmounted with the closed dialog, so each opening starts afresh. */
function RecoverResultForm(props: {
  taskId: string
  options: CanvasAdminResultRecoveryOptions
  query: CanvasAdminTaskRecoveryQuery | null
  onClose: () => void
}) {
  const { taskId, options } = props
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const lookup = useRecoveryQuery(taskId, options, props.query)
  const uploads = useRecoveryUploads(taskId, options)
  const [tab, setTab] = useState<'query' | 'link' | 'file'>(
    options.queryable ? 'query' : 'link'
  )
  const [links, setLinks] = useState<string[]>([])
  const [seconds, setSeconds] = useState('')
  /** Points the administrator typed; null keeps the calculated ones. */
  const [typed, setTyped] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [tried, setTried] = useState(false)
  const [conflict, setConflict] = useState(false)
  const [submitError, setSubmitError] = useState('')

  const items = recoveryItems(options, links)
  // A query reads the billed seconds itself.
  const byQuery = tab === 'query'
  const queryId = byQuery ? lookup.queryId : null
  const positions = {
    query: lookup.chosen,
    link: items.map((item) => item.outputIndex),
    file: uploads.files
      .map((item) => item.outputIndex)
      .sort((left, right) => left - right),
  }[tab]
  // The tracks of a separation not split yet all belong to its one result.
  const free =
    positions.length > 0 &&
    options.targets
      .filter(
        (target) =>
          options.maxTracks !== null || positions.includes(target.outputIndex)
      )
      .every((target) => target.released)
  const asksSeconds = !byQuery && !free && options.pricing === 'BILLED_SECONDS'
  const secondsInvalid =
    asksSeconds && seconds !== '' && !isBilledSeconds(seconds)
  const billedSeconds = asksSeconds && !secondsInvalid ? seconds : ''
  const settledSeconds = useDebounce(billedSeconds, 300)
  const charge = useQuery({
    // Below the task's own key: a refresh of the task works the points out again too.
    queryKey: [
      'canvas-cloud',
      'task-record',
      taskId,
      'recovery-charge',
      positions.join(','),
      settledSeconds,
      queryId,
    ],
    queryFn: ({ signal }) =>
      getCanvasTaskRecoveryCharge(
        taskId,
        {
          outputIndices: positions,
          ...(settledSeconds ? { billedSeconds: settledSeconds } : {}),
          ...(queryId ? { queryId } : {}),
        },
        signal
      ),
    enabled: positions.length > 0,
    placeholderData: keepPreviousData,
    retry: false,
  })
  const current =
    positions.length > 0 &&
    charge.data &&
    !charge.isPlaceholderData &&
    settledSeconds === billedSeconds
      ? charge.data
      : null
  const calculated = current?.calculatedPoints ?? null
  const points =
    current && typed !== null ? typedRecoveryPoints(typed, current) : calculated
  const changed = typed !== null && points !== null && points !== calculated
  const ready =
    !lookup.waiting &&
    current !== null &&
    points !== null &&
    !secondsInvalid &&
    (!changed || reason.trim() !== '')

  // Other results or seconds have other calculated points, so typed ones no longer apply.
  const changeLinks = (next: string[]) => {
    setLinks(next)
    setTyped(null)
  }
  const refreshTask = () =>
    queryClient.invalidateQueries({
      queryKey: ['canvas-cloud', 'task-record', taskId],
    })
  const source = async (): Promise<CanvasTaskResultRecoverySource> => {
    if (queryId) {
      return { method: 'UPSTREAM_ID', queryId, outputIndices: positions }
    }
    const entered = billedSeconds ? { billedSeconds } : {}
    return tab === 'file'
      ? { method: 'UPLOAD', items: await uploads.upload(), ...entered }
      : { method: 'LINK', items, ...entered }
  }
  const submit = useMutation({
    mutationFn: async () =>
      requestCanvasTaskResultRecovery(taskId, {
        ...(await source()),
        calculatedPoints: calculated,
        points: points as string,
        ...(changed ? { reason: reason.trim() } : {}),
      }),
    onSuccess: async () => {
      props.onClose()
      await Promise.all([
        refreshTask(),
        queryClient.invalidateQueries({
          queryKey: ['canvas-cloud', 'admin-task-logs'],
        }),
      ])
      toast.success(
        t('Submitted. See the recovery records for the outcome shortly.')
      )
    },
    // A conflict means the task or its points changed: both are refreshed, and the request is not retried.
    onError: async (error) => {
      const response = (
        error as {
          response?: { status?: number; data?: { message?: string } }
        }
      ).response
      if (response?.status === 409) {
        if (response.data?.message === 'RECOVERY_UPLOAD_EXPIRED') {
          uploads.forget()
        }
        setSubmitError('')
        setConflict(true)
        setTyped(null)
        await refreshTask()
        return
      }
      setSubmitError(t('Submission failed. Please try again.'))
    },
  })
  const send = () => {
    setTried(true)
    setConflict(false)
    if (tab === 'link' && items.some((item) => !isRecoveryLink(item.url))) {
      return
    }
    submit.mutate()
  }
  let submitLabel = t('Deliver')
  if (uploads.progress) {
    submitLabel = t('Uploading file {{current}} of {{total}}…', {
      current: uploads.progress.done + 1,
      total: uploads.progress.total,
    })
  } else if (submit.isPending) submitLabel = t('Submitting…')
  else if (ready && !free) {
    submitLabel = t('Deliver and deduct {{points}} points', {
      points: formatExactPointQuantity(points, toIntlLocale(i18n.language)),
    })
  }

  return (
    <>
      {/* An upload takes a while: what it sends must not change meanwhile. */}
      <div className='min-w-0 space-y-4' inert={submit.isPending}>
        {conflict ? (
          <p
            className='border-destructive/35 text-destructive rounded-md border p-3 text-sm'
            role='alert'
          >
            {t(
              'The task or its points changed and were refreshed. Check them and submit again.'
            )}
          </p>
        ) : null}
        <Tabs
          value={tab}
          onValueChange={(value) => {
            setTab(value as typeof tab)
            setTyped(null)
            setReason('')
          }}
        >
          <TabsList
            variant='line'
            className='w-full justify-start gap-4 border-b'
          >
            {options.queryable ? (
              <TabsTrigger className='flex-none px-0' value='query'>
                {t('By provider task ID')}
              </TabsTrigger>
            ) : null}
            <TabsTrigger className='flex-none px-0' value='link'>
              {t('Enter links')}
            </TabsTrigger>
            <TabsTrigger className='flex-none px-0' value='file'>
              {t('Upload files')}
            </TabsTrigger>
          </TabsList>
          {options.queryable ? (
            <TabsContent value='query' className='min-w-0 pt-3'>
              <RecoveryQuery
                mediaType={options.mediaType}
                unsplit={options.maxTracks !== null}
                state={lookup}
                onChange={() => setTyped(null)}
              />
            </TabsContent>
          ) : null}
          <TabsContent value='link' className='min-w-0 pt-3'>
            <RecoveryLinks
              options={options}
              links={links}
              showErrors={tried}
              onChange={changeLinks}
            />
          </TabsContent>
          <TabsContent value='file' className='min-w-0 pt-3'>
            <RecoveryUploads
              options={options}
              state={uploads}
              onChange={() => setTyped(null)}
            />
          </TabsContent>
        </Tabs>
        {positions.length > 0 ? (
          <RecoveryPoints
            heldPoints={options.heldPoints}
            free={free}
            asksSeconds={asksSeconds}
            charge={current}
            failed={charge.isError}
            onRetry={() => void charge.refetch()}
            seconds={seconds}
            secondsInvalid={secondsInvalid}
            onSecondsChange={(value) => {
              setSeconds(value)
              setTyped(null)
            }}
            typed={typed}
            points={points}
            onPointsChange={setTyped}
            changed={changed}
            reason={reason}
            onReasonChange={setReason}
          />
        ) : null}
        {submitError ? (
          <p className='text-destructive text-sm' role='alert'>
            {submitError}
          </p>
        ) : null}
      </div>
      <AlertDialogFooter>
        <AlertDialogCancel>{t('Cancel')}</AlertDialogCancel>
        <AlertDialogAction
          disabled={!ready || submit.isPending}
          onClick={(event) => {
            event.preventDefault()
            send()
          }}
        >
          {submitLabel}
        </AlertDialogAction>
      </AlertDialogFooter>
    </>
  )
}
