/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { SUBMIT_RETRY_LIMITS } from '@pixmiao/model-catalog/catalog-definitions'
import { useTranslation } from 'react-i18next'

import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'

import type { ChannelDraft } from '../../catalog-channel-draft'
import { EditField, SwitchField } from './EditFields'

const [FEWEST_RETRIES, MOST_RETRIES] = SUBMIT_RETRY_LIMITS.maxRetries
const RETRY_COUNTS = Array.from(
  { length: MOST_RETRIES - FEWEST_RETRIES + 1 },
  (_, index) => String(FEWEST_RETRIES + index)
)

/**
 * The automatic retry of a refused submission (advanced.request.submitRetry): how many times, how long apart, and which
 * refusals. Refusal codes are offered only once the refusal code path is set, since they are read there.
 */
export function ChannelSubmitRetryFields(props: {
  draft: ChannelDraft
  set: (next: Partial<ChannelDraft>) => void
  errorOf: (path: string) => string | undefined
}) {
  const { t } = useTranslation()
  const { draft, set, errorOf } = props
  const readsCodes = Boolean(draft.refusalCodePath.trim())
  return (
    <>
      <div className='border-t pt-3 md:col-span-2'>
        <strong className='font-medium'>
          {t('Retry a refused submission')}
        </strong>
        <p className='text-muted-foreground text-xs'>
          {t(
            'Only a submission the upstream refuses outright is sent again; a timeout or an unknown outcome is never retried.'
          )}
        </p>
      </div>
      <EditField label={t('Retry count')}>
        {(id, describedBy) => (
          <NativeSelect
            id={id}
            aria-describedby={describedBy}
            className='w-full'
            value={draft.retryTimes}
            onChange={(event) => set({ retryTimes: event.target.value })}
          >
            <NativeSelectOption value=''>
              {t('Do not retry')}
            </NativeSelectOption>
            {RETRY_COUNTS.map((count) => (
              <NativeSelectOption key={count} value={count}>
                {count}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
      </EditField>
      {draft.retryTimes ? (
        <>
          <EditField
            label={t('Wait before each retry (seconds)')}
            error={errorOf('retryDelaySeconds')}
          >
            {(id, describedBy) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                aria-invalid={errorOf('retryDelaySeconds') ? true : undefined}
                className='w-28'
                inputMode='decimal'
                value={draft.retryDelaySeconds}
                onChange={(event) =>
                  set({ retryDelaySeconds: event.target.value })
                }
              />
            )}
          </EditField>
          {readsCodes ? (
            <EditField label={t('Refusal codes to retry')}>
              {() => (
                <SwitchField
                  label={t('Retry any refusal code')}
                  checked={draft.retryAnyCode}
                  onChange={(next) => set({ retryAnyCode: next })}
                />
              )}
            </EditField>
          ) : null}
          {readsCodes && !draft.retryAnyCode ? (
            <EditField
              label={t('Codes to retry')}
              help={t('Separate several with commas, such as 421.')}
              error={errorOf('retryCodes')}
            >
              {(id, describedBy) => (
                <Input
                  id={id}
                  aria-describedby={describedBy}
                  aria-invalid={errorOf('retryCodes') ? true : undefined}
                  className='font-mono'
                  placeholder='421'
                  value={draft.retryCodes}
                  onChange={(event) => set({ retryCodes: event.target.value })}
                />
              )}
            </EditField>
          ) : null}
          <EditField
            label={t('HTTP statuses to retry')}
            help={t(
              'From 400 to 599, separated by commas, such as 429. A status whose outcome is unknown is never retried.'
            )}
            error={errorOf('retryHttpStatuses')}
          >
            {(id, describedBy) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                aria-invalid={errorOf('retryHttpStatuses') ? true : undefined}
                className='font-mono'
                placeholder='429'
                value={draft.retryHttpStatuses}
                onChange={(event) =>
                  set({ retryHttpStatuses: event.target.value })
                }
              />
            )}
          </EditField>
        </>
      ) : null}
    </>
  )
}
