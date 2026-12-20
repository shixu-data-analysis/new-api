import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'

import {
  blankChannelDraft,
  buildProfile,
  type ChannelDraft,
} from '../catalog-channel-draft'
import { ResponseCard } from '../components/catalog-edit/ChannelResponsePreview'
import { ChannelResponseSection } from '../components/catalog-edit/ChannelResponseSection'

function videoTask(): ChannelDraft {
  const draft = blankChannelDraft('video.generate')
  draft.poll = {
    method: 'GET',
    path: '/v1/videos/{taskId}',
    taskIdIn: 'path',
    taskIdName: '',
  }
  draft.taskIdPath = 'data.id'
  draft.statusPath = 'data.status'
  draft.states = {
    pending: '',
    running: 'running',
    succeeded: 'done',
    failed: 'failed',
  }
  return draft
}

let latest: ChannelDraft
function Harness(props: { start?: () => ChannelDraft }) {
  const [draft, setDraft] = useState(props.start ?? videoTask)
  latest = draft
  return (
    <ChannelResponseSection
      draft={draft}
      set={(next) => setDraft((current) => ({ ...current, ...next }))}
      errorOf={() => undefined}
      pollPlaceholder='/v1/videos/{taskId}'
      defaultPollIntervalMs={20000}
      usageChoices={[]}
      taskPathHelp=''
      statusPathHelp=''
      dottedHelp=''
    />
  )
}

describe('submit response and polling', () => {
  it('keeps one task ID path until the query response has its own', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    expect(
      screen.queryByLabelText('Task ID path in the query response')
    ).not.toBeInTheDocument()
    await user.click(
      screen.getByRole('switch', {
        name: 'The query response has the task ID elsewhere (rare)',
      })
    )
    const poll = screen.getByLabelText('Task ID path in the query response')
    await user.clear(poll)
    await user.type(poll, 'task.id')
    expect(latest).toMatchObject({
      submitTaskId: 'data.id',
      taskIdPath: 'task.id',
    })
    await user.click(
      screen.getByRole('switch', {
        name: 'The query response has the task ID elsewhere (rare)',
      })
    )
    expect(latest).toMatchObject({ submitTaskId: '', taskIdPath: 'data.id' })
  })

  it('moves the placeholder into the query parameter name', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.selectOptions(screen.getByLabelText('Task ID goes in'), 'query')
    expect(screen.getByLabelText('Query parameter')).toHaveValue('taskId')
    expect(latest.poll.path).toBe('/v1/videos')
  })

  it('asks for the success codes once a refusal code path is entered', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    expect(screen.queryByLabelText('Success codes')).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Refusal code path'), 'code')
    await user.type(screen.getByLabelText('Success codes'), '0')
    expect(latest).toMatchObject({
      refusalCodePath: 'code',
      successCodes: '0',
    })
  })

  it('moves the placeholder into the body field name', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.selectOptions(screen.getByLabelText('Task ID goes in'), 'body')
    expect(screen.getByLabelText('Body field')).toHaveValue('taskId')
    expect(screen.queryByLabelText('Query parameter')).not.toBeInTheDocument()
    expect(latest.poll).toMatchObject({ path: '/v1/videos', taskIdIn: 'body' })
  })
})

describe('checking pasted responses', () => {
  it('marks a status that matches no state value', async () => {
    const user = userEvent.setup()
    render(
      <ResponseCard
        draft={videoTask()}
        profile={buildProfile(videoTask(), null, 'x')}
      />
    )
    await user.click(
      screen.getByText('Paste a real upstream response to check the paths')
    )
    await user.click(screen.getByLabelText('Upstream response JSON'))
    await user.paste('{"data":{"id":"t1","status":"processing"}}')
    await user.click(screen.getByRole('button', { name: 'Check' }))
    expect(
      screen.getByText(
        'processing → matches no state value, so it stays in progress (from data.status)'
      )
    ).toHaveClass('text-destructive')
    // The Submit tab checks the same text as the submit answer: only its task ID.
    await user.click(screen.getByRole('tab', { name: 'Submit' }))
    expect(
      screen.getByText(
        'Checked as the submit response; choose a status tab above to check a query response.'
      )
    ).toBeInTheDocument()
    expect(screen.getByText('t1 (from data.id)')).not.toHaveClass(
      'text-destructive'
    )
    expect(screen.queryByText('Status')).not.toBeInTheDocument()
  })
})

// SEED-AUDIO-002: only an audio interface offers where the upstream states its billed seconds.
describe('billed seconds paths', () => {
  it('are offered for an audio interface and written to the draft', async () => {
    render(
      <Harness
        start={() => ({ ...videoTask(), capability: 'audio.generate' })}
      />
    )
    await userEvent.type(
      screen.getByLabelText('Billed seconds paths'),
      'billing_seconds'
    )
    expect(latest.billedSecondsPaths).toBe('billing_seconds')
  })

  it('are not offered for a video interface', () => {
    render(<Harness />)
    expect(screen.queryByLabelText('Billed seconds paths')).toBeNull()
  })
})

// SEED-AUDIO-004: audio and video interfaces offer where the response holds its subtitles.
describe('subtitle paths', () => {
  it('are offered for a video interface and written to the draft', async () => {
    render(<Harness />)
    await userEvent.type(
      screen.getByLabelText('Subtitle path (result)'),
      'subtitles.output'
    )
    await userEvent.type(
      screen.getByLabelText('Subtitle path (source)'),
      'subtitles.source'
    )
    expect(latest.subtitleOutputPath).toBe('subtitles.output')
    expect(latest.subtitleSourcePath).toBe('subtitles.source')
  })

  it('are offered for an audio interface', () => {
    render(
      <Harness
        start={() => ({ ...videoTask(), capability: 'audio.generate' })}
      />
    )
    expect(screen.getByLabelText('Subtitle path (result)')).toBeInTheDocument()
  })

  it('are not offered for an image interface', () => {
    render(
      <Harness
        start={() => ({ ...videoTask(), capability: 'image.generate' })}
      />
    )
    expect(screen.queryByLabelText('Subtitle path (result)')).toBeNull()
    expect(screen.queryByLabelText('Subtitle path (source)')).toBeNull()
  })
})

// SEED-AUDIO-005: the file of the other media kind an answer returns beside its result.
describe('companion path', () => {
  it('offers a video interface the companion audio path and writes it to the draft', async () => {
    render(<Harness />)
    expect(screen.queryByLabelText('Companion video path')).toBeNull()
    await userEvent.type(
      screen.getByLabelText('Companion audio path'),
      'data.audio_url'
    )
    expect(latest.companionPath).toBe('data.audio_url')
  })

  it('offers an audio interface the companion video path', () => {
    render(
      <Harness
        start={() => ({ ...videoTask(), capability: 'audio.generate' })}
      />
    )
    expect(screen.getByLabelText('Companion video path')).toBeInTheDocument()
    expect(screen.queryByLabelText('Companion audio path')).toBeNull()
  })

  it('offers an image interface no companion path', () => {
    render(
      <Harness
        start={() => ({ ...videoTask(), capability: 'image.generate' })}
      />
    )
    expect(screen.queryByLabelText('Companion video path')).toBeNull()
    expect(screen.queryByLabelText('Companion audio path')).toBeNull()
  })
})
