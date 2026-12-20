import { describe, expect, it } from 'vitest'

import {
  blankChannelDraft,
  buildContract,
  buildProfile,
  withChatStreaming,
  channelIssues,
  movePollTaskId,
  type ChannelDraft,
} from '../catalog-channel-draft'
import {
  assetRequest,
  pollRequest,
  readResponseSample,
  sampleResponse,
} from '../catalog-channel-response'

function videoTask(): ChannelDraft {
  const draft = blankChannelDraft('video.generate')
  draft.submit.path = '/v1/videos'
  draft.poll = {
    method: 'GET',
    path: '/v1/videos/{taskId}',
    taskIdIn: 'path',
    taskIdName: '',
  }
  draft.taskIdPath = 'data.id'
  draft.statusPath = 'data.status'
  draft.states = {
    pending: 'queued',
    running: 'running',
    succeeded: 'done',
    failed: 'failed',
  }
  draft.outputPaths = 'data.video_url'
  draft.errorPaths = 'error.message'
  return draft
}

const profileOf = (draft: ChannelDraft) => buildProfile(draft, null, 'x')

describe('answers of a task', () => {
  it('reads only the task ID from the submit answer, from its own path when it has one', () => {
    const draft = videoTask()
    draft.submitTaskId = 'id'
    const submit = sampleResponse(draft, 'submit', 'boom')
    expect(JSON.parse(submit.text)).toEqual({ id: 'task_123' })
    expect(submit.sources).toEqual([
      { what: 'taskId', path: 'id', fromSubmit: true },
    ])
    const done = sampleResponse(draft, 'succeeded', 'boom')
    expect(JSON.parse(done.text)).toEqual({
      data: {
        id: 'task_123',
        status: 'done',
        video_url: 'https://example.com/out.mp4',
      },
    })
    expect(done.sources.map((source) => source.what)).toEqual([
      'taskId',
      'status',
      'result',
    ])
  })

  it('marks paths that read nothing and a status that matches no state value', () => {
    const readings = readResponseSample(
      profileOf(videoTask()),
      '{"data":{"id":"t1","status":"processing"}}',
      'query'
    )
    expect(readings.map(({ what, bad }) => [what, bad])).toEqual([
      ['status', true],
      ['result', true],
      ['error', true],
    ])
    expect(readings[0].state).toBeNull()
    expect(readings[1].tried).toEqual(['data.video_url'])
    expect(() =>
      readResponseSample(profileOf(videoTask()), '{', 'query')
    ).toThrow(SyntaxError)
  })

  // hfsyapi.video: the submit answer holds the ID at /id, the query answer at /data/id.
  // The executor keeps a sync answer without a task ID as null and records a status that matches no state.
  it('does not mark a sync answer without a task ID or with an unknown status', () => {
    const sync = profileOf({
      ...videoTask(),
      workflow: 'sync',
      poll: { method: 'GET', path: '', taskIdIn: 'path', taskIdName: '' },
    })
    const readings = readResponseSample(
      sync,
      '{"data":{"status":"processing","video_url":"https://example.com/a.mp4"}}',
      'query'
    )
    expect(
      readings
        .filter(({ what }) => what !== 'error')
        .map(({ what, bad }) => [what, bad])
    ).toEqual([
      ['taskId', false],
      ['status', false],
      ['result', false],
    ])
    expect(readings[1].state).toBeNull()
  })

  it('reads the task ID of a submit answer only, by the submit mapping', () => {
    const draft = videoTask()
    draft.submitTaskId = 'id'
    expect(
      readResponseSample(profileOf(draft), '{"id":"task-123"}', 'submit')
    ).toEqual([
      {
        what: 'taskId',
        found: ['task-123'],
        path: 'id',
        tried: ['id'],
        bad: false,
      },
    ])
    const query = readResponseSample(
      profileOf(draft),
      '{"data":{"id":"task-123","status":"running"}}',
      'query'
    )
    expect(query.map(({ what }) => what)).toEqual(['status', 'result', 'error'])
    expect(query[0]).toMatchObject({ state: 'running', bad: false })
  })

  it('reads result paths in lists as a real call does, and names a path it refuses', () => {
    const pasted = '{"data":[{"url":"a"},{"url":"b"}],"id":7}'
    const result = (outputPaths: string) => {
      const draft = videoTask()
      draft.outputPaths = outputPaths
      return readResponseSample(profileOf(draft), pasted, 'query').find(
        (reading) => reading.what === 'result'
      )
    }
    expect(result('data.url')).toMatchObject({ found: [], bad: true })
    expect(result('data[].url')).toMatchObject({
      found: ['a', 'b'],
      bad: false,
    })
    expect(result('data[1].url')).toMatchObject({ found: ['b'], bad: false })
    expect(result('data[x].url')).toMatchObject({
      refusedPath: 'data[x].url',
      bad: true,
    })
    const failed = videoTask()
    failed.errorPaths = 'error.message, error'
    expect(
      readResponseSample(
        profileOf(failed),
        '{"error":"prompt rejected"}',
        'query'
      ).at(-1)
    ).toMatchObject({ found: ['prompt rejected'], path: 'error', bad: false })
    const draft = videoTask()
    draft.taskIdPath = 'id'
    expect(
      readResponseSample(profileOf(draft), pasted, 'submit')[0]
    ).toMatchObject({
      what: 'taskId',
      found: [7],
      bad: true,
    })
  })
})

// SEED-AUDIO-002: a path may select a list item by a field, and the example holds an item that matches.
describe('an answer read through a list item filter', () => {
  it('writes the item with its field, and reads it back as a real call does', () => {
    const draft = videoTask()
    draft.outputPaths = 'data.outputs[kind=audio].url'
    const done = sampleResponse(draft, 'succeeded', 'boom')
    expect(JSON.parse(done.text).data.outputs).toEqual([
      { kind: 'audio', url: 'https://example.com/out.mp4' },
    ])
    expect(
      readResponseSample(profileOf(draft), done.text, 'query').find(
        (reading) => reading.what === 'result'
      )
    ).toMatchObject({ found: ['https://example.com/out.mp4'], bad: false })
    // A filter value may hold a dot; the path still splits at the dots outside brackets.
    draft.outputPaths = 'data.outputs[kind=audio.v1].url'
    expect(
      JSON.parse(sampleResponse(draft, 'succeeded', 'boom').text).data.outputs
    ).toEqual([{ kind: 'audio.v1', url: 'https://example.com/out.mp4' }])
  })
})

// SEED-AUDIO-002: a separation settles by the seconds the upstream billed.
describe('the billed seconds of a separation', () => {
  it('puts a number at the first path of a success answer and reads it back as a real call does', () => {
    const draft = videoTask()
    draft.billedSecondsPaths = 'data.billing_seconds, usage.seconds'
    const done = sampleResponse(draft, 'succeeded', 'boom')
    expect(JSON.parse(done.text).data.billing_seconds).toBe(12.3)
    expect(done.sources).toContainEqual({
      what: 'billedSeconds',
      path: 'data.billing_seconds',
    })
    expect(done.alsoRead).toContainEqual({
      what: 'billedSeconds',
      values: 'usage.seconds',
    })
    expect(
      JSON.parse(sampleResponse(draft, 'running', 'boom').text).data
        .billing_seconds
    ).toBeUndefined()
    const read = (text: string) =>
      readResponseSample(profileOf(draft), text, 'query').find(
        (reading) => reading.what === 'billedSeconds'
      )
    expect(read(done.text)).toMatchObject({
      found: [12.3],
      path: 'data.billing_seconds',
      bad: false,
    })
    // Text is not a number of seconds, so a real call settles by none.
    expect(
      read('{"data":{"status":"done","billing_seconds":"12.3"}}')
    ).toMatchObject({
      found: [],
      tried: ['data.billing_seconds', 'usage.seconds'],
      bad: true,
    })
    draft.billedSecondsPaths = '$.seconds'
    expect(read('{"seconds":3}')).toMatchObject({
      found: [],
      refusedPath: '$.seconds',
    })
  })

  it('reads no billed seconds when the Profile declares no path', () => {
    const draft = videoTask()
    const done = sampleResponse(draft, 'succeeded', 'boom')
    expect(
      readResponseSample(profileOf(draft), done.text, 'query').some(
        (reading) => reading.what === 'billedSeconds'
      )
    ).toBe(false)
  })
})

describe('the poll request', () => {
  it('moves the task ID between the path and a query parameter', () => {
    const draft = videoTask()
    const query = movePollTaskId(draft.poll, 'query')
    expect(query).toMatchObject({
      path: '/v1/videos',
      taskIdName: 'taskId',
      taskIdIn: 'query',
    })
    expect(pollRequest({ ...draft, poll: query })).toMatchObject({
      path: '/v1/videos',
      taskIdName: 'taskId',
      submitIdPath: 'data.id',
    })
    expect(movePollTaskId(query, 'path')).toMatchObject({
      path: '/v1/videos/{taskId}',
    })
  })

  it('reports a task ID placeholder left in the path of a query parameter', () => {
    const draft = videoTask()
    draft.poll = { ...draft.poll, taskIdIn: 'query', taskIdName: 'id' }
    expect(pollRequest(draft)).toEqual({
      issue: 'placeholderInPath',
      placeholder: '{taskId}',
      taskIdIn: 'query',
    })
    expect(
      channelIssues(draft).find((issue) => issue.path === 'poll.path')?.values
    ).toEqual({
      placeholder: '{taskId}',
    })
  })
})

describe('the upload request', () => {
  it('renders the upload body and the status check of one sample material', () => {
    const draft = videoTask()
    draft.workflow = 'asset-async'
    draft.media.image = 'provider-asset'
    draft.prepareAsset = {
      method: 'POST',
      path: '/v1/assets',
      format: 'application/json',
    }
    draft.pollAsset = { method: 'GET', path: '/v1/assets/{assetId}' }
    draft.asset.image = {
      ...draft.asset.image,
      body: '{"url":{"$ref":"request.mediaPublicUrl"},"type":{"$ref":"request.mediaAssetType"}}',
      remoteIdPaths: 'id',
      readyValues: 'Active',
    }
    const request = assetRequest(draft)
    if (request.issue) throw new Error(request.issue)
    expect(JSON.parse('text' in request.body ? request.body.text : '')).toEqual(
      {
        url: 'https://media.preview.example/inputs/image-reference-1.png',
        type: 'Image',
      }
    )
    expect(request.poll).toMatchObject({
      path: '/v1/assets/remote-image-reference-1.png',
      idPath: 'id',
      readyValues: ['Active'],
    })
    const answer = sampleResponse(draft, 'asset', 'boom')
    expect(JSON.parse(answer.text)).toEqual({
      id: 'remote-image-reference-1.png',
    })
  })
  // RunningHub queries with POST {"taskId": …} (DEPTH-VIDEO-001).
  it('sends the task ID in a body field and writes it as pollBody', () => {
    const draft = videoTask()
    draft.poll = {
      ...movePollTaskId(draft.poll, 'body'),
      method: 'POST',
    }
    expect(draft.poll).toMatchObject({
      path: '/v1/videos',
      taskIdIn: 'body',
      taskIdName: 'taskId',
    })
    expect(pollRequest(draft)).toMatchObject({
      method: 'POST',
      path: '/v1/videos',
      taskIdIn: 'body',
      taskIdName: 'taskId',
    })
    expect(channelIssues(draft)).toEqual([])
    const request = (
      profileOf(draft).advanced as { request: Record<string, unknown> }
    ).request
    expect(request.pollBody).toEqual({ taskId: { $ref: 'request.taskId' } })
    expect(request).not.toHaveProperty('pollQuery')
  })

  it('keeps the other pollBody entries and moves only the task ID', () => {
    const draft = videoTask()
    draft.poll = {
      method: 'POST',
      path: '/v1/videos',
      taskIdIn: 'body',
      taskIdName: 'taskId',
    }
    const base = buildProfile(draft, null, 'x')
    const request = (base.advanced as { request: Record<string, unknown> })
      .request
    request.pollBody = { ...(request.pollBody as object), scope: 'all' }
    draft.poll = { ...draft.poll, taskIdIn: 'query', taskIdName: 'id' }
    const moved = (
      buildProfile(draft, base, 'x').advanced as {
        request: Record<string, unknown>
      }
    ).request
    expect(moved.pollBody).toEqual({ scope: 'all' })
    expect(moved.pollQuery).toEqual({ id: { $ref: 'request.taskId' } })
  })

  it('refuses a body task ID with GET, a missing field or a field in use', () => {
    const draft = videoTask()
    draft.poll = {
      method: 'GET',
      path: '/v1/videos/{taskId}',
      taskIdIn: 'body',
      taskIdName: 'scope',
    }
    const base = {
      advanced: { request: { pollBody: { scope: 'all' } } },
    }
    expect(
      channelIssues(draft, base)
        .filter((issue) => issue.path.startsWith('poll.'))
        .map((issue) => issue.key)
    ).toEqual([
      'A query that sends a body cannot use GET; choose POST',
      'The task ID goes in the request body; remove {{placeholder}} from the path',
      'Body field {{name}} is used for something else; choose another name',
    ])
    // A body field is one key of the JSON body: a dot is not a level there.
    draft.poll = {
      ...draft.poll,
      method: 'POST',
      path: '/v1/videos',
      taskIdName: 'data.taskId',
    }
    expect(
      channelIssues(draft).filter((issue) => issue.path.startsWith('poll.'))
    ).toEqual([
      {
        path: 'poll.taskIdName',
        key: 'Enter the body field that carries the task ID',
      },
    ])
    draft.poll = { ...draft.poll, taskIdName: '' }
    expect(
      channelIssues(draft).filter((issue) => issue.path.startsWith('poll.'))
    ).toEqual([
      {
        path: 'poll.taskIdName',
        key: 'Enter the body field that carries the task ID',
      },
    ])
  })
})

// RunningHub refuses a submission with HTTP 200 and {"code":301,"data":null} (DEPTH-VIDEO-001).
describe('the refusal code', () => {
  const response = (draft: ChannelDraft) =>
    (profileOf(draft).advanced as { response: Record<string, unknown> })
      .response
  const codeIssues = (draft: ChannelDraft) =>
    channelIssues(draft).filter((issue) =>
      ['refusalCodePath', 'successCodes'].includes(issue.path)
    )

  it('writes advanced.response.businessCode with numeric codes as numbers', () => {
    const draft = {
      ...videoTask(),
      refusalCodePath: 'code',
      successCodes: '0, OK',
    }
    expect(response(draft).businessCode).toEqual({
      path: '/code',
      success: [0, 'OK'],
    })
    expect(codeIssues(draft)).toEqual([])
    expect(response(videoTask())).not.toHaveProperty('businessCode')
  })

  it('keeps the type the base gives a code, so an unchanged Channel saves the same', () => {
    const base = profileOf({
      ...videoTask(),
      refusalCodePath: 'code',
      successCodes: '1',
    })
    ;(
      (base.advanced as { response: Record<string, unknown> }).response
        .businessCode as { success: unknown[] }
    ).success = ['0']
    const draft = {
      ...videoTask(),
      refusalCodePath: 'code',
      successCodes: '0, 2',
    }
    expect(
      (
        buildProfile(draft, base, 'x').advanced as {
          response: Record<string, unknown>
        }
      ).response.businessCode
    ).toEqual({ path: '/code', success: ['0', 2] })
  })

  it('keeps a code that is not a plain integer as text', () => {
    const draft = {
      ...videoTask(),
      refusalCodePath: 'code',
      successCodes: '0000, 007, -0, -1',
    }
    expect(response(draft).businessCode).toEqual({
      path: '/code',
      success: ['0000', '007', '-0', -1],
    })
  })

  it('asks for both halves and refuses a code listed twice', () => {
    expect(codeIssues({ ...videoTask(), refusalCodePath: 'code' })).toEqual([
      { path: 'successCodes', key: 'Enter the codes of an accepted request' },
    ])
    expect(codeIssues({ ...videoTask(), successCodes: '0' })).toEqual([
      {
        path: 'refusalCodePath',
        key: 'Enter where the upstream puts the code',
      },
    ])
    expect(
      codeIssues({
        ...videoTask(),
        refusalCodePath: 'code',
        successCodes: '0, 0',
      })
    ).toEqual([
      {
        path: 'successCodes',
        key: 'List each code once',
      },
    ])
  })
})

// The query contract follows the place of the task ID, as the submit contract follows its rows (DEPTH-VIDEO-001).
describe('the query contract', () => {
  type Contract = {
    paths: Record<
      string,
      Record<
        string,
        {
          requestBody?: {
            content: Record<string, { schema: Record<string, unknown> }>
          }
        }
      >
    >
  }
  const queryBody = (contract: unknown) =>
    (contract as Contract).paths['/v1/videos/query']?.post?.requestBody
      ?.content['application/json']?.schema
  const bodyTask = (name: string) => {
    const draft = videoTask()
    draft.poll = {
      method: 'POST',
      path: '/v1/videos/query',
      taskIdIn: 'body',
      taskIdName: name,
    }
    return draft
  }

  it('writes the body field a new interface sends the task ID in', () => {
    expect(
      queryBody(buildContract(bodyTask('taskId'), null, null, 'x', 'x'))
    ).toEqual({
      additionalProperties: false,
      type: 'object',
      properties: { taskId: { type: 'string', minLength: 1 } },
      required: ['taskId'],
    })
  })

  // The base's other pollBody entries stay in the Profile, so the contract keeps a body for them (review round 4).
  it('keeps a body for the other pollBody entries when the task ID leaves it, and its field definitions', () => {
    const before = bodyTask('taskId')
    const base = buildProfile(before, null, 'x')
    const request = (
      base.advanced as { request: { pollBody?: Record<string, unknown> } }
    ).request
    request.pollBody = { ...request.pollBody, apiVersion: '2' }
    const contract = buildContract(
      before,
      null,
      null,
      'x',
      'x'
    ) as unknown as Contract
    const properties = queryBody(contract)?.properties as Record<
      string,
      unknown
    >
    properties.apiVersion = { type: 'string' }
    properties.taskId = { type: 'string', minLength: 1, maxLength: 64 }
    const moved = {
      ...before,
      poll: {
        ...before.poll,
        taskIdIn: 'path' as const,
        path: '/v1/videos/query/{taskId}',
        taskIdName: '',
      },
    }
    const movedContract = buildContract(
      moved,
      contract as never,
      base,
      'x',
      'x'
    ) as unknown as Contract
    expect(
      movedContract.paths['/v1/videos/query/{taskId}']?.post?.requestBody
        ?.content['application/json']?.schema
    ).toMatchObject({
      properties: { apiVersion: { type: 'string' } },
      required: [],
    })
    expect(
      (
        buildProfile(moved, base, 'x').advanced as {
          request: Record<string, unknown>
        }
      ).request.pollBody
    ).toEqual({ apiVersion: '2' })
    // A body still goes out, so GET is refused.
    expect(
      channelIssues(
        { ...moved, poll: { ...moved.poll, method: 'GET' } },
        base
      ).map((issue) => issue.key)
    ).toContain('A query that sends a body cannot use GET; choose POST')
    // Only the path changes: the task ID field keeps the constraints the base gave it.
    const pathOnly = {
      ...before,
      poll: { ...before.poll, path: '/v2/videos/query' },
    }
    const kept = buildContract(
      pathOnly,
      contract as never,
      base,
      'x',
      'x'
    ) as unknown as Contract
    expect(
      kept.paths['/v2/videos/query']?.post?.requestBody?.content[
        'application/json'
      ]?.schema.properties
    ).toMatchObject({ taskId: { maxLength: 64 } })
  })

  it('renames the field, keeps the other body fields, and drops the body when the task ID leaves it', () => {
    const before = bodyTask('taskId')
    const profile = buildProfile(before, null, 'x')
    const contract = buildContract(
      before,
      null,
      null,
      'x',
      'x'
    ) as unknown as Contract
    const properties = queryBody(contract)?.properties as Record<
      string,
      unknown
    >
    properties.scope = { type: 'string' }
    const renamed = queryBody(
      buildContract(bodyTask('task_id'), contract as never, profile, 'x', 'x')
    )
    expect(renamed).toMatchObject({
      properties: {
        scope: { type: 'string' },
        task_id: { type: 'string', minLength: 1 },
      },
      required: ['task_id'],
    })
    expect(renamed?.properties).not.toHaveProperty('taskId')
    const query = {
      ...before,
      poll: { ...before.poll, taskIdIn: 'query' as const, taskIdName: 'id' },
    }
    expect(
      queryBody(buildContract(query, contract as never, profile, 'x', 'x'))
    ).toBeUndefined()
  })
})

describe('the refusal code of a streamed chat answer', () => {
  it('is cleared when streaming turns on, since a streamed answer is never read as one JSON answer', () => {
    const draft = {
      ...blankChannelDraft('chat.generate'),
      refusalCodePath: 'code',
      successCodes: '0',
    }
    expect(withChatStreaming(draft, true)).toMatchObject({
      refusalCodePath: '',
      successCodes: '',
    })
    expect(withChatStreaming(draft, false)).not.toHaveProperty(
      'refusalCodePath'
    )
  })

  it('says which success code rule failed', () => {
    const many = {
      ...videoTask(),
      refusalCodePath: 'code',
      successCodes: Array.from({ length: 21 }, (_, index) =>
        String(index)
      ).join(', '),
    }
    expect(
      channelIssues(many)
        .filter((issue) => issue.path === 'successCodes')
        .map((issue) => issue.key)
    ).toEqual(['List 1 to 20 success codes'])
  })
})

// The pasted-answer check reads a refusing business code first, as the Executor does (review round 5).
describe('a pasted answer with a refusal code', () => {
  const profile = () =>
    profileOf({ ...videoTask(), refusalCodePath: 'code', successCodes: '0' })

  it('reports the refusal instead of the task ID it would otherwise read', () => {
    expect(
      readResponseSample(
        profile(),
        '{"code":301,"msg":"busy","data":{"id":"x"}}',
        'submit'
      )
    ).toEqual([
      {
        what: 'refusal',
        found: ['301'],
        path: 'code',
        tried: [],
        bad: true,
        refusedAt: 'submit',
      },
    ])
  })

  it('reads an accepted answer as before', () => {
    expect(
      readResponseSample(profile(), '{"code":0,"data":{"id":"x"}}', 'submit')
    ).toMatchObject([{ what: 'taskId', found: ['x'], bad: false }])
  })

  // A sync interface answers its submission once: a refusal there fails the task, or is retried (retry review round 5).
  it('reads a refusal in the only answer of a sync interface as a refused submission', () => {
    const sync = profileOf({
      ...videoTask(),
      workflow: 'sync',
      refusalCodePath: 'code',
      successCodes: '0',
      retryTimes: '1',
      retryDelaySeconds: '5',
      retryCodes: '421',
    })
    expect(readResponseSample(sync, '{"code":421}', 'query')[0]).toMatchObject({
      refusedAt: 'submit',
      retry: { times: 1, seconds: 5 },
    })
  })

  // A submission the Profile retries is sent again before it fails, so the check says so (retry review round 3).
  it('says a refused submission is sent again when the retry names its code, and only then', () => {
    const retrying = (codes: string) =>
      profileOf({
        ...videoTask(),
        refusalCodePath: 'code',
        successCodes: '0',
        retryTimes: '2',
        retryDelaySeconds: '5',
        retryCodes: codes,
      })
    const refusal = '{"code":421,"msg":"queue is full"}'
    expect(readResponseSample(retrying('421'), refusal, 'submit')).toEqual([
      {
        what: 'refusal',
        found: ['421'],
        path: 'code',
        tried: [],
        bad: true,
        refusedAt: 'submit',
        retry: { times: 2, seconds: 5 },
      },
    ])
    expect(
      readResponseSample(retrying('503'), refusal, 'submit')[0]
    ).not.toHaveProperty('retry')
    expect(
      readResponseSample(retrying('421'), refusal, 'query')[0]
    ).not.toHaveProperty('retry')
    // A refusal that names the task at the Profile's task ID path may have created it, so it is not sent again.
    expect(
      readResponseSample(
        retrying('421'),
        '{"code":421,"data":{"id":"t-1"}}',
        'submit'
      )[0]
    ).not.toHaveProperty('retry')
  })
})
