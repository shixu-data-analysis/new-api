/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Collapsible, CollapsibleContent } from '@/components/ui/collapsible'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'

import {
  companionKindOf,
  movePollTaskId,
  reasoningLevelsIssue,
  speaksConversation,
  type ChannelDraft,
} from '../../catalog-channel-draft'
import { OperationFields } from './ChannelFormParts'
import { ChannelSubmitRetryFields } from './ChannelSubmitRetryFields'
import { EditField, FoldTrigger, EditSection, SwitchField } from './EditFields'

function SubHead(props: { title: string; note?: string }) {
  return (
    <div className='border-t pt-3 md:col-span-2'>
      <strong className='font-medium'>{props.title}</strong>
      {props.note ? (
        <p className='text-muted-foreground text-xs'>{props.note}</p>
      ) : null}
    </div>
  )
}

function PathInput(props: {
  label: string
  value: string
  placeholder: string
  help?: string
  error?: string
  onChange: (value: string) => void
}) {
  return (
    <EditField label={props.label} help={props.help} error={props.error}>
      {(id, describedBy) => (
        <Input
          id={id}
          aria-describedby={describedBy}
          className='font-mono'
          placeholder={props.placeholder}
          value={props.value}
          onChange={(event) => props.onChange(event.target.value)}
        />
      )}
    </EditField>
  )
}

/**
 * How a task's answers are read, in the order a real call runs: the task ID
 * from the submit answer, the poll request, how its end is read, then what it
 * returns. Each part matches a card in the preview.
 */
export function ChannelResponseSection(props: {
  draft: ChannelDraft
  set: (next: Partial<ChannelDraft>) => void
  errorOf: (path: string) => string | undefined
  pollPlaceholder: string
  defaultPollIntervalMs: number
  usageChoices: string[]
  taskPathHelp: string
  statusPathHelp: string
  dottedHelp: string
}) {
  const { t } = useTranslation()
  const { draft, set, errorOf, taskPathHelp } = props
  const polls = draft.workflow !== 'sync'
  const isChat = draft.capability === 'chat.generate'
  // Audio and dubbed video carry speech an upstream may subtitle; the shared check refuses them on a separation.
  const readsSubtitles =
    draft.capability === 'audio.generate' ||
    draft.capability === 'video.generate'
  // SEED-AUDIO-005: the file of the other media kind an answer may return beside the result.
  const companionKind = companionKindOf(draft.capability)
  // Rare: the poll answer keeps the task ID somewhere else than the submit answer.
  const [ownPollId, setOwnPollId] = useState(
    () =>
      Boolean(draft.submitTaskId.trim()) &&
      draft.submitTaskId.trim() !== draft.taskIdPath.trim()
  )
  const pollIdMemory = useRef<string | undefined>(undefined)
  const submitId = ownPollId
    ? draft.submitTaskId || draft.taskIdPath
    : draft.taskIdPath
  const setSubmitId = (value: string) => {
    if (!ownPollId) return set({ taskIdPath: value, submitTaskId: '' })
    set({
      submitTaskId: value.trim() === draft.taskIdPath.trim() ? '' : value,
    })
  }
  // Turning it off makes the poll answer use the submit path again; turning it back on restores the poll path.
  const toggleOwnPollId = (next: boolean) => {
    setOwnPollId(next)
    if (next) {
      // The submit path is kept as it is, so editing the poll path no longer changes it.
      set({
        submitTaskId: submitId,
        taskIdPath: pollIdMemory.current ?? draft.taskIdPath,
      })
      return
    }
    pollIdMemory.current = draft.taskIdPath
    set({ taskIdPath: submitId, submitTaskId: '' })
  }
  const stateField = (
    group: 'pending' | 'running' | 'succeeded' | 'failed',
    label: string,
    placeholder: string,
    help?: string
  ) => (
    <PathInput
      label={label}
      help={help}
      error={errorOf(`states.${group}`)}
      placeholder={placeholder}
      value={draft.states[group]}
      onChange={(value) => set({ states: { ...draft.states, [group]: value } })}
    />
  )
  // The status of an answer and the values of each state: required for a poll, optional for a sync answer.
  const statusFields = (
    <>
      <PathInput
        label={t('Status path')}
        help={props.statusPathHelp}
        error={errorOf('statusPath')}
        placeholder='data.status'
        value={draft.statusPath}
        onChange={(value) => set({ statusPath: value })}
      />
      {stateField('succeeded', t('Success values'), 'completed')}
      {stateField('failed', t('Failure values'), 'failed')}
      {stateField(
        'running',
        t('Generating values'),
        'processing',
        polls
          ? t(
              'Fill in at least one. A value not listed also counts as in progress, but is recorded as an unrecognized state.'
            )
          : undefined
      )}
      <Collapsible
        className='md:col-span-2'
        defaultOpen={Boolean(
          draft.states.pending.trim() || errorOf('states.pending')
        )}
      >
        <FoldTrigger>{t('Queued values (optional)')}</FoldTrigger>
        <CollapsibleContent className='mt-2 max-w-sm'>
          {stateField(
            'pending',
            t('Queued values'),
            'queued, pending',
            t('Left empty, they also count as in progress.')
          )}
        </CollapsibleContent>
      </Collapsible>
    </>
  )
  const resultPlaceholder = {
    'chat.generate': 'choices[].message.content',
    'video.generate': 'video_url',
    'audio.generate': 'audio_url',
  }[draft.capability]
  return (
    <EditSection
      title={polls ? t('Submit response and polling') : t('Response')}
      description={
        polls
          ? t(
              'After submit, the task ID is read and the task is queried again and again until it ends.'
            )
          : t('A sync interface returns the result at once.')
      }
    >
      {polls ? (
        <>
          <SubHead
            title={t('Submit response')}
            note={t(
              'After a successful submit, the task ID is read from the response; the query uses it.'
            )}
          />
          <PathInput
            label={t('Task ID path')}
            help={taskPathHelp}
            error={ownPollId ? undefined : errorOf('taskIdPath')}
            placeholder='data.id'
            value={submitId}
            onChange={setSubmitId}
          />
          <div className='md:col-span-2'>
            <SwitchField
              label={t('The query response has the task ID elsewhere (rare)')}
              checked={ownPollId}
              onChange={toggleOwnPollId}
            />
          </div>
          {ownPollId ? (
            <PathInput
              label={t('Task ID path in the query response')}
              help={t(
                'Fill it in only when it differs from the submit response.'
              )}
              error={errorOf('taskIdPath')}
              placeholder='data.id'
              value={draft.taskIdPath}
              onChange={(value) => set({ taskIdPath: value })}
            />
          ) : null}
          <SubHead
            title={t('Querying')}
            note={t(
              'After submit, this interface is queried again and again until the task ends. The request is shown on the right under Query request.'
            )}
          />
          <OperationFields
            error={errorOf('poll.path')}
            label={t('Query path')}
            operation={draft.poll}
            placeholder={props.pollPlaceholder}
            withFormat={false}
            onChange={(poll) => set({ poll: { ...draft.poll, ...poll } })}
          />
          <EditField
            label={t('Task ID goes in')}
            help={
              draft.poll.taskIdIn === 'path'
                ? t(
                    'Write a placeholder in the path, such as /v1/videos/{taskId}'
                  )
                : t('Write no placeholder in the path.')
            }
          >
            {(id, describedBy) => (
              <NativeSelect
                id={id}
                className='w-full'
                aria-describedby={describedBy}
                value={draft.poll.taskIdIn}
                onChange={(event) =>
                  set({
                    poll: movePollTaskId(
                      draft.poll,
                      event.target.value as ChannelDraft['poll']['taskIdIn']
                    ),
                  })
                }
              >
                <NativeSelectOption value='path'>
                  {t('The path')}
                </NativeSelectOption>
                <NativeSelectOption value='query'>
                  {t('A query parameter')}
                </NativeSelectOption>
                <NativeSelectOption value='body'>
                  {t('A request body field')}
                </NativeSelectOption>
              </NativeSelect>
            )}
          </EditField>
          {draft.poll.taskIdIn === 'path' ? null : (
            <PathInput
              label={
                draft.poll.taskIdIn === 'body'
                  ? t('Body field')
                  : t('Query parameter')
              }
              help={
                draft.poll.taskIdIn === 'body'
                  ? t(
                      'For example taskId; the query sends {"taskId": "the task ID"} with POST'
                    )
                  : t('For example id; the request is /v1/tasks?id=the task ID')
              }
              error={errorOf('poll.taskIdName')}
              placeholder={draft.poll.taskIdIn === 'body' ? 'taskId' : 'id'}
              value={draft.poll.taskIdName}
              onChange={(value) =>
                set({ poll: { ...draft.poll, taskIdName: value } })
              }
            />
          )}
          <EditField
            error={errorOf('pollIntervalMs')}
            label={t('Poll interval (ms)')}
            help={t(
              'Empty uses the system default (now {{seconds}} seconds). Fill it in only when the upstream demands one, from 1000 to 3600000',
              { seconds: props.defaultPollIntervalMs / 1000 }
            )}
          >
            {(id, describedBy) => (
              <Input
                id={id}
                type='number'
                aria-describedby={describedBy}
                placeholder={String(props.defaultPollIntervalMs)}
                value={draft.pollIntervalMs}
                onChange={(event) =>
                  set({ pollIntervalMs: event.target.value })
                }
              />
            )}
          </EditField>
          <SubHead
            title={t('Telling when the task ends')}
            note={t(
              'Every query reads the status. Fill in the raw values of the upstream, match their case, and separate several with commas. Once published, tasks already running also use these values for a status their earlier settings do not recognise.'
            )}
          />
          {statusFields}
        </>
      ) : (
        <>
          <SubHead
            title={t('Task ID and status (optional)')}
            note={t(
              'Fill them in when the response carries them: the task ID is kept for looking the task up with the upstream, and the status is checked against these values.'
            )}
          />
          <PathInput
            label={t('Task ID path')}
            help={taskPathHelp}
            error={errorOf('taskIdPath')}
            placeholder='data.id'
            value={draft.taskIdPath}
            onChange={(value) => set({ taskIdPath: value })}
          />
          {statusFields}
        </>
      )}
      <SubHead
        title={polls ? t('After the task ends') : t('Reading the result')}
        note={
          polls
            ? t('Success reads the result; failure reads the error.')
            : t('Results and errors are read from the upstream response.')
        }
      />
      {isChat && draft.streaming ? null : (
        <PathInput
          label={t('Result paths')}
          help={props.dottedHelp}
          error={errorOf('outputPaths')}
          placeholder={resultPlaceholder ?? 'data[].url'}
          value={draft.outputPaths}
          onChange={(value) => set({ outputPaths: value })}
        />
      )}
      {readsSubtitles ? (
        <>
          <PathInput
            label={t('Subtitle path (result)')}
            help={t(
              'Only for an upstream that returns SRT subtitles of the speech in the result, such as the translated subtitles of a dub; they are downloaded with the result and never change billing.'
            )}
            error={errorOf('subtitleOutputPath')}
            placeholder='artifacts[key=subtitles-0].url'
            value={draft.subtitleOutputPath}
            onChange={(value) => set({ subtitleOutputPath: value })}
          />
          <PathInput
            label={t('Subtitle path (source)')}
            help={t(
              'Dubbing only: the SRT subtitles of the original speech in the source; needs the result subtitle path.'
            )}
            error={errorOf('subtitleSourcePath')}
            placeholder='artifacts[key=subtitles-1].url'
            value={draft.subtitleSourcePath}
            onChange={(value) => set({ subtitleSourcePath: value })}
          />
        </>
      ) : null}
      {companionKind ? (
        <PathInput
          label={
            companionKind === 'video'
              ? t('Companion video path')
              : t('Companion audio path')
          }
          help={t(
            'Only for an upstream that returns a file of the other media kind with the result, such as the video a sound was laid under or the audio track of a dub; it is stored beside the result, comes free and never changes billing.'
          )}
          error={errorOf('companionPath')}
          placeholder={`artifacts[type=${companionKind}].url`}
          value={draft.companionPath}
          onChange={(value) => set({ companionPath: value })}
        />
      ) : null}
      <PathInput
        label={t('Error paths')}
        help={t(
          'Use . for levels, such as error.message. Separate several with commas; the first that has a value is used.'
        )}
        error={errorOf('errorPaths')}
        placeholder='error.message'
        value={draft.errorPaths}
        onChange={(value) => set({ errorPaths: value })}
      />
      {isChat && draft.streaming ? null : (
        <PathInput
          label={t('Refusal code path')}
          help={t(
            'Only for an upstream that refuses a request with HTTP 200 and a code in the body, such as code; leave empty otherwise.'
          )}
          error={errorOf('refusalCodePath')}
          placeholder='code'
          value={draft.refusalCodePath}
          onChange={(value) => set({ refusalCodePath: value })}
        />
      )}
      {!(isChat && draft.streaming) &&
      (draft.refusalCodePath.trim() || draft.successCodes.trim()) ? (
        <PathInput
          label={t('Success codes')}
          help={t(
            'The codes of an accepted request, such as 0; separate several with commas. Any other code fails the request.'
          )}
          error={errorOf('successCodes')}
          placeholder='0'
          value={draft.successCodes}
          onChange={(value) => set({ successCodes: value })}
        />
      ) : null}
      <ChannelSubmitRetryFields draft={draft} set={set} errorOf={errorOf} />
      <SubHead
        title={t('Usage')}
        note={
          draft.capability === 'audio.generate'
            ? t(
                'Needed only when billing by Token or by the seconds the upstream bills.'
              )
            : t('Needed only when billing by Token.')
        }
      />
      <EditField
        label={t('Usage format')}
        error={errorOf('usage')}
        help={
          isChat
            ? t(
                'Decides how usage is read and billed. An OpenAI-compatible upstream usually uses OpenAI Chat.'
              )
            : t(
                'Choose a format when the upstream returns Token usage and a model bills by Token; per request and per second need nothing here.'
              )
        }
      >
        {(id, describedBy) => (
          <NativeSelect
            id={id}
            className='w-full'
            aria-describedby={describedBy}
            value={draft.usageProtocol}
            onChange={(event) => set({ usageProtocol: event.target.value })}
          >
            {isChat ? null : (
              <NativeSelectOption value=''>
                {t('Does not read usage')}
              </NativeSelectOption>
            )}
            {props.usageChoices.map((protocol) => (
              <NativeSelectOption key={protocol} value={protocol}>
                {protocol}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
      </EditField>
      {draft.capability === 'audio.generate' ? (
        <PathInput
          label={t('Billed seconds paths')}
          help={t(
            'Only for an upstream that states the seconds it billed, such as billing_seconds of an audio separation; the first number found settles the task.'
          )}
          error={errorOf('billedSecondsPaths')}
          placeholder='billing_seconds'
          value={draft.billedSecondsPaths}
          onChange={(value) => set({ billedSecondsPaths: value })}
        />
      ) : null}
      {isChat ? (
        <AssistantFields draft={draft} set={set} errorOf={errorOf} />
      ) : null}
    </EditSection>
  )
}

// Whether the canvas assistant can talk through the Channel, and what each reasoning level adds to its request.
function AssistantFields(props: {
  draft: ChannelDraft
  set: (next: Partial<ChannelDraft>) => void
  errorOf: (path: string) => string | undefined
}) {
  const { t } = useTranslation()
  const speaks = speaksConversation(props.draft)
  const issue = speaks ? reasoningLevelsIssue(props.draft) : null
  return (
    <>
      <SubHead
        title={t('Canvas assistant (multi-turn)')}
        note={
          speaks
            ? t(
                'The canvas assistant can use it: streamed, with usage format {{format}}. Cloud builds the conversation request itself, not from the request fields. Turn on tool calling on a model for it to appear in the assistant.',
                { format: props.draft.usageProtocol }
              )
            : t(
                'The canvas assistant cannot use it: it needs a streamed response with a usage format the assistant speaks.'
              )
        }
      />
      {speaks ? (
        <EditField
          label={t('Upstream fields of the reasoning levels (JSON)')}
          help={t(
            'Optional. The fields a reasoning level adds to the request: the canvas assistant uses the level the user picks, a text node the model\u2019s default. Keys are level names, the value of a level on the model; {} adds nothing. For GPT: { "low": { "reasoning_effort": "low" } }.'
          )}
          error={
            issue
              ? t(issue.key, issue.values)
              : props.errorOf('reasoningLevels')
          }
        >
          {(id, describedBy) => (
            <Textarea
              id={id}
              rows={6}
              className='font-mono text-xs'
              aria-describedby={describedBy}
              aria-invalid={Boolean(issue)}
              placeholder='{ "low": { "reasoning_effort": "low" }, "high": { "reasoning_effort": "high" } }'
              value={props.draft.reasoningLevels}
              onChange={(event) =>
                props.set({ reasoningLevels: event.target.value })
              }
            />
          )}
        </EditField>
      ) : null}
    </>
  )
}
