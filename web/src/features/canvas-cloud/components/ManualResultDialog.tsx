/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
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
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'

import { requestCanvasTaskManualResult } from '../api'
import {
  RESULT_REQUEST_REASON_MAX_LENGTH,
  useResultRequestTarget,
} from '../result-request-target'
import type { CanvasAdminTaskRecordDetail } from '../types'
import { ResultRequestTargetField } from './ResultRequestTargetField'

// Mirrors Cloud MANUAL_RESULT_URL_MAX_LENGTH.
const URL_MAX_LENGTH = 2048

/**
 * The error key for a manual result URL, or null. Mirrors Cloud manualResultUrl: credential-free HTTP(S); Cloud keeps and
 * downloads an HTTP address over HTTPS.
 */
function manualResultUrlError(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) return 'Enter the result file URL.'
  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    return 'Enter an HTTP or HTTPS URL without a user name or password.'
  }
  return (url.protocol === 'https:' || url.protocol === 'http:') &&
    !url.username &&
    !url.password &&
    trimmed.length <= URL_MAX_LENGTH
    ? null
    : 'Enter an HTTP or HTTPS URL without a user name or password.'
}

/**
 * Enters a manual result for one result of a task whose result is UNKNOWN with frozen points. Canvas Cloud only records it:
 * the executor that next claims the task downloads and checks the file, then settles the result or records why not.
 */
export function ManualResultDialog(props: {
  task: CanvasAdminTaskRecordDetail
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  // If the result stops qualifying, the administrator chooses again and confirms again.
  const choice = useResultRequestTarget(
    props.open,
    props.task.manualResultTargets
  )
  const { target, valid: targetValid, lost: targetLost } = choice
  const [url, setUrl] = useState('')
  const [reason, setReason] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [tried, setTried] = useState(false)
  const [conflict, setConflict] = useState(false)
  const [submitError, setSubmitError] = useState('')
  // A confirmation is for one result; it lapses when that result can no longer take a manual result.
  useEffect(() => {
    if (targetLost) setConfirmed(false)
  }, [targetLost])
  const output = targetValid
    ? props.task.outputs.find((candidate) => candidate.outputIndex === target)
    : undefined
  const chooseTarget = (value: number) => {
    choice.setTarget(value)
    setConfirmed(false)
  }
  const urlError = tried ? manualResultUrlError(url) : null
  const httpAddress = /^http:\/\//i.test(url.trim())
  let urlDescribedBy: string | undefined
  if (urlError) urlDescribedBy = 'manual-result-url-error'
  else if (httpAddress) urlDescribedBy = 'manual-result-url-hint'
  // Each opening starts afresh: no notice, input or chosen result is left over from an earlier opening.
  const changeOpen = (open: boolean) => {
    if (!open) {
      choice.setTarget(null)
      setUrl('')
      setReason('')
      setConfirmed(false)
      setTried(false)
      setConflict(false)
      setSubmitError('')
    }
    props.onOpenChange(open)
  }
  const submit = useMutation({
    mutationFn: () =>
      requestCanvasTaskManualResult(props.task.id, target as number, {
        url: url.trim(),
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      }),
    onSuccess: async () => {
      changeOpen(false)
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['canvas-cloud', 'task-record', props.task.id],
        }),
        queryClient.invalidateQueries({
          queryKey: ['canvas-cloud', 'admin-task-logs'],
        }),
      ])
      toast.success(
        t('Manual result submitted. The executor applies it shortly.')
      )
    },
    onError: async (error) => {
      const status = (error as { response?: { status?: number } }).response
        ?.status
      if (status === 409) {
        setSubmitError('')
        setConflict(true)
        await queryClient.invalidateQueries({
          queryKey: ['canvas-cloud', 'task-record', props.task.id],
        })
        return
      }
      setSubmitError(t('Unable to submit the manual result'))
    },
  })
  return (
    <AlertDialog open={props.open} onOpenChange={changeOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('Enter a manual result')}</AlertDialogTitle>
          <AlertDialogDescription>
            {t(
              'The executor downloads this file and checks it like a provider result. If it passes, the result succeeds, {{points}} frozen points are deducted and the customer receives the file. If not, the result stays unchanged and the reason is shown in the manual result records.',
              { points: output?.quotedPoints ?? '—' }
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className='space-y-4'>
          {conflict ? (
            <p
              className='border-destructive/35 text-destructive rounded-md border p-3 text-sm'
              role='alert'
            >
              {t(
                'Task status changed and details were refreshed. Your input was kept and the request was not retried.'
              )}
            </p>
          ) : null}
          <ResultRequestTargetField
            id='manual-result'
            state={choice}
            onChoose={chooseTarget}
            outputCount={props.task.outputs.length}
            lostKey='Result {{position}} can no longer take a manual result. Choose a result and confirm again.'
            noneKey='No result of this task can take a manual result now.'
            countKey='{{count}} results of this task can take a manual result. Enter one at a time.'
            upstreamHintKey="Find the result file in the API provider's console by this ID."
          />
          <div className='space-y-1'>
            <label htmlFor='manual-result-url' className='text-sm font-medium'>
              {t('Result file URL')}
            </label>
            <Input
              id='manual-result-url'
              type='url'
              inputMode='url'
              autoComplete='off'
              value={url}
              maxLength={URL_MAX_LENGTH}
              aria-invalid={urlError !== null}
              aria-describedby={urlDescribedBy}
              placeholder='https://'
              onChange={(event) => {
                // The confirmation is for one file; another address needs it again.
                setUrl(event.target.value)
                setConfirmed(false)
              }}
            />
            {!urlError && httpAddress ? (
              <p
                id='manual-result-url-hint'
                className='text-muted-foreground text-xs'
              >
                {t('This address will be downloaded over HTTPS.')}
              </p>
            ) : null}
            {urlError ? (
              <p
                id='manual-result-url-error'
                className='text-destructive text-xs'
                role='alert'
              >
                {t(urlError)}
              </p>
            ) : null}
          </div>
          <div className='space-y-1'>
            <label
              htmlFor='manual-result-reason'
              className='text-sm font-medium'
            >
              {t('Reason (optional)')}
            </label>
            <Textarea
              id='manual-result-reason'
              value={reason}
              maxLength={RESULT_REQUEST_REASON_MAX_LENGTH}
              aria-describedby='manual-result-reason-help'
              placeholder={t(
                'Describe where the result was found. Do not include secrets.'
              )}
              onChange={(event) => setReason(event.target.value)}
            />
            <div
              id='manual-result-reason-help'
              className='text-muted-foreground flex justify-between text-xs'
            >
              <span className='ml-auto tabular-nums'>
                {reason.trim().length} / {RESULT_REQUEST_REASON_MAX_LENGTH}
              </span>
            </div>
          </div>
          <label className='flex items-start gap-2 text-sm'>
            <Checkbox
              checked={confirmed}
              onCheckedChange={(checked) => setConfirmed(checked === true)}
            />
            <span>
              {t(
                'I confirmed this file is the result the provider generated for this task'
              )}
            </span>
          </label>
          {submitError ? (
            <p className='text-destructive text-sm' role='alert'>
              {submitError}
            </p>
          ) : null}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('Cancel')}</AlertDialogCancel>
          <AlertDialogAction
            disabled={submit.isPending || !confirmed || !targetValid}
            onClick={(event) => {
              event.preventDefault()
              setTried(true)
              if (manualResultUrlError(url)) {
                document
                  .querySelector<HTMLElement>('#manual-result-url')
                  ?.focus()
                return
              }
              submit.mutate()
            }}
          >
            {t(submit.isPending ? 'Submitting…' : 'Submit manual result')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
