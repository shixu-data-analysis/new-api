import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import {
  parseRows,
  buildContract,
  buildProfile,
  channelDraftFrom,
  channelIssues,
  unsupportedProfileFields,
  blankChannelDraft,
  pathToPointer,
  pointerToPath,
  isModeView,
} from '../catalog-channel-draft'
import {
  editMaterials,
  materialIssues,
  materialsOf,
  withMeasuredAccepts,
  type SendStyle,
} from '../catalog-channel-materials'
import { catalogChannel } from './catalog-fixtures'

const catalogRoot = path.resolve(process.cwd(), '../../pixmiao-catalog')

describe('Channel form', () => {
  it('keeps the reasoning levels of a Channel the assistant can talk through, and only valid ones', () => {
    const chat = {
      ...blankChannelDraft('chat.generate'),
      reasoningLevels:
        '{ "low": { "reasoning_effort": "low" }, "thinking": {} }',
    }
    const request = (draft: typeof chat) =>
      (
        buildProfile(draft, null, 'test').advanced as {
          request?: { reasoningLevels?: unknown }
        }
      ).request
    expect(request(chat)?.reasoningLevels).toEqual({
      low: { reasoning_effort: 'low' },
      thinking: {},
    })
    expect(
      channelIssues(chat).some((issue) => issue.path === 'reasoningLevels')
    ).toBe(false)
    const building = {
      ...chat,
      reasoningLevels: '{ "low": { "max_tokens": 10 } }',
    }
    expect(
      channelIssues(building).find((issue) => issue.path === 'reasoningLevels')
        ?.key
    ).toBe('The level {{level}} cannot set {{fields}}, which Cloud builds')
    expect(request(building)?.reasoningLevels).toBeUndefined()
    // A Channel that is not streamed cannot serve the assistant, so it keeps no levels.
    expect(
      request({ ...chat, streaming: false })?.reasoningLevels
    ).toBeUndefined()
  })

  // TEXT-IMAGE-INPUT-001: a chat channel that sends images writes their references, as image and video ones do.
  it('keeps the prompt reference format on a chat channel', () => {
    const draft = {
      ...blankChannelDraft('chat.generate'),
      promptImage: '参考图片{n}',
    }
    const request = (
      buildProfile(draft, null, 'x').advanced as {
        request: { promptReferenceFormat?: unknown }
      }
    ).request
    expect(request.promptReferenceFormat).toEqual({
      image: '参考图片{n}',
      video: '@视频{n}',
      audio: '@音频{n}',
    })
  })

  it('converts dotted paths to pointers and back', () => {
    expect(pathToPointer('data.id')).toBe('/data/id')
    expect(pathToPointer('/data/id')).toBe('/data/id')
    expect(pathToPointer('data[].url')).toBe('/data/0/url')
    expect(pointerToPath('/data/0/url')).toBe('data[0].url')
  })

  it('reports a state value with a space or in two groups, as Cloud does', () => {
    const draft = blankChannelDraft('video.generate')
    draft.submit.path = '/v1/videos'
    draft.poll.path = '/v1/videos/{id}'
    draft.taskIdPath = 'id'
    draft.statusPath = 'status'
    draft.states = {
      pending: 'queued pending',
      running: 'run',
      succeeded: 'done',
      failed: 'done',
    }
    const keys = channelIssues(draft).map((issue) => issue.key)
    expect(keys).toContain('A state value cannot contain a space: {{value}}')
    expect(keys).toContain('A state value cannot be in two groups: {{value}}')
  })

  it('refuses a field that reads an address when images are not delivered as addresses', () => {
    const draft = blankChannelDraft('image.generate')
    draft.workflow = 'sync'
    draft.submit.path = '/v1/images'
    draft.media.image = 'base64'
    draft.rows.push({ field: 'image', source: 'images', transform: '' })
    expect(channelIssues(draft).map((issue) => issue.key)).toContain(
      'Field {{field}} reads an address, but images are not delivered as addresses'
    )
  })

  // A path the Executor cannot read would read nothing at run time (SEED-AUDIO-002).
  it('names the response path a real call cannot read, in the field that lists it', () => {
    const draft = blankChannelDraft('audio.generate')
    draft.workflow = 'sync'
    draft.submit.path = '/v1/audio'
    draft.outputPaths = 'artifacts[type=audio].url'
    draft.errorPaths = 'error.message, data..message'
    draft.billedSecondsPaths = '$.billing_seconds'
    const issues = channelIssues(draft).filter((issue) =>
      ['outputPaths', 'errorPaths', 'billedSecondsPaths'].includes(issue.path)
    )
    expect(issues).toEqual([
      {
        path: 'errorPaths',
        key: 'A real call cannot read this path: {{path}}',
        values: { path: 'data..message' },
      },
      {
        path: 'billedSecondsPaths',
        key: 'A real call cannot read this path: {{path}}',
        values: { path: '$.billing_seconds' },
      },
    ])
    draft.outputPaths = Array.from({ length: 21 }, (_, i) => `d${i}`).join(',')
    expect(
      channelIssues(draft).find((issue) => issue.path === 'outputPaths')
    ).toEqual({ path: 'outputPaths', key: 'List up to 20 paths' })
  })

  // SEED-AUDIO-004: one subtitle path each; the source subtitles need the result's own.
  it('refuses source subtitles without result subtitles, and a subtitle path a real call cannot read', () => {
    const draft = blankChannelDraft('video.generate')
    draft.workflow = 'sync'
    draft.submit.path = '/v1/dub'
    draft.outputPaths = 'artifacts[type=video].url'
    const subtitleIssues = () =>
      channelIssues(draft).filter((issue) =>
        ['subtitleOutputPath', 'subtitleSourcePath'].includes(issue.path)
      )
    draft.subtitleSourcePath = 'artifacts[key=subtitles-1].url'
    expect(subtitleIssues()).toEqual([
      { path: 'subtitleOutputPath', key: 'Fill in this field' },
    ])
    draft.subtitleOutputPath = 'artifacts[key=subtitles-0].url'
    expect(subtitleIssues()).toEqual([])
    draft.subtitleSourcePath = '$.subtitles'
    expect(subtitleIssues()).toEqual([
      {
        path: 'subtitleSourcePath',
        key: 'A real call cannot read this path: {{path}}',
        values: { path: '$.subtitles' },
      },
    ])
  })

  // SEED-AUDIO-005: the companion path is read like the result paths.
  it('refuses a companion path a real call cannot read', () => {
    const draft = blankChannelDraft('audio.generate')
    draft.workflow = 'sync'
    draft.submit.path = '/v1/audio'
    draft.outputPaths = 'artifacts[type=audio].url'
    const companionIssues = () =>
      channelIssues(draft).filter((issue) => issue.path === 'companionPath')
    draft.companionPath = 'artifacts[type=video].url'
    expect(companionIssues()).toEqual([])
    draft.companionPath = '$.video'
    expect(companionIssues()).toEqual([
      {
        path: 'companionPath',
        key: 'A real call cannot read this path: {{path}}',
        values: { path: '$.video' },
      },
    ])
  })

  it('changes only the operation the form changed, and keeps what the form cannot show', () => {
    const contract = {
      openapi: '3.1.0',
      info: { title: 'x', version: '1.0.0' },
      paths: {
        '/submit': {
          post: {
            operationId: 'submit',
            requestBody: {
              required: true,
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/Body' },
                },
              },
            },
            responses: { 200: { description: 'OK' } },
          },
        },
        '/tasks/{id}': {
          get: {
            operationId: 'poll',
            parameters: [
              {
                name: 'id',
                in: 'path',
                required: true,
                schema: { type: 'string', maxLength: 64 },
              },
            ],
            responses: { 200: { description: 'OK' } },
          },
        },
      },
      components: {
        schemas: {
          Body: {
            type: 'object',
            properties: {
              model: { type: 'string' },
              prompt: { type: 'string' },
            },
            required: ['model'],
          },
        },
      },
    }
    const profile = {
      id: 'x.y',
      kind: 'image.generate',
      workflow: 'async',
      operations: { submit: 'submit', poll: 'poll' },
      advanced: {
        request: {
          body: {
            model: { $ref: 'model.upstreamId' },
            prompt: { $ref: 'request.prompt' },
          },
        },
      },
    }
    const draft = channelDraftFrom(profile, contract)
    draft.poll.path = '/v2/tasks/{id}'
    const built = buildContract(
      draft,
      contract,
      profile,
      'x',
      'x'
    ) as unknown as {
      paths: Record<
        string,
        { get: { parameters: Array<{ schema: { maxLength: number } }> } }
      >
    }
    expect(built.paths['/submit']).toEqual(contract.paths['/submit'])
    expect(built.paths['/tasks/{id}']).toBeUndefined()
    expect(
      built.paths['/v2/tasks/{id}'].get.parameters[0].schema.maxLength
    ).toBe(64)
  })

  it('keeps the model field definition when the submit request moves', () => {
    const model = { type: 'string', minLength: 1 }
    const contract = {
      openapi: '3.1.0',
      info: { title: 'x', version: '1.0.0' },
      paths: {
        '/v1/videos': {
          post: {
            operationId: 'submit',
            requestBody: {
              required: true,
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: { model, prompt: { type: 'string' } },
                  },
                },
              },
            },
            responses: { 200: { description: 'OK' } },
          },
        },
      },
    }
    const profile = {
      id: 'x.y',
      kind: 'chat.generate',
      workflow: 'sync',
      operations: { submit: 'submit' },
      advanced: {
        request: {
          body: {
            model: { $ref: 'model.upstreamId' },
            prompt: { $ref: 'request.prompt' },
          },
        },
      },
    }
    const draft = channelDraftFrom(profile, contract)
    draft.submit.path = '/v2/videos'
    const built = buildContract(draft, contract, profile, 'x', 'x') as {
      paths: Record<string, Record<string, Record<string, unknown>>>
    }
    const body = built.paths['/v2/videos'].post.requestBody as {
      content: Record<string, { schema: { properties: { model: unknown } } }>
    }
    expect(body.content['application/json'].schema.properties.model).toEqual(
      model
    )
  })

  it('recognises a template whatever order its keys are stored in', () => {
    const stored = {
      $call: undefined,
      args: [
        {
          $map: {
            as: 'item',
            from: { $ref: 'media.audios' },
            template: { $ref: 'item.url' },
          },
        },
      ],
    } as Record<string, unknown>
    delete stored.$call
    stored.$call = 'omitEmpty'
    expect(parseRows({ audios: stored }, null, {}).rows[0]).toMatchObject({
      field: 'audios',
      source: 'audios',
    })
  })

  it('keeps one set of operation IDs when a Channel is copied', () => {
    const contract = {
      openapi: '3.1.0',
      info: { title: 'x', version: '1.0.0' },
      paths: {
        '/submit': {
          post: {
            operationId: 'sourceSubmit',
            responses: { 200: { description: 'OK' } },
          },
        },
      },
    }
    const profile = {
      id: 'x.y',
      kind: 'chat.generate',
      workflow: 'sync',
      operations: { submit: 'sourceSubmit' },
      advanced: { request: { body: { model: { $ref: 'model.upstreamId' } } } },
    }
    const draft = channelDraftFrom(profile, contract)
    const built = buildContract(draft, contract, profile, 'copy', 'copy')
    expect(
      buildProfile(draft, { ...profile, id: undefined }, 'copy').operations
    ).toEqual(profile.operations)
    expect(built).toEqual(contract)
  })

  it('points a file upload without a file form at each material that uses it', () => {
    const draft = blankChannelDraft('video.generate')
    draft.submit.path = '/v1/videos'
    draft.media.image = 'multipart-file'
    draft.media.audio = 'multipart-file'
    const paths = channelIssues(draft)
      .filter((issue) => issue.key.startsWith('With "File upload"'))
      .map((issue) => issue.path)
    expect(paths).toEqual(['media.image', 'media.audio'])
  })

  it('does not take the {model} placeholder for the task ID, and keeps a query name in use', () => {
    const draft = blankChannelDraft('video.generate')
    draft.poll.path = '/v1/{model}/tasks'
    expect(channelIssues(draft).map((issue) => issue.path)).toContain(
      'poll.path'
    )
    draft.poll = {
      ...draft.poll,
      path: '/v1/tasks',
      taskIdIn: 'query',
      taskIdName: 'mode',
    }
    const base = { advanced: { request: { pollQuery: { mode: 'fast' } } } }
    expect(channelIssues(draft, base).map((issue) => issue.key)).toContain(
      'Query parameter {{name}} is used for something else; choose another name'
    )
  })

  it('flags profile fields the form has no control for', () => {
    expect(
      unsupportedProfileFields({
        id: 'x',
        advanced: {
          request: {
            body: {},
            collapsePromptWhitespace: true,
            submitRetry: {
              maxRetries: 1,
              delayMs: 5000,
              when: { anyBusinessCode: true },
            },
          },
          media: { image: { delivery: 'url', maxFileSizeBytes: 1 } },
        },
      })
    ).toEqual([
      'advanced.request.collapsePromptWhitespace',
      'advanced.media.image.maxFileSizeBytes',
    ])
    expect(unsupportedProfileFields(null)).toEqual([])
  })

  it('reads a task ID in pollBody as the body place and edits it in the form', () => {
    const contract = {
      openapi: '3.1.0',
      paths: {
        '/submit': { post: { operationId: 'submit' } },
        '/query': { post: { operationId: 'poll' } },
      },
    }
    const profile = {
      id: 'x.y',
      kind: 'video.generate',
      workflow: 'async',
      operations: { submit: 'submit', poll: 'poll' },
      advanced: {
        request: {
          body: {},
          pollBody: { taskId: { $ref: 'request.taskId' } },
        },
        response: { businessCode: { path: '/code', success: [0] } },
      },
    }
    expect(unsupportedProfileFields(profile)).toEqual([])
    expect(channelDraftFrom(profile, contract)).toMatchObject({
      refusalCodePath: 'code',
      successCodes: '0',
    })
    expect(channelDraftFrom(profile, contract).poll).toMatchObject({
      method: 'POST',
      path: '/query',
      taskIdIn: 'body',
      taskIdName: 'taskId',
    })
  })

  it('sends the count in a lower field, as the official group image request does', () => {
    const draft = blankChannelDraft('image.generate')
    draft.workflow = 'sync'
    draft.submit.path = '/v1/images'
    draft.rows = [
      { field: 'model', source: 'upstreamId', transform: '' },
      {
        field: 'sequential_image_generation',
        source: 'fixed',
        transform: '',
        fixed: 'auto',
        fixedType: 'string',
      },
      {
        field: 'sequential_image_generation_options.max_images',
        source: 'batchSize',
        transform: '',
      },
    ]
    const body = JSON.stringify(
      (
        buildProfile(draft, null, 'x').advanced as {
          request: { body: unknown }
        }
      ).request.body
    )
    expect(body).toContain('"sequential_image_generation":"auto"')
    expect(body).toContain(
      '"sequential_image_generation_options":{"max_images":{"$ref":"request.batchSize"}}'
    )
  })

  // Design 7.5.9: every Channel opens without being reported as changed.
  it.skipIf(!existsSync(catalogRoot))(
    'opens every Catalog Channel without changing it',
    () => {
      const read = (file: string) =>
        JSON.parse(readFileSync(path.join(catalogRoot, file), 'utf8'))
      const manifest = read('manifest.json')
      const profiles = (manifest.adapterProfiles as string[]).map(read)
      const contracts = new Map(
        (manifest.openapiContracts as string[]).map((file) => {
          const document = read(file)
          return [
            `${path.basename(file, '.openapi.json')}@${document.info.version}`,
            document,
          ]
        })
      )
      const differences: string[] = []
      for (const profile of profiles) {
        const contract = contracts.get(profile.api) as Record<string, unknown>
        const draft = channelDraftFrom(profile, contract)
        const rebuilt = buildProfile(draft, profile, 'x')
        if (
          JSON.stringify(sorted(rebuilt)) !== JSON.stringify(sorted(profile))
        ) {
          differences.push(`${profile.id} profile`)
        }
        const contractRebuilt = buildContract(
          draft,
          contract,
          profile,
          'x',
          'x'
        )
        if (
          JSON.stringify(sorted(contractRebuilt)) !==
          JSON.stringify(sorted(contract))
        ) {
          differences.push(`${profile.id} contract`)
        }
        for (const issue of [
          ...channelIssues(draft, profile),
          ...materialIssues(draft),
        ]) {
          differences.push(`${profile.id} ${issue.path}: ${issue.key}`)
        }
        // Design D58: switching the send style and back, with nothing edited, changes nothing, also when the two
        // request bodies switch in turn and come back in either order.
        if (!isModeView(draft.capability)) continue
        const opened = withMeasuredAccepts(draft)
        const bodies = draft.images
          ? (['rows', 'imageRows'] as const)
          : (['rows'] as const)
        const home = Object.fromEntries(
          bodies.map((body) => [body, materialsOf(opened, body).mediaStyle()])
        )
        const run = (steps: Array<[(typeof bodies)[number], SendStyle]>) =>
          steps.reduce(
            (current, [body, style]) =>
              editMaterials(current, (x) =>
                materialsOf(x, body).setMediaStyle(style)
              ),
            opened
          )
        const unchanged = JSON.stringify(buildProfile(opened, profile, 'x'))
        for (const style of ['fields', 'list', 'expr'] as const) {
          const trips: Array<Array<[(typeof bodies)[number], SendStyle]>> =
            bodies.map((body) => [
              [body, style],
              [body, home[body]],
            ])
          if (bodies.length === 2) {
            const away = bodies.map(
              (body): [(typeof bodies)[number], SendStyle] => [body, style]
            )
            const back = bodies.map(
              (body): [(typeof bodies)[number], SendStyle] => [body, home[body]]
            )
            trips.push([...away, ...back], [...away, ...[...back].reverse()])
          }
          for (const trip of trips) {
            if (trip.every(([body, next]) => next === home[body])) continue
            if (
              JSON.stringify(buildProfile(run(trip), profile, 'x')) !==
              unchanged
            ) {
              differences.push(
                `${profile.id} ${trip.map(([body, next]) => `${body}→${next}`).join(' ')}`
              )
            }
          }
        }
      }
      expect(differences).toEqual([])
    }
  )

  // An upstream that takes frames in their own fields and numbers only reference media, as MiliAPI Kling
  // (TEMPLATE-MAP-INDEX-001), sets rewriteFramePromptReferences to false.
  it('edits whether frame references go out as written', () => {
    const { profile: video, contract } = catalogChannel('hfsyapi-video')
    const advanced = video.advanced as { request: Record<string, unknown> }
    const profile = {
      ...video,
      advanced: {
        ...advanced,
        request: { ...advanced.request, rewriteFramePromptReferences: false },
      },
    }
    const request = () =>
      (
        buildProfile(draft, profile, 'x').advanced as {
          request: Record<string, unknown>
        }
      ).request
    let draft = channelDraftFrom(profile, contract)
    expect(unsupportedProfileFields(profile)).toEqual([])
    expect(draft.frameReferencesAsWritten).toBe(true)
    expect(request().rewriteFramePromptReferences).toBe(false)
    draft = { ...draft, frameReferencesAsWritten: false }
    expect(request()).not.toHaveProperty('rewriteFramePromptReferences')
    expect(channelDraftFrom(video, contract).frameReferencesAsWritten).toBe(
      false
    )
  })

  // hfsyapi.video maps its result twice; the Executor reads the mapped pointer first.
  it('drops the mapped result pointer once the result paths change, so the paths on the page are the ones read', () => {
    const { profile, contract } = catalogChannel('hfsyapi-video')
    const mapped = (built: Record<string, unknown>) =>
      (built.map as { response: Record<string, unknown> }).response.outputs
    const draft = channelDraftFrom(profile, contract)
    expect(mapped(buildProfile(draft, profile, 'x'))).toEqual([
      '/data/video_url',
    ])
    draft.outputPaths = 'data.result_url'
    const edited = buildProfile(draft, profile, 'x')
    expect(mapped(edited)).toBeUndefined()
    expect(
      (edited.advanced as { response: { outputPaths: string[] } }).response
        .outputPaths
    ).toEqual(['data.result_url'])
  })

  // SEED-AUDIO-002: a separation reads the seconds the upstream billed.
  // The executor reads a sync answer's task ID and status too (987XM audio), so editing such a Channel keeps them.
  it("keeps a sync answer's task ID, status and state values, and the mapping keys the form does not edit", () => {
    const { profile, contract } = catalogChannel('whatstoken-gpt-image')
    expect(profile.workflow).toBe('sync')
    profile.map = {
      response: { taskId: ['/id'], status: ['/status'], usage: '/usage' },
    }
    profile.states = {
      pending: ['queued'],
      running: ['in_progress'],
      succeeded: ['completed'],
      failed: ['failed'],
    }
    const draft = channelDraftFrom(profile, contract)
    const built = buildProfile(draft, profile, 'x')
    expect(built.map).toEqual(profile.map)
    expect(built.states).toEqual(profile.states)
    draft.taskIdPath = 'data.id'
    draft.statusPath = ''
    draft.states = { pending: '', running: '', succeeded: '', failed: '' }
    const edited = buildProfile(draft, profile, 'x')
    expect(edited.map).toEqual({
      response: { taskId: '/data/id', usage: '/usage' },
    })
    expect(edited.states).toBeUndefined()
    const paths = (issues: ReturnType<typeof channelIssues>) =>
      issues.map((issue) => issue.path)
    expect(paths(channelIssues(draft))).not.toContain('statusPath')
  })

  // Cloud takes states only whole (bundle.ts): a sync answer that fills in any of them needs the status and all three groups.
  it('asks a sync answer that fills in some state values for the status path and the other groups', () => {
    const { profile, contract } = catalogChannel('whatstoken-gpt-image')
    const draft = channelDraftFrom(profile, contract)
    draft.states = { ...draft.states, succeeded: 'completed' }
    const issues = channelIssues(draft).map((issue) => issue.path)
    expect(issues).toEqual(
      expect.arrayContaining(['statusPath', 'states.running', 'states.failed'])
    )
    expect(issues).not.toContain('states.succeeded')
    expect(issues).not.toContain('taskIdPath')
  })

  it("leaves a sync Profile's own submit answer mapping as it is", () => {
    const { profile, contract } = catalogChannel('whatstoken-gpt-image')
    profile.map = { submitResponse: { taskId: ['/job/id'] } }
    const built = buildProfile(
      channelDraftFrom(profile, contract),
      profile,
      'x'
    )
    expect(built.map).toEqual(profile.map)
  })

  it('writes no mapping or states for a sync answer that fills in none', () => {
    const { profile, contract } = catalogChannel('whatstoken-gpt-image')
    const built = buildProfile(
      channelDraftFrom(profile, contract),
      profile,
      'x'
    )
    expect(built.map).toBeUndefined()
    expect(built.states).toBeUndefined()
  })

  it('keeps the billed seconds paths and leaves the field out once they are cleared', () => {
    const { profile, contract } = catalogChannel('hfsyapi-video')
    ;(
      profile.advanced as { response: Record<string, unknown> }
    ).response.billedSecondsPaths = ['billing_seconds']
    const billed = (built: Record<string, unknown>) =>
      (built.advanced as { response: Record<string, unknown> }).response
        .billedSecondsPaths
    const draft = channelDraftFrom(profile, contract)
    expect(draft.billedSecondsPaths).toBe('billing_seconds')
    expect(billed(buildProfile(draft, profile, 'x'))).toEqual([
      'billing_seconds',
    ])
    draft.billedSecondsPaths = ' '
    expect(billed(buildProfile(draft, profile, 'x'))).toBeUndefined()
    expect(unsupportedProfileFields(profile)).not.toContain(
      'advanced.response.billedSecondsPaths'
    )
  })

  // SEED-AUDIO-004: the subtitles a dub returns with its result.
  it('keeps the subtitle paths as output then source, and leaves the field out once both are cleared', () => {
    const { profile, contract } = catalogChannel('hfsyapi-video')
    ;(
      profile.advanced as { response: Record<string, unknown> }
    ).response.subtitlePaths = {
      output: 'artifacts[key=subtitles-0].url',
      source: 'artifacts[key=subtitles-1].url',
    }
    const subtitles = (built: Record<string, unknown>) =>
      (built.advanced as { response: Record<string, unknown> }).response
        .subtitlePaths
    const draft = channelDraftFrom(profile, contract)
    expect(draft.subtitleOutputPath).toBe('artifacts[key=subtitles-0].url')
    expect(draft.subtitleSourcePath).toBe('artifacts[key=subtitles-1].url')
    expect(subtitles(buildProfile(draft, profile, 'x'))).toEqual({
      output: 'artifacts[key=subtitles-0].url',
      source: 'artifacts[key=subtitles-1].url',
    })
    draft.subtitleSourcePath = ' '
    expect(subtitles(buildProfile(draft, profile, 'x'))).toEqual({
      output: 'artifacts[key=subtitles-0].url',
    })
    draft.subtitleOutputPath = ''
    expect(subtitles(buildProfile(draft, profile, 'x'))).toBeUndefined()
    expect(unsupportedProfileFields(profile)).not.toContain(
      'advanced.response.subtitlePaths'
    )
  })

  // SEED-AUDIO-005: a video model's companion is the audio track of its answer.
  it("keeps a video model's companion audio path, and leaves the field out once it is cleared", () => {
    const { profile, contract } = catalogChannel('hfsyapi-video')
    ;(
      profile.advanced as { response: Record<string, unknown> }
    ).response.companionOutputPaths = { audio: 'artifacts[type=audio].url' }
    const companions = (built: Record<string, unknown>) =>
      (built.advanced as { response: Record<string, unknown> }).response
        .companionOutputPaths
    const draft = channelDraftFrom(profile, contract)
    expect(draft.companionPath).toBe('artifacts[type=audio].url')
    expect(companions(buildProfile(draft, profile, 'x'))).toEqual({
      audio: 'artifacts[type=audio].url',
    })
    draft.companionPath = ' '
    expect(companions(buildProfile(draft, profile, 'x'))).toBeUndefined()
    expect(unsupportedProfileFields(profile)).not.toContain(
      'advanced.response.companionOutputPaths'
    )
  })
})

function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted)
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, entry]) => [key, sorted(entry)])
    )
  }
  return value
}
