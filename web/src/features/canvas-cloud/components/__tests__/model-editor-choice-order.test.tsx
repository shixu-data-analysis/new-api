import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { CurrentCatalogView } from '../../catalog-edit-types'
import { ModelEditor } from '../catalog-edit/ModelEditor'

// CATALOG-QUALITY-ORDER-001: the editor holds a model in the shared choice order.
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

const legacy = {
  productKey: 'draft.image.legacy',
  displayName: 'Legacy',
  capability: 'image.generate',
  sourceKind: 'relay',
  release: {
    channelId: 'draft.image',
    execution: { providerModel: { modelId: 'legacy' } },
    publicInteraction: {
      paramSchema: { aspectRatios: ['9:16', '1:1', '16:9'] },
      defaultParams: { aspectRatio: '1:1' },
      referenceLimits: {},
    },
  },
}

function openLegacy() {
  const catalog = draftCatalog()
  catalog.bundle.models = [legacy] as never
  catalog.versions.models = { 'draft.image.legacy': 3 }
  catalog.modelBundleVersions = { 'draft.image.legacy': '1' } as never
  catalog.credentialGroups = [
    { providerId: 'draft', versionId: 'v1', name: 'Main' },
  ] as never
  catalog.modelCredentialGroups = { 'draft.image.legacy': 'v1' }
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ModelEditor
        mode={{ kind: 'edit', modelKey: 'draft.image.legacy' }}
        catalogOverride={catalog}
        onClose={() => {}}
        onEditPresentation={() => {}}
      />
    </QueryClientProvider>
  )
}

describe('Model editor choice order', () => {
  it('shows no change when a model saved in another order is opened', async () => {
    openLegacy()
    expect(await screen.findByText('No unpublished changes')).toBeTruthy()
  })

  it('publishes an added aspect ratio in its place, wide to tall', async () => {
    planCatalogEdit.mockClear()
    openLegacy()
    await screen.findByText('No unpublished changes')
    fireEvent.change(screen.getByLabelText('Aspect ratio to add'), {
      target: { value: '21:9' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add aspect ratio' }))
    expect(await screen.findByText('1 changes')).toBeTruthy()
    fireEvent.click(
      screen.getByRole('button', { name: 'Validate and preview' })
    )
    await vi.waitFor(() => expect(planCatalogEdit).toHaveBeenCalled())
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
    expect(
      draft.models[0]?.definition.release.publicInteraction.paramSchema
    ).toEqual({ aspectRatios: ['21:9', '16:9', '1:1', '9:16'] })
  })
})
