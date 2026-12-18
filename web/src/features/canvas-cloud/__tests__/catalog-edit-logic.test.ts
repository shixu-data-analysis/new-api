import { describe, expect, it } from 'vitest'

import {
  changedPaths,
  displayPath,
  generatedProductKey,
  isProductKeyShape,
  isValidAspectRatio,
  isValidQuality,
  normalizedQuality,
  followSelections,
  modelInChoiceOrder,
  prefillSizeMap,
  replayChanges,
  replayConflicts,
  sentFieldsOf,
  unsupportedFieldsOfPlan,
  unsupportedModelFields,
  withStoredChoiceOrder,
} from '../catalog-edit-logic'
import type { CatalogModelDefinition } from '../catalog-edit-types'
import { channelSendsOf, modelFormIssues } from '../catalog-model-form-issues'
import { catalogChannel } from './catalog-fixtures'

describe('product key', () => {
  it('follows the provider, type and upstream model ID', () => {
    expect(generatedProductKey('hfsyapi', 'image.generate', 'mj_imagine')).toBe(
      'hfsyapi.image.mj-imagine'
    )
    expect(generatedProductKey('a', 'video.generate', '-X.1-')).toBe(
      'a.video.x.1'
    )
  })
})

describe('aspect ratio and resolution', () => {
  it('accepts positive numbers only', () => {
    for (const ratio of ['16:9', '2.39:1']) {
      expect(isValidAspectRatio(ratio)).toBe(true)
    }
    for (const ratio of ['16x9', '0:1', '1:0', 'a:b', '16:9 ']) {
      expect(isValidAspectRatio(ratio)).toBe(false)
    }
  })

  it('writes resolutions in capitals and allows dots', () => {
    expect(normalizedQuality(' 1.5k ')).toBe('1.5K')
    expect(isValidQuality('1.5K')).toBe(true)
    expect(isValidQuality('高清')).toBe(false)
  })
})

describe('size table prefill', () => {
  it('fills a new cell once, so a cleared cell stays cleared', () => {
    const first = prefillSizeMap({}, ['1:1', '2:1'], ['1K', '4K'], new Set())
    expect(first.sizeMap['1:1']).toEqual({
      '1K': '1024x1024',
      '4K': '2880x2880',
    })
    expect(first.sizeMap['2:1']).toEqual({ '1K': '1440x720' })
    expect(first.filled).toBe(3)
    const cleared = { ...first.sizeMap, '1:1': { '4K': '2880x2880' } }
    const second = prefillSizeMap(
      cleared,
      ['1:1', '2:1'],
      ['1K', '4K'],
      first.offered
    )
    expect(second.sizeMap['1:1']?.['1K']).toBeUndefined()
    expect(second.filled).toBe(0)
  })

  it('never replaces an existing size or fills an unknown cell', () => {
    const result = prefillSizeMap(
      { '1:1': { '1K': '999x999' } },
      ['1:1', '7:5'],
      ['1K', '1440P'],
      new Set()
    )
    expect(result.sizeMap['1:1']?.['1K']).toBe('999x999')
    expect(result.sizeMap['7:5']).toBeUndefined()
  })
})

describe('replay after a concurrent version', () => {
  const base = { a: 1, b: 1, c: { d: 1 } }

  it('lists only fields both sides changed to different values', () => {
    const conflicts = replayConflicts(
      base,
      { a: 2, b: 1, c: { d: 2 } },
      { a: 3, b: 5, c: { d: 2 } }
    )
    expect(conflicts.map((entry) => displayPath(entry.path))).toEqual(['a'])
  })

  it('keeps my change unless I chose the new version', () => {
    const latest = { a: 3, b: 5, c: { d: 1 } }
    const mine = { a: 2, b: 1, c: { d: 2 } }
    expect(replayChanges(base, mine, latest, new Set())).toEqual({
      a: 2,
      b: 5,
      c: { d: 2 },
    })
    const [conflict] = replayConflicts(base, mine, latest)
    expect(
      replayChanges(base, mine, latest, new Set([String(conflict?.path)]))
    ).toEqual({ a: 3, b: 5, c: { d: 2 } })
  })

  it('finds nothing to change in an unchanged draft', () => {
    expect(changedPaths(base, structuredClone(base))).toEqual([])
  })
})

describe('fields the Channel sends', () => {
  const profile = {
    operations: { submit: 'go' },
    advanced: {
      request: {
        body: {
          model: { $ref: 'model.upstreamId' },
          prompt: { $ref: 'request.prompt' },
          ratio: { $ref: 'request.aspectRatio' },
          images: {
            $call: 'omitEmpty',
            args: [{ $map: { from: { $ref: 'media.images' } } }],
          },
          style: { $ref: 'request.rawParams.style' },
        },
        parameterPolicy: { sizeParam: 'size', countParam: 'n' },
      },
    },
  }

  it('reads templates and the parameter policy', () => {
    const sent = sentFieldsOf(profile)
    expect(sent.aspectRatio).toEqual(['ratio', 'size'])
    expect(sent.quality).toEqual(['size'])
    expect(sent.batchSize).toEqual(['n'])
    expect(sent.modelFields.map((field) => field.key)).toEqual(['style'])
  })
})

describe('fields without a form control', () => {
  const model = (
    paramSchema: Record<string, unknown>,
    defaultParams: Record<string, unknown>
  ): CatalogModelDefinition => ({
    productKey: 'k',
    displayName: 'k',
    capability: 'image.generate',
    sourceKind: 'relay',
    release: {
      channelId: 'c',
      execution: { providerModel: { modelId: 'm' } },
      publicInteraction: { paramSchema, defaultParams, referenceLimits: {} },
    },
  })
  const supported = {
    paramSchema: ['aspectRatios', 'options'],
    defaultParams: ['aspectRatio'],
    referenceLimits: [],
    mediaConstraints: [],
    profile: [],
  }

  it('marks unknown fields, not declared options or values the Channel reads', () => {
    const profile = {
      operations: { submit: 'x' },
      advanced: {
        request: { body: { style: { $ref: 'request.rawParams.style' } } },
      },
    }
    const paths = unsupportedModelFields(
      model(
        {
          aspectRatios: ['1:1'],
          future: 1,
          options: [{ key: 'mood', label: 'm', type: 'boolean' }],
        },
        { aspectRatio: '1:1', mood: true, style: 'a', other: 1 }
      ),
      supported,
      profile
    )
    expect(paths).toEqual(['paramSchema.future', 'defaultParams.other'])
  })
})

describe('fields without a form control, across a plan', () => {
  const supported = {
    paramSchema: ['aspectRatios'],
    defaultParams: ['aspectRatio'],
    referenceLimits: [],
    mediaConstraints: [],
    profile: [],
  }
  const definition = (
    paramSchema: Record<string, unknown>,
    defaultParams: Record<string, unknown>
  ) => ({
    release: {
      publicInteraction: { paramSchema, defaultParams, referenceLimits: {} },
      execution: { providerModel: { modelId: 'u' } },
    },
  })
  const channel = {
    resourceType: 'PROVIDER_CHANNEL',
    key: 'c.image',
    detail: { adapterProfile: 'c@1' },
  }
  const artifact = (key: string, proposed: Record<string, unknown>) => ({
    resourceType: 'MODEL_DEFINITION_ARTIFACT',
    key,
    detail: {},
    definition: { proposed },
  })
  const profile = artifact('c@1', {
    api: 'c-api@1',
    operations: { submit: 'x' },
    advanced: {
      request: { body: { style: { $ref: 'request.rawParams.style' } } },
    },
  })

  it('reads each model through the Profile of its Channel, and lists only models with such fields', () => {
    const models = [
      {
        productKey: 'plain',
        channelId: 'c.image',
        definition: {
          proposed: definition(
            { aspectRatios: ['1:1'] },
            { aspectRatio: '1:1' }
          ),
        },
      },
      {
        productKey: 'marked',
        channelId: 'c.image',
        definition: {
          proposed: definition(
            { aspectRatios: ['1:1'], future: 1 },
            { aspectRatio: '1:1', style: 'a' }
          ),
        },
      },
    ]
    const marked = unsupportedFieldsOfPlan(
      models as never,
      [channel, profile, artifact('c-api@1', {})] as never,
      supported
    )
    expect([...marked]).toEqual([['marked', ['paramSchema.future']]])
  })

  it('marks a value only the Profile could read when the plan does not carry the Profile', () => {
    const models = [
      {
        productKey: 'm',
        channelId: 'gone',
        definition: { proposed: definition({}, { style: 'a' }) },
      },
    ]
    expect([
      ...unsupportedFieldsOfPlan(models as never, [] as never, supported),
    ]).toEqual([['m', ['defaultParams.style']]])
  })
})

describe('followSelections', () => {
  const model = (
    interaction: {
      qualities: string[]
      ratios: string[]
      quality?: string
      sizes?: Record<string, Record<string, string>>
    },
    providerModel: object = { modelId: 'm' }
  ) =>
    ({
      productKey: 'p.image.m',
      displayName: 'm',
      capability: 'image.generate',
      sourceKind: 'relay',
      release: {
        channelId: 'c',
        execution: { providerModel },
        publicInteraction: {
          paramSchema: {
            qualities: interaction.qualities,
            aspectRatios: interaction.ratios,
          },
          defaultParams: {
            ...(interaction.quality ? { quality: interaction.quality } : {}),
            ...(interaction.sizes ? { sizeMap: interaction.sizes } : {}),
          },
          referenceLimits: {},
        },
      },
    }) as unknown as CatalogModelDefinition
  const run = (
    previous: CatalogModelDefinition,
    edited: CatalogModelDefinition,
    base: CatalogModelDefinition | null,
    autoDefaultQuality = false
  ) =>
    followSelections(previous, edited, {
      base,
      autoDefaultQuality,
      lastModelId: 'fixed-id',
    })

  it('removes the sizes of a removed choice and restores them when it is selected again', () => {
    const base = model({
      qualities: ['1K', '2K'],
      ratios: ['1:1', '2:1'],
      quality: '1K',
      sizes: {
        '1:1': { '1K': 'a', '2K': 'b' },
        '2:1': { '1K': 'c', '2K': 'd' },
      },
    })
    const removed = run(
      base,
      model({
        qualities: ['1K'],
        ratios: ['1:1'],
        quality: '1K',
        sizes: {
          '1:1': { '1K': 'a', '2K': 'b' },
          '2:1': { '1K': 'c', '2K': 'd' },
        },
      }),
      base
    ).model
    expect(removed.release.publicInteraction.defaultParams.sizeMap).toEqual({
      '1:1': { '1K': 'a' },
    })
    const back = run(
      removed,
      model({
        qualities: ['1K', '2K'],
        ratios: ['2:1', '1:1'],
        quality: '1K',
        sizes: { '1:1': { '1K': 'a' } },
      }),
      base
    ).model
    expect(modelInChoiceOrder(back)).toEqual(modelInChoiceOrder(base))
  })

  it('takes a removed resolution out of the rules, and drops a rule left with none', () => {
    const withRules = (qualities: string[]) => {
      const entry = model({ qualities, ratios: [] })
      entry.release.publicInteraction.paramSchema.rules = [
        {
          when: { quality: ['720P', '1080P'] },
          set: { durationRange: { max: 10 } },
        },
        {
          when: { mode: ['image-to-video'], quality: ['1080P'] },
          set: { aspectRatios: ['adaptive'] },
        },
        { when: { mode: ['text-to-video'] }, set: { aspectRatios: ['16:9'] } },
      ]
      return entry
    }
    const removed = run(
      withRules(['720P', '1080P']),
      withRules(['720P']),
      null
    ).model
    expect(removed.release.publicInteraction.paramSchema.rules).toEqual([
      { when: { quality: ['720P'] }, set: { durationRange: { max: 10 } } },
      { when: { mode: ['text-to-video'] }, set: { aspectRatios: ['16:9'] } },
    ])
    // Selected again, the resolution gets its published rules back, in their places.
    const base = withRules(['720P', '1080P'])
    const reselected = structuredClone(removed)
    reselected.release.publicInteraction.paramSchema.qualities = [
      '720P',
      '1080P',
    ]
    const back = run(removed, reselected, base).model
    expect(back.release.publicInteraction.paramSchema.rules).toEqual(
      base.release.publicInteraction.paramSchema.rules
    )
  })

  it('gives a reselected resolution its published rules without changing the other resolutions', () => {
    const video = (qualities: string[], rules: unknown[]) => {
      const entry = model({ qualities, ratios: [] })
      Object.assign(entry.release.publicInteraction.paramSchema, {
        durationRange: { min: 5, max: 15, step: 1 },
        rules,
      })
      return entry
    }
    const reselect = (
      published: CatalogModelDefinition,
      edited: CatalogModelDefinition
    ) => {
      const again = structuredClone(edited)
      again.release.publicInteraction.paramSchema.qualities = ['720P', '1080P']
      return run(edited, again, published).model.release.publicInteraction
        .paramSchema.rules
    }
    // The admin changed 720P after taking 1080P out: 720P keeps the change.
    const changed = reselect(
      video(
        ['720P', '1080P'],
        [
          {
            when: { mode: ['text-to-video'] },
            set: { aspectRatios: ['16:9'] },
          },
          {
            when: { quality: ['720P', '1080P'] },
            set: { durationRange: { max: 12 } },
          },
        ]
      ),
      video(
        ['720P'],
        [{ when: { quality: ['720P'] }, set: { durationRange: { max: 10 } } }]
      )
    )
    expect(changed).toEqual([
      { when: { quality: ['720P'] }, set: { durationRange: { max: 10 } } },
      { when: { quality: ['1080P'] }, set: { durationRange: { max: 12 } } },
    ])
    // A rule of the same shape earlier would put 1080P before a mode rule that the published order puts after it.
    const ordered = [
      { when: { quality: ['720P'] }, set: { durationRange: { max: 10 } } },
      {
        when: { mode: ['image-to-video'] },
        set: { durationRange: { max: 8 } },
      },
      { when: { quality: ['1080P'] }, set: { durationRange: { max: 10 } } },
    ]
    expect(
      reselect(
        video(['720P', '1080P'], ordered),
        video(['720P'], ordered.slice(0, 2))
      )
    ).toEqual(ordered)
  })

  it('brings back a rule without lengths the model no longer offers in that form', () => {
    const published = model({ qualities: ['720P', '1080P'], ratios: [] })
    Object.assign(published.release.publicInteraction.paramSchema, {
      durationRange: { min: 5, max: 15, step: 1 },
      rules: [
        {
          when: { quality: ['1080P'] },
          set: { aspectRatios: ['16:9'], durationRange: { max: 12 } },
        },
      ],
    })
    // 1080P taken out, then the lengths changed to fixed choices.
    const edited = model({ qualities: ['720P'], ratios: [] })
    Object.assign(edited.release.publicInteraction.paramSchema, {
      durations: [5, 10, 15],
    })
    const again = structuredClone(edited)
    again.release.publicInteraction.paramSchema.qualities = ['720P', '1080P']
    expect(
      run(edited, again, published).model.release.publicInteraction.paramSchema
        .rules
    ).toEqual([
      { when: { quality: ['1080P'] }, set: { aspectRatios: ['16:9'] } },
    ])
  })

  it('restores no rule when none was published, and only ratios to a model that offers no length', () => {
    const reselected = (edited: CatalogModelDefinition) => {
      const again = structuredClone(edited)
      again.release.publicInteraction.paramSchema.qualities = ['720P', '1080P']
      return again
    }
    const plain = model({ qualities: ['720P'], ratios: [] })
    expect(
      run(
        plain,
        reselected(plain),
        model({ qualities: ['720P', '1080P'], ratios: [] })
      ).model.release.publicInteraction.paramSchema.rules
    ).toBeUndefined()
    const published = model({ qualities: ['720P', '1080P'], ratios: [] })
    Object.assign(published.release.publicInteraction.paramSchema, {
      durationRange: { min: 5, max: 15 },
      rules: [
        { when: { quality: ['1080P'] }, set: { durationRange: { max: 12 } } },
        {
          when: { quality: ['1080P'] },
          set: { aspectRatios: ['16:9'], durationRange: { max: 10 } },
        },
      ],
    })
    expect(
      run(plain, reselected(plain), published).model.release.publicInteraction
        .paramSchema.rules
    ).toEqual([
      { when: { quality: ['1080P'] }, set: { aspectRatios: ['16:9'] } },
    ])
  })

  it('moves the default off a removed resolution and back when it returns', () => {
    const base = model({ qualities: ['1K', '2K'], ratios: [], quality: '2K' })
    const removed = run(
      base,
      model({ qualities: ['1K'], ratios: [], quality: '2K' }),
      base
    )
    expect(removed.model.release.publicInteraction.defaultParams.quality).toBe(
      '1K'
    )
    expect(removed.autoDefaultQuality).toBe(true)
    const back = run(
      removed.model,
      model({ qualities: ['1K', '2K'], ratios: [], quality: '1K' }),
      base,
      true
    )
    expect(back.model.release.publicInteraction.defaultParams.quality).toBe(
      '2K'
    )
  })

  it('keeps per-resolution upstream IDs in step; only the first row reuses the fixed ID', () => {
    const first = run(
      model(
        { qualities: [], ratios: [] },
        { defaultQuality: '', modelIdByQuality: {} }
      ),
      model(
        { qualities: ['1K'], ratios: [] },
        { defaultQuality: '', modelIdByQuality: {} }
      ),
      null
    ).model
    expect(first.release.execution.providerModel).toEqual({
      defaultQuality: '1K',
      modelIdByQuality: { '1K': 'fixed-id' },
    })
    const second = run(
      first,
      model(
        { qualities: ['1K', '2K'], ratios: [], quality: '1K' },
        first.release.execution.providerModel
      ),
      null
    ).model
    expect(second.release.execution.providerModel).toEqual({
      defaultQuality: '1K',
      modelIdByQuality: { '1K': 'fixed-id', '2K': '' },
    })
  })

  it('orders resolutions low to high and aspect ratios wide to tall when a model is out of order', () => {
    const legacy = model({
      qualities: ['720P', '480P', '1080P'],
      ratios: ['9:16', '1:1', '16:9'],
    })
    const ordered = modelInChoiceOrder(legacy)
    expect(ordered.release.publicInteraction.paramSchema).toEqual({
      qualities: ['480P', '720P', '1080P'],
      aspectRatios: ['16:9', '1:1', '9:16'],
    })
    expect(legacy.release.publicInteraction.paramSchema.qualities).toEqual([
      '720P',
      '480P',
      '1080P',
    ])
  })

  it('returns the same model when its choices are already in order', () => {
    const ordered = model({
      qualities: ['480P', '720P'],
      ratios: ['16:9', '9:16'],
    })
    expect(modelInChoiceOrder(ordered)).toBe(ordered)
  })

  it('publishes an unchanged list in its stored order and a changed one in choice order', () => {
    const stored = model({
      qualities: ['720P', '480P'],
      ratios: ['9:16', '16:9'],
    })
    const edited = model({
      qualities: ['480P', '720P'],
      ratios: ['16:9', '1:1', '9:16'],
    })
    expect(
      withStoredChoiceOrder(edited, stored).release.publicInteraction
        .paramSchema
    ).toEqual({
      qualities: ['720P', '480P'],
      aspectRatios: ['16:9', '1:1', '9:16'],
    })
    const same = model({
      qualities: ['720P', '480P'],
      ratios: ['9:16', '16:9'],
    })
    expect(withStoredChoiceOrder(same, stored)).toBe(same)
  })

  it('returns the same draft when nothing it follows changed', () => {
    const current = model({ qualities: ['1K'], ratios: ['1:1'], quality: '1K' })
    const edited = { ...current, displayName: 'other' }
    expect(run(current, edited, null).model).toBe(edited)
  })
})

describe('sentFieldsOf field types', () => {
  it('reads a nested field through references, on either submit operation', () => {
    const profile = {
      operations: { submit: 'submit', submitWithImages: 'edit' },
      advanced: {
        request: {
          body: {
            config: {
              strength: { $ref: 'request.rawParams.strength' },
              on: { $ref: 'request.rawParams.on' },
            },
          },
          bodyWithImages: {
            only: { size: { $ref: 'request.rawParams.width' } },
          },
        },
      },
    }
    const contract = {
      paths: {
        '/a': {
          post: {
            operationId: 'submit',
            requestBody: {
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/Body' },
                },
              },
            },
          },
        },
        '/b': {
          post: {
            operationId: 'edit',
            requestBody: {
              content: {
                'application/json': {
                  schema: {
                    properties: {
                      only: {
                        properties: { size: { type: ['integer', 'null'] } },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      components: {
        schemas: {
          Body: {
            properties: { config: { $ref: '#/components/schemas/Config' } },
          },
          Config: {
            properties: {
              strength: { type: 'number' },
              on: { type: 'boolean' },
            },
          },
        },
      },
    }
    expect(
      sentFieldsOf(profile, contract).modelFields.map((field) => [
        field.key,
        field.type,
      ])
    ).toEqual([
      ['strength', 'number'],
      ['on', 'boolean'],
      ['width', 'number'],
    ])
  })
})

describe('prompt guide', () => {
  const model = {
    productKey: 'relay.image.mj',
    displayName: 'MJ',
    description: '',
    capability: 'image.generate',
    sourceKind: 'relay',
    release: {
      channelId: 'relay.mj',
      execution: { providerModel: { modelId: 'mj' } },
      publicInteraction: {
        defaultParams: {},
        paramSchema: {},
        referenceLimits: {},
      },
    },
  } as CatalogModelDefinition

  it('refuses a note longer than the Catalog takes before it is sent', () => {
    const t = ((key: string, values?: Record<string, unknown>) =>
      `${key}:${values?.count ?? ''}`) as never
    const catalog = {
      bundle: {
        providers: [],
        channels: [],
        models: [],
        adapterProfiles: [],
        openapiContracts: [],
      },
    } as never
    const issues = (promptGuide: string) =>
      modelFormIssues(
        {
          draft: {
            ...model,
            release: {
              ...model.release,
              publicInteraction: {
                ...model.release.publicInteraction,
                promptGuide,
              },
            },
          },
          kind: 'edit',
          source: model,
          others: [],
          groupChoice: { kind: 'existing', id: 'g' },
          newGroup: null,
          catalog,
          ...channelSendsOf(catalog, 'relay.mj'),
        } as never,
        t
      )
    expect(issues('长'.repeat(500)).promptGuide).toBeUndefined()
    expect(issues('长'.repeat(501)).promptGuide).toBe(
      'At most {{count}} characters:500'
    )
  })
})

// AUDIO-GENERATE-001: an audio model's product key has the audio type, like the key generatedProductKey writes.
describe('product key shape', () => {
  it('takes the type of every generation type and nothing else', () => {
    expect(
      isProductKeyShape(
        generatedProductKey('runninghub', 'audio.generate', 'IndexTTS2')
      )
    ).toBe(true)
    for (const type of ['image', 'video', 'chat']) {
      expect(isProductKeyShape(`provider.${type}.model`)).toBe(true)
    }
    expect(isProductKeyShape('provider.speech.model')).toBe(false)
    expect(isProductKeyShape('Provider.audio.model')).toBe(false)
  })
})

// AUDIO-GENERATE-001: a model's own value read inside an expression still has a form row, so the admin can edit it.
describe('model fields inside an expression', () => {
  it('reads the IndexTTS2 emotion from the workflow node list', () => {
    const { profile, contract } = catalogChannel('runninghub-indextts2-audio')
    expect(sentFieldsOf(profile, contract).modelFields).toEqual([
      { key: 'emotion', field: 'nodeInfoList', type: 'string' },
    ])
  })

  it('reads the Midjourney parameters written into the prompt', () => {
    const { profile } = catalogChannel('manchuangai-mj-image')
    expect(sentFieldsOf(profile).modelFields.map((field) => field.key)).toEqual(
      ['mjVersion', 'mjStylize', 'mjChaos', 'mjRefWeight']
    )
  })
})
