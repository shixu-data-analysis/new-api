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
  type QueryClient,
  useQueryClient,
} from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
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
import { Button } from '@/components/ui/button'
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
  recoveryLinkProblem,
  recoveryItems,
  recoveryResultLabelKeys,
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
              {props.task.resultRecoveries.some(
                (recovery) => recovery.status === 'PENDING'
              )
                ? t(
                    'Results are being recovered. See the recovery records for the outcome.'
                  )
                : t('No result can be recovered now.')}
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

const responseOf = (error: unknown) =>
  (
    error as {
      response?: { status?: number; data?: { message?: string } }
    } | null
  )?.response

/** Reads a changed task again, and says whether the page now shows it. */
async function refreshConflict(
  queryClient: QueryClient,
  taskId: string,
  filters: { exact?: boolean } = {}
): Promise<'refreshed' | 'stale'> {
  const queryKey = ['canvas-cloud', 'task-record', taskId]
  await queryClient.invalidateQueries({ queryKey, ...filters })
  return queryClient.getQueryState(queryKey)?.status === 'error'
    ? 'stale'
    : 'refreshed'
}

/** Why Cloud refuses a delivery although the task did not change, by its message. */
const refusals: Record<string, string | undefined> = {
  UPSTREAM_TASK_OF_ANOTHER_TASK:
    'This ID belongs to another task and cannot be used',
  RECOVERY_UPLOAD_EXPIRED:
    'The uploaded files are no longer kept. Check the files and submit again.',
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
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const lookup = useRecoveryQuery(taskId, options, props.query)
  const uploads = useRecoveryUploads(taskId, options)
  const [tab, setTab] = useState<'query' | 'link' | 'file'>(() => {
    if (uploads.files.length > 0) return 'file'
    return options.queryable ? 'query' : 'link'
  })
  const [links, setLinks] = useState<string[]>([])
  const [seconds, setSeconds] = useState('')
  /** Points the administrator typed, and what they were typed for; null keeps the calculated ones. */
  const [typed, setTyped] = useState<{ basis: string; value: string } | null>(
    null
  )
  const [reason, setReason] = useState('')
  const [tried, setTried] = useState(false)
  /** The task or its points changed: whether the page shows the current ones. */
  const [conflict, setConflict] = useState<'refreshed' | 'stale' | null>(null)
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
  const releasedPositions = positions.filter(
    (position) =>
      options.targets.find(
        (target) =>
          options.maxTracks !== null || target.outputIndex === position
      )?.released
  )
  const asksSeconds =
    !byQuery &&
    releasedPositions.length < positions.length &&
    options.pricing === 'BILLED_SECONDS'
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
    !charge.isError &&
    !charge.isPlaceholderData &&
    settledSeconds === billedSeconds
      ? charge.data
      : null
  const calculated = current?.calculatedPoints ?? null
  // The points may have been released after the page loaded, so Cloud's answer comes first.
  const freePositions = current?.freeOutputIndices ?? releasedPositions
  const free = positions.length > 0 && freePositions.length === positions.length
  // Other results, seconds or another lookup have other calculated points, so typed ones no longer apply.
  const basis = [tab, positions, asksSeconds ? seconds : '', queryId].join('|')
  const entered = free || typed?.basis !== basis ? null : typed.value
  const points =
    current && entered !== null
      ? typedRecoveryPoints(entered, current)
      : calculated
  const changed = entered !== null && points !== null && points !== calculated
  const ready =
    !lookup.waiting &&
    current !== null &&
    points !== null &&
    (free || !secondsInvalid) &&
    (!changed || reason.trim() !== '')

  // The task changed since the page loaded it. Only the task is read again here: its new results ask for new points.
  const chargeError = charge.error
  useEffect(() => {
    if (responseOf(chargeError)?.status !== 409) return
    setTyped(null)
    void refreshConflict(queryClient, taskId, { exact: true }).then(setConflict)
  }, [chargeError, queryClient, taskId])
  const source = async (): Promise<CanvasTaskResultRecoverySource> => {
    if (queryId) {
      return { method: 'UPSTREAM_ID', queryId, outputIndices: positions }
    }
    const billed = billedSeconds ? { billedSeconds } : {}
    return tab === 'file'
      ? { method: 'UPLOAD', items: await uploads.upload(), ...billed }
      : { method: 'LINK', items, ...billed }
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
      // The dialog may have been closed and opened again meanwhile.
      if (mounted.current) props.onClose()
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['canvas-cloud', 'task-record', taskId],
        }),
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
      const response = responseOf(error)
      if (response?.status === 409) {
        const refusal = refusals[response.data?.message ?? '']
        if (refusal === refusals.RECOVERY_UPLOAD_EXPIRED) uploads.forget()
        if (refusal) {
          setSubmitError(
            t(
              refusal === refusals.UPSTREAM_TASK_OF_ANOTHER_TASK &&
                positions.length > 1
                ? 'One of these IDs belongs to another task and cannot be used'
                : refusal
            )
          )
        }
        setTyped(null)
        const state = await refreshConflict(queryClient, taskId)
        if (!refusal || state === 'stale') setConflict(state)
        return
      }
      setSubmitError(t('Submission failed. Please try again.'))
    },
  })
  const send = () => {
    setTried(true)
    setConflict(null)
    setSubmitError('')
    const invalid =
      tab === 'link'
        ? items.find((item) => recoveryLinkProblem(item.url))
        : undefined
    if (!invalid) return submit.mutate()
    // Empty tracks are left out of the items, so a track is found by its link.
    const row =
      options.maxTracks === null
        ? invalid.outputIndex
        : links.findIndex((link) => link.trim() === invalid.url)
    document.querySelector<HTMLElement>(`#recovery-link-${row}`)?.focus()
  }
  const freeResults =
    !free && freePositions.length > 0
      ? new Intl.ListFormat(toIntlLocale(i18n.language), {
          type: 'conjunction',
        }).format(
          freePositions.map((position) =>
            t(recoveryResultLabelKeys[options.mediaType], {
              count: position + 1,
            })
          )
        )
      : null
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
          <div
            className='border-destructive/35 text-destructive flex flex-wrap items-center gap-3 rounded-md border p-3 text-sm'
            role='alert'
          >
            {conflict === 'refreshed'
              ? t(
                  'The task or its points changed and were refreshed. Check them and submit again.'
                )
              : t(
                  'The task or its points changed, but the page could not be refreshed.'
                )}
            {conflict === 'stale' ? (
              <Button
                type='button'
                variant='outline'
                size='sm'
                onClick={() =>
                  void refreshConflict(queryClient, taskId).then(setConflict)
                }
              >
                {t('Refresh')}
              </Button>
            ) : null}
          </div>
        ) : null}
        <Tabs
          value={tab}
          onValueChange={(value) => {
            setTab(value as typeof tab)
            setReason('')
            setSubmitError('')
          }}
        >
          <TabsList
            variant='line'
            className='w-full flex-wrap justify-start gap-x-4 border-b group-data-horizontal/tabs:h-auto'
          >
            {options.queryable ? (
              <TabsTrigger className='h-7 flex-none px-0' value='query'>
                {t('By provider task ID')}
              </TabsTrigger>
            ) : null}
            <TabsTrigger className='h-7 flex-none px-0' value='link'>
              {t('Enter links')}
            </TabsTrigger>
            <TabsTrigger className='h-7 flex-none px-0' value='file'>
              {t('Upload files')}
            </TabsTrigger>
          </TabsList>
          {options.queryable ? (
            <TabsContent value='query' className='min-w-0 pt-3'>
              <RecoveryQuery
                mediaType={options.mediaType}
                unsplit={options.maxTracks !== null}
                state={lookup}
              />
            </TabsContent>
          ) : null}
          <TabsContent value='link' className='min-w-0 pt-3'>
            <RecoveryLinks
              options={options}
              links={links}
              showErrors={tried}
              onChange={setLinks}
            />
          </TabsContent>
          <TabsContent value='file' className='min-w-0 pt-3'>
            <RecoveryUploads options={options} state={uploads} />
          </TabsContent>
        </Tabs>
        {positions.length > 0 ? (
          <RecoveryPoints
            heldPoints={options.heldPoints}
            free={free}
            freeResults={freeResults}
            asksSeconds={asksSeconds}
            charge={current}
            failed={charge.isError}
            onRetry={() => void charge.refetch()}
            seconds={seconds}
            secondsInvalid={secondsInvalid}
            onSecondsChange={setSeconds}
            typed={entered}
            points={points}
            onPointsChange={(value) => setTyped({ basis, value })}
            changed={changed}
            reason={reason}
            onReasonChange={setReason}
          />
        ) : null}
        {lookup.waiting && !byQuery ? (
          <p className='text-muted-foreground text-sm' role='status'>
            {t('A lookup is still running. You can deliver once it ends.')}
          </p>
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
