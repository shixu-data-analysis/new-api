import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'

import type { CurrentCatalogView } from '../../catalog-edit-types'
import { ModelEditor } from '../catalog-edit/ModelEditor'
import { NewModelsPage } from '../catalog-edit/NewModelsPage'

const planCatalogEdit = vi.hoisted(() => vi.fn(() => new Promise(() => {})))

vi.mock('@/components/layout/components/page-footer', async (original) => ({
  ...(await original<
    typeof import('@/components/layout/components/page-footer')
  >()),
  PageFooterPortal: (props: { children: React.ReactNode }) => props.children,
}))

vi.mock('../../catalog-edit-api', async (original) => ({
  ...(await original<typeof import('../../catalog-edit-api')>()),
  getCurrentCatalog: () => Promise.resolve({}),
  getCatalogEditorOptions: () =>
    Promise.resolve({
      usageProtocols: [],
      textUsageProtocols: [],
      mediaDeliveries: [],
      workflows: ['sync'],
      capabilities: ['image.generate'],
      sourceKinds: ['relay'],
      defaults: {
        pollIntervalMs: 1000,
        maxMultipartBytes: 1000,
        syncRequestTimeoutMs: 1000,
        assetRetentionSeconds: 1000,
      },
      supportedFields: {
        paramSchema: [],
        defaultParams: [],
        referenceLimits: [],
        mediaConstraints: [],
        profile: [],
      },
    }),
  getCatalogModelVersion: () => new Promise(() => {}),
  planCatalogEdit,
}))

const profile = {
  id: 'draft.image',
  version: '1.0.0-admin.1',
  kind: 'image.generate',
  workflow: 'sync',
  api: 'draft-image@1.0.0-admin.1',
  operations: { submit: 'submit' },
  advanced: { request: { body: { model: { $ref: 'model.upstreamId' } } } },
}
const contract = {
  openapi: '3.1.0',
  info: { title: 'x', version: '1.0.0-admin.1' },
  paths: { '/images': { post: { operationId: 'submit' } } },
}

// The new-Channel page builds its draft catalog, and the draft Provider in it, again on every render.
function draftCatalog(): CurrentCatalogView {
  return {
    bundle: {
      bundleId: 'b',
      bundleVersion: '1',
      providers: [
        {
          id: 'draft',
          internalName: 'Draft',
          sourceKind: 'relay',
          baseUrl: 'https://draft.example.com',
          internalOnly: true,
          trustPolicy: 'public-only',
          credentialSchemes: ['bearerAuth'],
        },
      ],
      channels: [
        {
          id: 'draft.image',
          providerId: 'draft',
          adapterProfile: { id: 'draft.image', version: '1.0.0-admin.1' },
          internalOnly: true,
        },
      ],
      models: [],
      openapiContracts: [
        { path: 'openapi/draft-image.openapi.json', document: contract },
      ],
      adapterProfiles: [{ path: 'profiles/draft-image.profile.json', profile }],
    },
    sources: { providers: {}, channels: {}, models: {} },
    versions: { providers: {}, channels: {}, models: {} },
    credentialGroups: [],
    modelCredentialGroups: {},
    copiedModels: {},
    retiredModelKeys: [],
  } as unknown as CurrentCatalogView
}

// The paramSchema of each model the first plan request carried.
function plannedParamSchemas() {
  const draft = (
    planCatalogEdit.mock.calls[0] as unknown as [
      {
        models: Array<{
          definition: {
            release: { publicInteraction: { paramSchema: unknown } }
          }
        }>
      },
    ]
  )[0]
  return draft.models.map(
    (model) => model.definition.release.publicInteraction.paramSchema
  )
}

describe('Model editor inside the new-Channel page', () => {
  it('settles without input when its page gives it a new Provider object on every render', async () => {
    let renders = 0
    function Page() {
      const [, setStored] = useState<unknown>(null)
      renders += 1
      return (
        <ModelEditor
          mode={{ kind: 'new', channelId: 'draft.image' }}
          catalogOverride={draftCatalog()}
          embedded={
            {
              newGroup: { name: '', apiKey: '' },
              onNewGroupChange: () => {},
              extraDraft: { providers: [], channels: [] },
              onChange: (model: unknown) => setStored({ model }),
            } as never
          }
          onClose={() => {}}
          onEditPresentation={() => {}}
        />
      )
    }
    render(
      <QueryClientProvider client={new QueryClient()}>
        <Page />
      </QueryClientProvider>
    )
    await screen.findByText('What the user sees')
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(renders).toBeLessThan(8)
  })
})

describe('Model form checks', () => {
  const existing = {
    productKey: 'draft.image.taken',
    displayName: 'Taken',
    capability: 'image.generate',
    release: {
      channelId: 'draft.image',
      execution: { providerModel: { modelId: 'taken' } },
      publicInteraction: {
        defaultParams: {},
        paramSchema: {},
        referenceLimits: { minPromptCharacters: 1 },
      },
    },
  }
  const open = (others: unknown[] = []) => {
    const catalog = draftCatalog()
    catalog.bundle.models = [existing] as never
    catalog.retiredModelKeys = ['draft.image.gone']
    return render(
      <QueryClientProvider client={new QueryClient()}>
        <ModelEditor
          mode={{ kind: 'new', channelId: 'draft.image' }}
          catalogOverride={catalog}
          embedded={
            {
              newGroup: { name: '', apiKey: '' },
              onNewGroupChange: () => {},
              extraDraft: { providers: [], channels: [] },
              onChange: () => {},
              others,
            } as never
          }
          onClose={() => {}}
          onEditPresentation={() => {}}
        />
      </QueryClientProvider>
    )
  }
  const validate = () =>
    fireEvent.click(
      screen.getByRole('button', { name: 'Validate and preview' })
    )
  const type = (placeholder: string, value: string) =>
    fireEvent.change(screen.getByPlaceholderText(placeholder), {
      target: { value },
    })

  it('says what is missing, and asks for an API Key when the provider has none', async () => {
    open()
    await screen.findByText('What the user sees')
    validate()
    expect(
      await screen.findByText('Enter the upstream model ID')
    ).toBeInTheDocument()
    expect(screen.getByText('Enter a display name')).toBeInTheDocument()
    expect(screen.getByText('Enter a product key')).toBeInTheDocument()
    expect(
      screen.getByText('Enter the API Key, or choose "Not bound for now"')
    ).toBeInTheDocument()
  })

  it('starts a provider without groups on a new group, and needs no key once left unbound', async () => {
    open()
    await screen.findByText('What the user sees')
    expect(screen.getByLabelText('API Key group')).toHaveValue('NEW')
    expect(screen.getByLabelText('API Key group name')).toHaveValue(
      'Draft main account'
    )
    fireEvent.change(screen.getByLabelText('API Key group'), {
      target: { value: 'NONE' },
    })
    expect(
      screen.queryByLabelText('API Key group name')
    ).not.toBeInTheDocument()
    validate()
    expect(
      await screen.findByText('Enter the upstream model ID')
    ).toBeInTheDocument()
    expect(
      screen.queryByText('Enter the API Key, or choose "Not bound for now"')
    ).not.toBeInTheDocument()
  })

  it('fills the form from a pasted model, and takes one model at a time on its own', async () => {
    open()
    await screen.findByText('What the user sees')
    const pasted = { ...existing, productKey: '', displayName: 'Pasted' }
    const paste = (value: unknown) => {
      fireEvent.click(screen.getByRole('button', { name: 'Fill from JSON' }))
      fireEvent.change(screen.getByLabelText('JSON to fill in'), {
        target: { value: JSON.stringify(value) },
      })
    }
    paste([pasted, pasted])
    fireEvent.click(screen.getByRole('button', { name: 'Fill in 2 models' }))
    expect(
      screen.getByText('Only one model can be filled in here')
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    paste(pasted)
    fireEvent.click(screen.getByRole('button', { name: 'Fill in' }))
    expect(await screen.findByDisplayValue('Pasted')).toBeInTheDocument()
  })

  it('marks the name of a pasted model that leaves it out', async () => {
    open()
    await screen.findByText('What the user sees')
    const { displayName: _name, ...nameless } = {
      ...existing,
      productKey: 'draft.image.nameless',
      release: {
        ...existing.release,
        execution: { providerModel: { modelId: 'nameless' } },
      },
    }
    fireEvent.click(screen.getByRole('button', { name: 'Fill from JSON' }))
    fireEvent.change(screen.getByLabelText('JSON to fill in'), {
      target: { value: JSON.stringify(nameless) },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Fill in' }))
    expect(await screen.findByDisplayValue('nameless')).toBeInTheDocument()
    validate()
    expect(await screen.findByText('Enter a display name')).toBeInTheDocument()
  })

  it('refuses an upstream ID in use, a badly formed key and a key of a deleted model', async () => {
    open()
    await screen.findByText('What the user sees')
    const keyField =
      'Generated after you choose a Channel configuration and fill in the upstream model ID'
    type('The model field of the upstream API', 'taken')
    type(keyField, 'Bad Key')
    validate()
    expect(
      await screen.findByText(
        'This Channel already has a model using this upstream model ID: Taken (draft.image.taken)'
      )
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        'Use lowercase letters, numbers, dots and hyphens, as API provider.type.name'
      )
    ).toBeInTheDocument()
    type(keyField, 'draft.image.gone')
    validate()
    expect(
      await screen.findByText('This product key belongs to a deleted model.')
    ).toBeInTheDocument()
  })

  it('refuses what another model of this page already uses', async () => {
    open([
      {
        credentialGroup: '',
        at: 1,
        definition: {
          ...existing,
          productKey: 'draft.image.mine',
          release: {
            ...existing.release,
            execution: { providerModel: { modelId: 'mine' } },
          },
        },
      },
    ])
    await screen.findByText('What the user sees')
    type('The model field of the upstream API', 'mine')
    type(
      'Generated after you choose a Channel configuration and fill in the upstream model ID',
      'draft.image.mine'
    )
    validate()
    expect(
      await screen.findByText(
        'Another model added this time has the same upstream model ID'
      )
    ).toBeInTheDocument()
    expect(
      screen.getByText('Another model added this time has the same product key')
    ).toBeInTheDocument()
  })

  it('keeps an unnamed model with an upstream ID per quality when its tab is left', async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <NewModelsPage
          channelId='draft.image'
          catalogOverride={draftCatalog()}
          onClose={() => {}}
          onEditPresentation={() => {}}
        />
      </QueryClientProvider>
    )
    await screen.findByText('What the user sees')
    const { productKey: _key, ...tiered } = {
      ...existing,
      displayName: '',
      release: {
        ...existing.release,
        execution: {
          providerModel: {
            defaultQuality: '1K',
            modelIdByQuality: { '1K': 'tier-one' },
          },
        },
        publicInteraction: {
          ...existing.release.publicInteraction,
          paramSchema: { qualities: ['1K'] },
        },
      },
    }
    fireEvent.click(screen.getByRole('button', { name: 'Fill from JSON' }))
    fireEvent.change(screen.getByLabelText('JSON to fill in'), {
      target: { value: JSON.stringify([tiered, { ...tiered }]) },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Fill in 2 models' }))
    expect(await screen.findAllByDisplayValue('tier-one')).not.toHaveLength(0)
    fireEvent.click(screen.getByRole('tab', { name: /2/ }))
    fireEvent.click(screen.getByRole('tab', { name: /1/ }))
    expect(await screen.findAllByDisplayValue('tier-one')).not.toHaveLength(0)
  })

  it('generates the product keys of pasted models that were never opened', async () => {
    planCatalogEdit.mockClear()
    const catalog = draftCatalog()
    catalog.bundle.models = [existing] as never
    catalog.credentialGroups = [
      { providerId: 'draft', versionId: 'v1', name: 'Main' },
    ] as never
    catalog.modelCredentialGroups = { 'draft.image.taken': 'v1' }
    render(
      <QueryClientProvider client={new QueryClient()}>
        <NewModelsPage
          channelId='draft.image'
          catalogOverride={catalog}
          onClose={() => {}}
          onEditPresentation={() => {}}
        />
      </QueryClientProvider>
    )
    await screen.findByText('What the user sees')
    const pasted = (id: string) => {
      const { productKey: _key, ...model } = {
        ...existing,
        displayName: id,
        release: {
          ...existing.release,
          execution: { providerModel: { modelId: id } },
        },
      }
      return model
    }
    fireEvent.click(screen.getByRole('button', { name: 'Fill from JSON' }))
    fireEvent.change(screen.getByLabelText('JSON to fill in'), {
      target: { value: JSON.stringify([pasted('one'), pasted('two')]) },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Fill in 2 models' }))
    expect(await screen.findAllByDisplayValue('one')).not.toHaveLength(0)
    validate()
    await vi.waitFor(() => expect(planCatalogEdit).toHaveBeenCalled())
    const draft = (
      planCatalogEdit.mock.calls[0] as unknown as [
        { models: Array<{ definition: { productKey: string } }> },
      ]
    )[0]
    expect(draft.models.map((model) => model.definition.productKey)).toEqual([
      'draft.image.one',
      'draft.image.two',
    ])
  })

  it('publishes pasted models with their choices in order, also the one never opened', async () => {
    planCatalogEdit.mockClear()
    const catalog = draftCatalog()
    catalog.bundle.models = [existing] as never
    catalog.credentialGroups = [
      { providerId: 'draft', versionId: 'v1', name: 'Main' },
    ] as never
    catalog.modelCredentialGroups = { 'draft.image.taken': 'v1' }
    render(
      <QueryClientProvider client={new QueryClient()}>
        <NewModelsPage
          channelId='draft.image'
          catalogOverride={catalog}
          onClose={() => {}}
          onEditPresentation={() => {}}
        />
      </QueryClientProvider>
    )
    await screen.findByText('What the user sees')
    const pasted = (id: string) => {
      const { productKey: _key, ...model } = {
        ...existing,
        displayName: id,
        release: {
          ...existing.release,
          execution: { providerModel: { modelId: id } },
          publicInteraction: {
            ...existing.release.publicInteraction,
            paramSchema: {
              aspectRatios: ['9:16', '1:1', '16:9'],
              apiQualities: ['high', 'low'],
            },
          },
        },
      }
      return model
    }
    fireEvent.click(screen.getByRole('button', { name: 'Fill from JSON' }))
    fireEvent.change(screen.getByLabelText('JSON to fill in'), {
      target: { value: JSON.stringify([pasted('one'), pasted('two')]) },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Fill in 2 models' }))
    expect(await screen.findAllByDisplayValue('one')).not.toHaveLength(0)
    validate()
    await vi.waitFor(() => expect(planCatalogEdit).toHaveBeenCalled())
    expect(plannedParamSchemas()).toEqual([
      { aspectRatios: ['16:9', '1:1', '9:16'], apiQualities: ['low', 'high'] },
      { aspectRatios: ['16:9', '1:1', '9:16'], apiQualities: ['low', 'high'] },
    ])
  })

  it('checks and binds pasted models that were never opened before the page publishes', async () => {
    planCatalogEdit.mockClear()
    const catalog = draftCatalog()
    catalog.bundle.models = [existing] as never
    catalog.credentialGroups = [
      { providerId: 'draft', versionId: 'v1', name: 'Main' },
    ] as never
    catalog.modelCredentialGroups = { 'draft.image.taken': 'v1' }
    render(
      <QueryClientProvider client={new QueryClient()}>
        <NewModelsPage
          channelId='draft.image'
          catalogOverride={catalog}
          onClose={() => {}}
          onEditPresentation={() => {}}
        />
      </QueryClientProvider>
    )
    await screen.findByText('What the user sees')
    const pasted = (key: string, name: string) => ({
      ...existing,
      productKey: `draft.image.${key}`,
      displayName: name,
      release: {
        ...existing.release,
        execution: { providerModel: { modelId: key } },
      },
    })
    const fill = (models: unknown[]) => {
      fireEvent.click(screen.getByRole('button', { name: 'Fill from JSON' }))
      fireEvent.change(screen.getByLabelText('JSON to fill in'), {
        target: { value: JSON.stringify(models) },
      })
      fireEvent.click(
        screen.getByRole('button', {
          name:
            models.length > 1 ? `Fill in ${models.length} models` : 'Fill in',
        })
      )
    }
    fill([pasted('one', 'One'), pasted('two', '')])
    expect(await screen.findByDisplayValue('One')).toBeInTheDocument()
    validate()
    expect(await screen.findByText('Enter a display name')).toBeInTheDocument()
    expect(planCatalogEdit).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText('Display name'), {
      target: { value: 'Two' },
    })
    fill([pasted('three', 'Three')])
    expect(await screen.findByDisplayValue('Three')).toBeInTheDocument()
    validate()
    await vi.waitFor(() => expect(planCatalogEdit).toHaveBeenCalled())
    const draft = (
      planCatalogEdit.mock.calls[0] as unknown as [
        { models: Array<{ definition: { productKey: string } }> },
      ]
    )[0]
    expect(
      draft.models.map((model) => [
        model.definition.productKey,
        (model as { credentialGroup?: unknown }).credentialGroup,
      ])
    ).toEqual([
      ['draft.image.three', { versionId: 'v1' }],
      ['draft.image.one', { versionId: 'v1' }],
      ['draft.image.two', { versionId: 'v1' }],
    ])
  })
})

describe('A model\'s prompt guide in the editor', () => {
  it('is there when a published model is edited, and keeps no surrounding spaces', async () => {
    const catalog = {
      ...draftCatalog(),
      modelBundleVersions: {},
    } as unknown as CurrentCatalogView
    ;(catalog.bundle.models as unknown[]).push({
      productKey: 'draft.image.mj',
      displayName: 'MJ',
      description: '',
      capability: 'image.generate',
      sourceKind: 'relay',
      release: {
        channelId: 'draft.image',
        execution: { providerModel: { modelId: 'mj' } },
        publicInteraction: {
          defaultParams: {},
          paramSchema: {},
          referenceLimits: {},
          promptGuide: '用英文写。',
        },
      },
    })
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ModelEditor
          mode={{ kind: 'edit', modelKey: 'draft.image.mj' }}
          catalogOverride={catalog}
          onClose={() => {}}
          onEditPresentation={() => {}}
        />
      </QueryClientProvider>
    )
    const field = await screen.findByLabelText('Prompt guide for Agents')
    expect(field).toHaveValue('用英文写。')
    fireEvent.change(field, { target: { value: '  比例用节点参数。 ' } })
    fireEvent.blur(field)
    expect(field).toHaveValue('比例用节点参数。')
  })
})

// CATALOG-QUALITY-ORDER-001: the editor shows and compares a model in the shared choice order.
// Saved in another order than the canvas shows (wide to tall would be 16:9, 1:1, 9:16), as PROD models were.
const stored = {
  productKey: 'draft.image.stored',
  displayName: 'Stored',
  capability: 'image.generate',
  sourceKind: 'relay',
  release: {
    channelId: 'draft.image',
    execution: { providerModel: { modelId: 'stored' } },
    publicInteraction: {
      paramSchema: { aspectRatios: ['9:16', '1:1', '16:9'] },
      defaultParams: { aspectRatio: '1:1' },
      referenceLimits: {},
    },
  },
}

function openModel() {
  const catalog = draftCatalog()
  catalog.bundle.models = [stored] as never
  catalog.versions.models = { 'draft.image.stored': 3 }
  catalog.modelBundleVersions = { 'draft.image.stored': '1' } as never
  catalog.credentialGroups = [
    { providerId: 'draft', versionId: 'v1', name: 'Main' },
  ] as never
  catalog.modelCredentialGroups = { 'draft.image.stored': 'v1' }
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ModelEditor
        mode={{ kind: 'edit', modelKey: 'draft.image.stored' }}
        catalogOverride={catalog}
        onClose={() => {}}
        onEditPresentation={() => {}}
      />
    </QueryClientProvider>
  )
}

async function publishedSchema() {
  fireEvent.click(screen.getByRole('button', { name: 'Validate and preview' }))
  await vi.waitFor(() => expect(planCatalogEdit).toHaveBeenCalled())
  return plannedParamSchemas()[0]
}

describe('Model editor choice order', () => {
  it('shows no change when a model saved in another order is opened', async () => {
    openModel()
    expect(await screen.findByText('No unpublished changes')).toBeTruthy()
  })

  it('shows no JSON change for a model saved in another order', async () => {
    openModel()
    await screen.findByText('No unpublished changes')
    fireEvent.click(screen.getByRole('tab', { name: 'JSON' }))
    expect(
      await screen.findByText('Compared with the current version')
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Show full text' })).toBeNull()
  })

  it('publishes an unchanged list in its stored order, so Cloud sees no new version', async () => {
    planCatalogEdit.mockClear()
    openModel()
    await screen.findByText('No unpublished changes')
    expect(await publishedSchema()).toEqual({
      aspectRatios: ['9:16', '1:1', '16:9'],
    })
  })

  it('publishes a changed list in choice order, wide to tall', async () => {
    planCatalogEdit.mockClear()
    openModel()
    await screen.findByText('No unpublished changes')
    fireEvent.change(screen.getByLabelText('Aspect ratio to add'), {
      target: { value: '21:9' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add aspect ratio' }))
    expect(await screen.findByText('1 changes')).toBeTruthy()
    expect(await publishedSchema()).toEqual({
      aspectRatios: ['21:9', '16:9', '1:1', '9:16'],
    })
  })
})
