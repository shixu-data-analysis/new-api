/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  cleanup,
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import en from '@/i18n/locales/en.json'
import fr from '@/i18n/locales/fr.json'
import ja from '@/i18n/locales/ja.json'
import ru from '@/i18n/locales/ru.json'
import vietnamese from '@/i18n/locales/vi.json'
import zhTW from '@/i18n/locales/zh-TW.json'
import zh from '@/i18n/locales/zh.json'

import { AdminContent } from '../../index'
import type {
  CanvasProviderConfiguration,
  CanvasProviderModel,
} from '../../types'
import { runtimeChangeError } from '../runtime-change-error'
import {
  RuntimeConfiguration,
  type CanvasProviderNavigationTarget,
} from '../RuntimeConfiguration'
import { RuntimeManagement } from '../RuntimeManagement'

const apiMocks = vi.hoisted(() => ({
  checkCanvasTaskMediaStorage: vi.fn(),
  getCanvasProviderConfiguration: vi.fn(),
  getCanvasProviderCredentialGroupChanges: vi.fn(),
  getCanvasRuntimeConfiguration: vi.fn(),
  publishCanvasProviderCredentialGroup: vi.fn(),
  publishCanvasTaskMediaStorage: vi.fn(),
  publishCanvasCredentialGroupManagement: vi.fn(),
  archiveCanvasCredentialGroup: vi.fn(),
  restoreCanvasCredentialGroup: vi.fn(),
}))
const toastMocks = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))

vi.mock('../../api', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...apiMocks,
}))
vi.mock('@/features/system-settings/components/form-navigation-guard', () => ({
  FormNavigationGuard: (props: { when: boolean }) => (
    <div data-testid='navigation-guard' data-active={String(props.when)} />
  ),
}))
vi.mock('sonner', () => ({ toast: toastMocks }))
vi.mock('../../execution-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../execution-api')>()),
  getCanvasExecutorDrain: vi.fn().mockResolvedValue({
    queueName: 'canvas-tasks',
    draining: false,
    drainId: null,
    startedAt: null,
    expiresAt: null,
    startedByPrincipalId: null,
    inFlight: { harmedByRestart: 0, continuingAfterRestart: 0 },
    serverTime: '2026-10-03T00:00:00.000Z',
  }),
}))

const runtime = {
  environment: 'UAT',
  inputStorages: [],
  taskMedia: {
    id: '85000000-0000-7000-8000-000000000002',
    storageKey: 'default',
    driver: 'S3',
    driverConfig: {
      region: 'auto',
      forcePathStyle: true,
      contentLock: 'sha256',
    },
    version: 1,
    status: 'PUBLISHED',
    endpoint: 'https://account.r2.cloudflarestorage.com',
    bucket: 'canvas-uat-task-media',
    accessKeyId: 'current-media-access',
    credentialsConfigured: true,
    inputRetentionHours: 24,
    outputRetentionHours: 72,
    agentFileRetentionHours: 2160,
    downloadUrlTtlSeconds: 900,
    reason: 'initial',
    effectiveAt: '2026-09-04T00:00:00.000Z',
    createdByPrincipalId: 'admin-id',
    updatedBy: 'Platform Admin',
    createdAt: '2026-09-04T00:00:00.000Z',
    latestCheck: {
      outcome: 'PASSED',
      reasonCode: null,
      checkedBy: 'Platform Admin',
      checkedAt: '2026-09-04T00:01:00.000Z',
    },
  },
}

const model: CanvasProviderModel = {
  id: '85000000-0000-7000-8000-000000000005',
  modelKey: 'image-a',
  modelVersion: 1,
  channelCode: 'image-channel',
  isLatestVersion: true,
  isSelectable: true,
  isHistoricalBinding: false,
  effectiveDisplayName: 'Image A',
  catalogDefaultName: 'Catalog Image A',
  executionTargets: [
    { id: 'execution-target-a', upstreamModelId: 'provider-image-a' },
    { id: 'execution-target-a-alt', upstreamModelId: 'provider-image-a-alt' },
  ],
  capability: 'image.generate',
  status: 'PUBLISHED',
  providerId: '85000000-0000-7000-8000-000000000001',
  providerCode: 'hfsyapi',
  providerChannelId: '85000000-0000-7000-8000-000000000006',
  credentialBindingId: '85000000-0000-7000-8000-000000000008',
  credentialBindingVersion: 1,
  credentialBindingEffectiveAt: '2026-09-04T00:00:00.000Z',
  credentialGroupId: '85000000-0000-7000-8000-000000000004',
  credentialGroupName: 'Primary',
  credentialGroupVersionId: '85000000-0000-7000-8000-000000000003',
  credentialGroupVersion: 1,
}
const secondModel = {
  ...model,
  id: '85000000-0000-7000-8000-000000000009',
  modelKey: 'image-b',
  effectiveDisplayName: 'Image B',
  catalogDefaultName: 'Catalog Image B',
  executionTargets: [
    { id: 'execution-target-b', upstreamModelId: 'provider-image-b' },
  ],
  credentialBindingId: null,
  credentialBindingVersion: null,
  credentialGroupId: null,
  credentialGroupName: null,
  credentialGroupVersionId: null,
  credentialGroupVersion: null,
}

const providerRuntime: CanvasProviderConfiguration = {
  environment: 'UAT',
  selectedProviderId: '85000000-0000-7000-8000-000000000001',
  selectedCredentialGroupId: '85000000-0000-7000-8000-000000000004',
  providers: [
    {
      id: '85000000-0000-7000-8000-000000000001',
      code: 'hfsyapi',
      name: 'Provider A',
      credentialSchemes: ['bearerAuth', 'googleApiKey'],
    },
  ],
  credentialGroups: [
    {
      id: '85000000-0000-7000-8000-000000000003',
      credentialGroupId: '85000000-0000-7000-8000-000000000004',
      providerId: '85000000-0000-7000-8000-000000000001',
      providerCode: 'hfsyapi',
      name: 'Primary',
      version: 1,
      status: 'PUBLISHED',
      lifecycleStatus: 'ACTIVE',
      archivedAt: null,
      schemeNames: ['bearerAuth'],
      reason: 'initial',
      effectiveAt: '2026-09-04T00:00:00.000Z',
      createdByPrincipalId: 'admin-id',
      updatedBy: 'Platform Admin',
      createdAt: '2026-09-04T00:00:00.000Z',
      boundModelCount: 1,
      versionCount: 1,
    },
  ],
  models: { page: 1, pageSize: 20, total: 1, items: [model] },
}

function renderRuntime() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <RuntimeConfiguration />
    </QueryClientProvider>
  )
}

function renderProviderConfiguration(
  providerTarget?: CanvasProviderNavigationTarget
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <RuntimeConfiguration view='provider' providerTarget={providerTarget} />
    </QueryClientProvider>
  )
}

function renderRuntimeManagement() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <RuntimeManagement initialView='provider' />
    </QueryClientProvider>
  )
}

describe('Canvas runtime configuration', () => {
  beforeAll(() =>
    i18next.addResourceBundle('en', 'translation', en.translation, true, true)
  )
  beforeEach(async () => {
    vi.clearAllMocks()
    await i18next.changeLanguage('en')
    apiMocks.getCanvasRuntimeConfiguration.mockResolvedValue(runtime)
    apiMocks.getCanvasProviderConfiguration.mockResolvedValue(providerRuntime)
    apiMocks.getCanvasProviderCredentialGroupChanges.mockResolvedValue({
      page: 1,
      pageSize: 20,
      total: 0,
      items: [],
    })
    apiMocks.publishCanvasProviderCredentialGroup.mockResolvedValue({
      providerId: providerRuntime.providers[0].id,
      credentialGroupId: providerRuntime.credentialGroups[0].credentialGroupId,
    })
  })

  it('maps controlled runtime failures to safe recovery actions', () => {
    const translate = (key: string) => key
    const error = (code: string) => ({
      response: {
        data: { code, message: 'internal secret must not be rendered' },
      },
    })
    expect(
      runtimeChangeError(error('PREVIEW_STALE'), translate, 'management')
    ).toBe('Configuration changed. Preview again before confirming.')
    expect(
      runtimeChangeError(
        error('CREDENTIAL_GROUP_VERSION_STALE'),
        translate,
        'management'
      )
    ).toBe(
      'The credential version changed. Refresh and select the current version.'
    )
    expect(
      runtimeChangeError(
        error('MODEL_PROVIDER_MISMATCH'),
        translate,
        'management'
      )
    ).toBe(
      'Some selected models no longer belong to this provider. Review the filters and selection.'
    )
    expect(
      runtimeChangeError(
        error('CREDENTIAL_SCHEME_MISMATCH'),
        translate,
        'credential'
      )
    ).toBe(
      'The credential scheme no longer matches every selected model. Update the credential group or selection.'
    )
    const routedCodes = [
      [
        'CREDENTIAL_GROUP_ARCHIVED',
        'This API Key group is archived. Restore it before publishing changes.',
      ],
      ['NO_CHANGES', 'There are no API Key group changes to publish.'],
      [
        'IDEMPOTENCY_CONFLICT',
        'Another publication used this request identity. Retry from the current configuration.',
      ],
      [
        'CREDENTIAL_GROUP_HAS_BINDINGS',
        'Remove all model bindings before archiving this API Key group.',
      ],
      ['CREDENTIAL_GROUP_ACTIVE', 'This API Key group is already active.'],
    ] as const
    for (const [code, message] of routedCodes) {
      expect(runtimeChangeError(error(code), translate, 'management')).toBe(
        message
      )
    }
    expect(runtimeChangeError(error('UNKNOWN'), translate, 'credential')).toBe(
      'API Key group publication failed. Retry.'
    )
    expect(
      runtimeChangeError(error('UNKNOWN'), translate, 'load')
    ).not.toContain('internal secret')
  })

  it('consolidates runtime operations into three responsive sections', async () => {
    renderRuntimeManagement()

    expect(screen.queryByText('Runtime management')).not.toBeInTheDocument()
    expect(
      screen.queryByText(
        'Monitor executor capacity, manage provider credential groups, and maintain storage through separate operational boundaries.'
      )
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('tab', { name: 'Task execution status and limits' })
    ).toBeVisible()
    expect(
      screen.getByRole('tab', { name: 'API provider configuration' })
    ).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'Task media' })).toBeVisible()
    expect(await screen.findByText('Provider API Key groups')).toBeVisible()
  })

  it('keeps the runtime tabs controlled through onViewChange', () => {
    const onViewChange = vi.fn()
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    render(
      <QueryClientProvider client={client}>
        <RuntimeManagement
          initialView='execution'
          onViewChange={onViewChange}
        />
      </QueryClientProvider>
    )

    fireEvent.click(screen.getByRole('tab', { name: 'Task media' }))

    expect(onViewChange).toHaveBeenCalledWith('taskMedia')
  })

  it('switches sibling tabs after entering provider configuration from a model', () => {
    const onRuntimeViewChange = vi.fn()
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    render(
      <QueryClientProvider client={client}>
        <AdminContent
          principalId='admin-1'
          section='provider-configuration'
          providerTarget={{}}
          onRuntimeViewChange={onRuntimeViewChange}
        />
      </QueryClientProvider>
    )

    expect(
      screen.getByRole('tab', { name: 'API provider configuration' })
    ).toHaveAttribute('aria-selected', 'true')
    fireEvent.click(screen.getByRole('tab', { name: 'Task media' }))
    fireEvent.click(
      screen.getByRole('tab', { name: 'Task execution status and limits' })
    )

    expect(onRuntimeViewChange).toHaveBeenNthCalledWith(1, 'taskMedia')
    expect(onRuntimeViewChange).toHaveBeenNthCalledWith(2, 'execution')
  })

  it('does not carry a remembered API Key group into another provider target', async () => {
    const providerA = '11111111-1111-4111-8111-111111111111'
    const providerB = '22222222-2222-4222-8222-222222222222'
    const groupOfA = '33333333-3333-4333-8333-333333333333'
    window.sessionStorage.setItem(
      'canvas.provider-api-key-group.context',
      JSON.stringify({ providerId: providerA, credentialGroupId: groupOfA })
    )
    try {
      renderProviderConfiguration({ providerId: providerB })
      await waitFor(() =>
        expect(apiMocks.getCanvasProviderConfiguration).toHaveBeenCalled()
      )
      const query = apiMocks.getCanvasProviderConfiguration.mock.calls[0]?.[0]
      expect(query).toMatchObject({ providerId: providerB })
      expect(query).not.toHaveProperty('credentialGroupId')
      cleanup()
      apiMocks.getCanvasProviderConfiguration.mockClear()

      renderProviderConfiguration({ providerId: providerA })
      await waitFor(() =>
        expect(apiMocks.getCanvasProviderConfiguration).toHaveBeenCalled()
      )
      expect(
        apiMocks.getCanvasProviderConfiguration.mock.calls[0]?.[0]
      ).toMatchObject({ providerId: providerA, credentialGroupId: groupOfA })
    } finally {
      window.sessionStorage.removeItem('canvas.provider-api-key-group.context')
    }
  })

  it('uses the provider-only overview without exposing storage controls', async () => {
    renderProviderConfiguration()

    expect(await screen.findByText('Provider API Key groups')).toBeVisible()
    expect(screen.getByRole('tab', { name: 'Overview' })).toBeVisible()
    expect(screen.queryByText('Runtime storage')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('form', { name: 'Publish task media configuration' })
    ).not.toBeInTheDocument()
    expect(apiMocks.getCanvasProviderConfiguration).toHaveBeenCalledTimes(1)
    expect(apiMocks.getCanvasRuntimeConfiguration).not.toHaveBeenCalled()
    expect(screen.getAllByText('Provider A')).not.toHaveLength(0)
    expect(screen.queryByText('hfsyapi')).not.toBeInTheDocument()
    const groupCardTitle = screen.getByText('Primary', {
      selector: '[data-slot="card-title"]',
    })
    const groupCard = groupCardTitle.closest('[data-slot="card"]')
    const groupHeader = groupCardTitle.closest('[data-slot="card-header"]')
    expect(
      within(groupCard as HTMLElement)
        .getByText('Version 1')
        .closest('[data-slot="badge"]')
    ).toHaveAttribute('data-variant', 'secondary')
    expect(within(groupHeader as HTMLElement).getByText('Active')).toBeVisible()
    expect(
      within(groupHeader as HTMLElement).getByRole('button', {
        name: 'View change history',
      })
    ).toBeVisible()
    expect(
      within(groupHeader as HTMLElement).getByRole('button', {
        name: 'Manage API Key group',
      })
    ).toBeVisible()
    expect(
      within(groupCard as HTMLElement).getByText('Current version record')
    ).toBeVisible()
    expect(
      within(groupCard as HTMLElement).queryByText(/^v1$/)
    ).not.toBeInTheDocument()
  })

  it('routes an older bound model from the main list to explicit cleanup', async () => {
    apiMocks.getCanvasProviderConfiguration.mockResolvedValue({
      ...providerRuntime,
      models: {
        ...providerRuntime.models,
        items: [
          {
            ...model,
            isLatestVersion: false,
            isSelectable: false,
            isHistoricalBinding: true,
          },
        ],
      },
    })

    renderProviderConfiguration()
    expect(
      await screen.findByText('Model bindings and cleanup (1)')
    ).toBeVisible()
    expect(screen.getByText(/Older technical version/)).toBeVisible()
    expect(
      screen.queryByRole('link', { name: 'Image A' })
    ).not.toBeInTheDocument()
    fireEvent.click(
      screen.getByRole('button', { name: 'Manage binding cleanup' })
    )
    expect(
      await screen.findByRole('dialog', { name: 'Manage API Key group' })
    ).toBeVisible()
  })

  it('labels a currently unavailable latest binding as cleanup', async () => {
    apiMocks.getCanvasProviderConfiguration.mockResolvedValue({
      ...providerRuntime,
      models: {
        ...providerRuntime.models,
        items: [{ ...model, isSelectable: false }],
      },
    })

    renderProviderConfiguration()
    expect(await screen.findByText(/Current version unavailable/)).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Manage binding cleanup' })
    ).toBeVisible()
  })

  it('manages one API Key group in a single drawer and previews actual changes', async () => {
    apiMocks.publishCanvasCredentialGroupManagement.mockResolvedValue({})
    renderProviderConfiguration()
    await screen.findByText('Provider API Key groups')

    fireEvent.click(
      await screen.findByRole('button', { name: 'Manage API Key group' })
    )
    const drawer = screen.getByRole('dialog', { name: 'Manage API Key group' })
    expect(within(drawer).getByLabelText('API Key group')).toHaveValue(
      'Primary'
    )
    expect(within(drawer).getByLabelText('Replace API Key')).toHaveValue('')
    expect(await within(drawer).findByText('Image A')).toBeVisible()
    expect(within(drawer).getAllByText('Provider A')).not.toHaveLength(0)
    expect(within(drawer).queryByText('hfsyapi')).not.toBeInTheDocument()

    fireEvent.change(within(drawer).getByLabelText('API Key group'), {
      target: { value: 'Primary updated' },
    })
    fireEvent.click(
      within(drawer).getByRole('button', { name: 'Preview changes' })
    )
    const confirmation = await screen.findByRole('alertdialog')
    expect(confirmation).toHaveTextContent('Provider A')
    expect(confirmation).not.toHaveTextContent('hfsyapi')
    expect(
      within(confirmation).getByText('Primary → Primary updated')
    ).toBeVisible()
  })

  it('reinitializes API Key group selections from the latest bindings when reopened', async () => {
    const unboundModel = {
      ...model,
      credentialBindingId: null,
      credentialBindingVersion: null,
      credentialGroupId: null,
      credentialGroupName: null,
      credentialGroupVersionId: null,
      credentialGroupVersion: null,
    }
    let resolveRefreshedCandidates!: (value: typeof providerRuntime) => void
    const refreshedCandidates = new Promise<typeof providerRuntime>(
      (resolve) => {
        resolveRefreshedCandidates = resolve
      }
    )
    let managementRequests = 0
    apiMocks.getCanvasProviderConfiguration.mockImplementation((query) => {
      if (query.modelScope !== 'GROUP_MANAGEMENT') {
        return Promise.resolve(providerRuntime)
      }
      managementRequests += 1
      return managementRequests === 1
        ? Promise.resolve(providerRuntime)
        : refreshedCandidates
    })

    renderProviderConfiguration()
    await screen.findByText('Provider API Key groups')
    fireEvent.click(
      screen.getByRole('button', { name: 'Manage API Key group' })
    )
    let drawer = screen.getByRole('dialog', { name: 'Manage API Key group' })
    expect(
      await within(drawer).findByLabelText('Select model Image A')
    ).toBeChecked()
    fireEvent.click(within(drawer).getByRole('button', { name: 'Cancel' }))

    fireEvent.click(
      screen.getByRole('button', { name: 'Manage API Key group' })
    )
    drawer = screen.getByRole('dialog', { name: 'Manage API Key group' })
    expect(within(drawer).getByText('Loading')).toBeVisible()
    expect(
      within(drawer).queryByLabelText('Select model Image A')
    ).not.toBeInTheDocument()

    await act(async () => {
      resolveRefreshedCandidates({
        ...providerRuntime,
        models: {
          ...providerRuntime.models,
          items: [unboundModel],
        },
      })
    })

    await waitFor(() =>
      expect(
        within(drawer).getByLabelText('Select model Image A')
      ).not.toBeChecked()
    )
  })

  it('selects and clears every selectable API Key group model regardless of filtering', async () => {
    apiMocks.getCanvasProviderConfiguration.mockImplementation((query) =>
      Promise.resolve(
        query.modelScope === 'GROUP_MANAGEMENT'
          ? {
              ...providerRuntime,
              models: {
                page: 1,
                pageSize: 100,
                total: 2,
                items: [model, secondModel],
              },
            }
          : providerRuntime
      )
    )

    renderProviderConfiguration()
    await screen.findByText('Provider API Key groups')
    fireEvent.click(
      screen.getByRole('button', { name: 'Manage API Key group' })
    )
    const drawer = screen.getByRole('dialog', { name: 'Manage API Key group' })
    expect(
      await within(drawer).findByLabelText('Select model Image A')
    ).toBeChecked()
    expect(
      within(drawer).getByLabelText('Select model Image B')
    ).not.toBeChecked()

    for (const identityQuery of [
      'Catalog Image B',
      'image-b',
      'provider-image-b',
    ]) {
      fireEvent.change(within(drawer).getByLabelText('Filter models'), {
        target: { value: identityQuery },
      })
      expect(
        within(drawer).getByLabelText('Select model Image B')
      ).toBeVisible()
      expect(
        within(drawer).queryByLabelText('Select model Image A')
      ).not.toBeInTheDocument()
    }

    fireEvent.change(within(drawer).getByLabelText('Filter models'), {
      target: { value: 'provider-image-a-alt' },
    })
    expect(within(drawer).getByLabelText('Select model Image A')).toBeVisible()
    expect(
      within(drawer).queryByLabelText('Select model Image B')
    ).not.toBeInTheDocument()

    fireEvent.change(within(drawer).getByLabelText('Filter models'), {
      target: { value: 'Image A' },
    })
    expect(
      within(drawer).queryByLabelText('Select model Image B')
    ).not.toBeInTheDocument()
    fireEvent.click(within(drawer).getByRole('button', { name: 'Select all' }))
    fireEvent.change(within(drawer).getByLabelText('Filter models'), {
      target: { value: '' },
    })
    expect(within(drawer).getByLabelText('Select model Image A')).toBeChecked()
    expect(within(drawer).getByLabelText('Select model Image B')).toBeChecked()

    fireEvent.click(within(drawer).getByRole('button', { name: 'Clear all' }))
    expect(
      within(drawer).getByLabelText('Select model Image A')
    ).not.toBeChecked()
    expect(
      within(drawer).getByLabelText('Select model Image B')
    ).not.toBeChecked()
  })

  it('loads every candidate page before initializing API Key group bindings', async () => {
    const candidates = Array.from({ length: 101 }, (_, index) => ({
      ...secondModel,
      id: `candidate-${index + 1}`,
      modelKey: `candidate-${index + 1}`,
      effectiveDisplayName: `Candidate ${index + 1}`,
      catalogDefaultName: `Catalog Candidate ${index + 1}`,
      executionTargets: [
        {
          id: `execution-target-candidate-${index + 1}`,
          upstreamModelId: `provider-candidate-${index + 1}`,
        },
      ],
      ...(index === 100
        ? {
            credentialBindingId: 'binding-on-page-two',
            credentialBindingVersion: 3,
            credentialGroupId:
              providerRuntime.credentialGroups[0].credentialGroupId,
            credentialGroupName: providerRuntime.credentialGroups[0].name,
            credentialGroupVersionId: providerRuntime.credentialGroups[0].id,
            credentialGroupVersion: 1,
          }
        : {}),
    }))
    apiMocks.getCanvasProviderConfiguration.mockImplementation((query) => {
      if (query.modelScope !== 'GROUP_MANAGEMENT') {
        return Promise.resolve(providerRuntime)
      }
      const start = (query.page - 1) * query.pageSize
      return Promise.resolve({
        ...providerRuntime,
        models: {
          page: query.page,
          pageSize: query.pageSize,
          total: candidates.length,
          items: candidates.slice(start, start + query.pageSize),
        },
      })
    })

    renderProviderConfiguration()
    await screen.findByText('Provider API Key groups')
    fireEvent.click(
      await screen.findByRole('button', { name: 'Manage API Key group' })
    )

    const drawer = screen.getByRole('dialog', { name: 'Manage API Key group' })
    expect(
      await within(drawer).findByLabelText('Select model Candidate 101')
    ).toBeChecked()
    expect(apiMocks.getCanvasProviderConfiguration).toHaveBeenCalledWith(
      expect.objectContaining({
        modelScope: 'GROUP_MANAGEMENT',
        page: 2,
        pageSize: 100,
      }),
      expect.anything()
    )
  })

  it('shows one current model while requiring explicit cleanup of its older binding', async () => {
    const oldModel = {
      ...model,
      id: '85000000-0000-7000-8000-000000000010',
      modelVersion: 1,
      isLatestVersion: false,
      isSelectable: false,
    }
    const currentModel = {
      ...model,
      id: '85000000-0000-7000-8000-000000000011',
      modelVersion: 2,
      credentialBindingId: null,
      credentialBindingVersion: null,
      credentialGroupId: null,
      credentialGroupName: null,
      credentialGroupVersionId: null,
      credentialGroupVersion: null,
    }
    apiMocks.getCanvasProviderConfiguration.mockImplementation((query) =>
      Promise.resolve(
        query.modelScope === 'GROUP_MANAGEMENT'
          ? {
              ...providerRuntime,
              models: {
                ...providerRuntime.models,
                total: 2,
                items: [oldModel, currentModel],
              },
            }
          : providerRuntime
      )
    )

    renderProviderConfiguration()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Manage API Key group' })
    )
    const drawer = screen.getByRole('dialog', { name: 'Manage API Key group' })
    expect(
      await within(drawer).findByText('Model bindings requiring cleanup')
    ).toBeVisible()
    expect(
      within(drawer).getAllByLabelText('Select model Image A')
    ).toHaveLength(1)
    fireEvent.click(within(drawer).getByLabelText('Select model Image A'))
    expect(
      within(drawer).getByRole('button', { name: 'Preview changes' })
    ).toBeDisabled()
    fireEvent.click(
      within(drawer).getByRole('checkbox', {
        name: 'Retire these model bindings',
      })
    )
    fireEvent.click(
      within(drawer).getByRole('button', { name: 'Preview changes' })
    )
    const confirmation = await screen.findByRole('alertdialog')
    expect(confirmation).toHaveTextContent('Retire model binding')
    expect(
      within(confirmation).getAllByRole('button', {
        name: 'View model identity',
      })
    ).toHaveLength(2)
    fireEvent.click(
      within(confirmation).getByRole('button', { name: 'Confirm publication' })
    )
    await waitFor(() =>
      expect(
        apiMocks.publishCanvasCredentialGroupManagement
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          customerModelIds: [currentModel.id],
          expectedBindings: expect.arrayContaining([
            expect.objectContaining({ customerModelId: oldModel.id }),
            expect.objectContaining({ customerModelId: currentModel.id }),
          ]),
        })
      )
    )
  })

  it('keeps another group’s current binding unselected during a group name edit', async () => {
    const oldModel = {
      ...model,
      isLatestVersion: false,
      isSelectable: false,
    }
    const currentModel = {
      ...model,
      id: '85000000-0000-7000-8000-000000000011',
      modelVersion: 2,
      credentialGroupId: '85000000-0000-7000-8000-000000000012',
      credentialGroupName: 'Other group',
      credentialGroupVersionId: '85000000-0000-7000-8000-000000000013',
    }
    apiMocks.getCanvasProviderConfiguration.mockImplementation((query) =>
      Promise.resolve(
        query.modelScope === 'GROUP_MANAGEMENT'
          ? {
              ...providerRuntime,
              models: {
                ...providerRuntime.models,
                total: 2,
                items: [oldModel, currentModel],
              },
            }
          : providerRuntime
      )
    )

    renderProviderConfiguration()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Manage API Key group' })
    )
    const drawer = screen.getByRole('dialog', { name: 'Manage API Key group' })
    expect(
      await within(drawer).findByText('Model bindings requiring cleanup')
    ).toBeVisible()
    expect(
      within(drawer).getByLabelText('Select model Image A')
    ).not.toBeChecked()
    fireEvent.change(within(drawer).getByLabelText('API Key group'), {
      target: { value: 'Primary renamed' },
    })
    fireEvent.click(
      within(drawer).getByRole('checkbox', {
        name: 'Retire these model bindings',
      })
    )
    fireEvent.click(
      within(drawer).getByRole('button', { name: 'Preview changes' })
    )
    const confirmation = await screen.findByRole('alertdialog')
    expect(confirmation).not.toHaveTextContent('Move binding')
    fireEvent.click(
      within(confirmation).getByRole('button', { name: 'Confirm publication' })
    )
    await waitFor(() =>
      expect(
        apiMocks.publishCanvasCredentialGroupManagement
      ).toHaveBeenCalledWith(expect.objectContaining({ customerModelIds: [] }))
    )
  })

  it('renders paged secret-free API Key group changes from the changes endpoint', async () => {
    apiMocks.getCanvasProviderCredentialGroupChanges.mockResolvedValue({
      page: 1,
      pageSize: 20,
      total: 1,
      items: [
        {
          id: 'change-1',
          occurredAt: '2026-09-04T01:00:00.000Z',
          operator: 'Platform Admin',
          type: 'MODEL_REBOUND',
          outcome: 'SUCCESS',
          reason: 'move workload',
          changes: [
            {
              type: 'MODEL_REBOUND',
              displayNameSnapshot: 'Image A',
              fromGroup: 'Legacy',
              toGroup: 'Primary',
            },
            { type: 'KEY_REPLACED' },
          ],
        },
      ],
    })
    renderProviderConfiguration()
    await screen.findByText('Provider API Key groups')
    fireEvent.click(screen.getByRole('button', { name: 'View change history' }))
    const drawer = screen.getByRole('dialog', { name: 'Change history' })
    expect(
      await within(drawer).findByText('Image A: Legacy → Primary')
    ).toBeVisible()
    expect(within(drawer).getByText('API Key replaced')).toBeVisible()
    expect(within(drawer).getByText(/move workload/)).toBeVisible()
    expect(
      apiMocks.getCanvasProviderCredentialGroupChanges
    ).toHaveBeenCalledWith(
      providerRuntime.credentialGroups[0].credentialGroupId,
      { page: 1, pageSize: 20 },
      expect.anything()
    )
    expect(
      within(drawer).queryByRole('button', { name: 'Previous' })
    ).not.toBeInTheDocument()
    expect(
      within(drawer).queryByRole('button', { name: 'Next' })
    ).not.toBeInTheDocument()
    expect(
      within(drawer).queryByRole('button', {
        name: 'Load older change records',
      })
    ).not.toBeInTheDocument()
  })

  it('keeps visible change records when older loading fails and appends the next page on retry', async () => {
    const change = (id: string) => ({
      id,
      occurredAt: '2026-09-04T01:00:00.000Z',
      operator: 'Platform Admin',
      type: 'KEY_REPLACED',
      outcome: 'SUCCESS',
      reason: `reason-${id}`,
      changes: [{ type: 'KEY_REPLACED' }],
    })
    let olderAttempt = 0
    apiMocks.getCanvasProviderCredentialGroupChanges.mockImplementation(
      (_groupId: string, query: { page: number }) => {
        if (query.page === 1) {
          return Promise.resolve({
            page: 1,
            pageSize: 20,
            total: 21,
            items: [
              change('A'),
              ...Array.from({ length: 19 }, (_, index) =>
                change(String(index + 2))
              ),
            ],
          })
        }
        olderAttempt += 1
        if (olderAttempt === 1) return Promise.reject(new Error('temporary'))
        return Promise.resolve({
          page: 2,
          pageSize: 20,
          total: 21,
          items: [change('Z')],
        })
      }
    )
    renderProviderConfiguration()
    await screen.findByText('Provider API Key groups')
    fireEvent.click(screen.getByRole('button', { name: 'View change history' }))
    const drawer = screen.getByRole('dialog', { name: 'Change history' })
    const firstRecord = (await within(drawer).findByText(/reason-A/)).closest(
      'article'
    )
    expect(within(drawer).getByText('1–20 of 21')).toBeVisible()

    fireEvent.click(
      within(drawer).getByRole('button', { name: 'Load older change records' })
    )
    expect(await within(drawer).findByRole('alert')).toHaveTextContent(
      'Unable to load change history'
    )
    expect(firstRecord).toBeInTheDocument()

    fireEvent.click(
      within(drawer).getByRole('button', { name: 'Load older change records' })
    )
    expect(await within(drawer).findByText(/reason-Z/)).toBeVisible()
    expect(
      within(drawer)
        .getByText(/reason-A/)
        .closest('article')
    ).toBe(firstRecord)
    expect(
      within(drawer).queryByRole('button', {
        name: 'Load older change records',
      })
    ).not.toBeInTheDocument()
    expect(
      apiMocks.getCanvasProviderCredentialGroupChanges
    ).toHaveBeenCalledWith(
      providerRuntime.credentialGroups[0].credentialGroupId,
      { page: 2, pageSize: 20 },
      expect.anything()
    )
  })

  it('collects the optional management reason in confirmation and retains it after failure', async () => {
    apiMocks.publishCanvasCredentialGroupManagement.mockRejectedValue({
      response: { data: { code: 'PREVIEW_STALE' } },
    })
    renderProviderConfiguration()
    await screen.findByText('Provider API Key groups')
    fireEvent.click(
      screen.getByRole('button', { name: 'Manage API Key group' })
    )
    const drawer = screen.getByRole('dialog', { name: 'Manage API Key group' })
    expect(
      within(drawer).queryByLabelText('Reason (optional)')
    ).not.toBeInTheDocument()
    await within(drawer).findByText('Image A')
    fireEvent.change(within(drawer).getByLabelText('API Key group'), {
      target: { value: 'Primary updated' },
    })
    fireEvent.click(
      within(drawer).getByRole('button', { name: 'Preview changes' })
    )
    const confirmation = await screen.findByRole('alertdialog')
    fireEvent.change(within(confirmation).getByLabelText('Reason (optional)'), {
      target: { value: '  reviewed failure  ' },
    })
    fireEvent.click(
      within(confirmation).getByRole('button', { name: 'Confirm publication' })
    )
    await waitFor(() =>
      expect(
        apiMocks.publishCanvasCredentialGroupManagement
      ).toHaveBeenCalledWith(
        expect.objectContaining({ reason: 'reviewed failure' })
      )
    )
    expect(
      within(confirmation).getByLabelText('Reason (optional)')
    ).toHaveValue('  reviewed failure  ')
  })

  it('accepts a 255-character management reason and rejects 256 characters', async () => {
    apiMocks.publishCanvasCredentialGroupManagement.mockRejectedValue({
      response: { data: { code: 'PREVIEW_STALE' } },
    })
    renderProviderConfiguration()
    await screen.findByText('Provider API Key groups')
    fireEvent.click(
      screen.getByRole('button', { name: 'Manage API Key group' })
    )
    const drawer = screen.getByRole('dialog', { name: 'Manage API Key group' })
    await within(drawer).findByText('Image A')
    fireEvent.change(within(drawer).getByLabelText('API Key group'), {
      target: { value: 'Primary updated' },
    })
    fireEvent.click(
      within(drawer).getByRole('button', { name: 'Preview changes' })
    )
    const confirmation = await screen.findByRole('alertdialog')
    const reason = within(confirmation).getByLabelText('Reason (optional)')
    fireEvent.change(reason, { target: { value: 'x'.repeat(255) } })
    fireEvent.click(
      within(confirmation).getByRole('button', { name: 'Confirm publication' })
    )
    await waitFor(() =>
      expect(
        apiMocks.publishCanvasCredentialGroupManagement
      ).toHaveBeenCalledTimes(1)
    )
    fireEvent.change(reason, { target: { value: 'x'.repeat(256) } })
    fireEvent.click(
      within(confirmation).getByRole('button', { name: 'Confirm publication' })
    )
    expect(
      await within(confirmation).findByText('Use no more than 255 characters')
    ).toBeVisible()
    expect(
      apiMocks.publishCanvasCredentialGroupManagement
    ).toHaveBeenCalledTimes(1)
  })

  it('switches to archived groups without retaining an active group and restores the selected group', async () => {
    const archivedRuntime = {
      ...providerRuntime,
      credentialGroups: [
        {
          ...providerRuntime.credentialGroups[0],
          lifecycleStatus: 'ARCHIVED',
          archivedAt: '2026-09-04T02:00:00.000Z',
          boundModelCount: 0,
        },
      ],
      models: { page: 1, pageSize: 20, total: 0, items: [] },
    }
    apiMocks.getCanvasProviderConfiguration.mockImplementation((query) =>
      Promise.resolve(
        query.credentialGroupStatus === 'ARCHIVED'
          ? archivedRuntime
          : providerRuntime
      )
    )
    apiMocks.restoreCanvasCredentialGroup.mockResolvedValue({})
    renderProviderConfiguration({
      providerId: providerRuntime.providers[0].id,
      credentialGroupId: providerRuntime.credentialGroups[0].credentialGroupId,
    })
    await screen.findByText('Provider API Key groups')
    fireEvent.click(screen.getByText('Show archived API Key groups'))
    expect(
      await screen.findByRole('button', { name: 'Restore API Key group' })
    ).toBeVisible()
    expect(apiMocks.getCanvasProviderConfiguration).toHaveBeenCalledWith(
      expect.objectContaining({ credentialGroupStatus: 'ARCHIVED' }),
      expect.anything()
    )
    const archivedQuery = apiMocks.getCanvasProviderConfiguration.mock.calls
      .map(([query]) => query)
      .find((query) => query.credentialGroupStatus === 'ARCHIVED')
    expect(archivedQuery).not.toHaveProperty('credentialGroupId')
    expect(archivedQuery).not.toHaveProperty('credentialGroupVersionId')
    expect(archivedQuery).not.toHaveProperty('modelId')
    fireEvent.click(
      screen.getByRole('button', { name: 'Restore API Key group' })
    )
    const confirmation = await screen.findByRole('dialog', {
      name: 'Restore API Key group',
    })
    fireEvent.click(
      within(confirmation).getByRole('button', { name: 'Confirm restore' })
    )
    await waitFor(() =>
      expect(apiMocks.restoreCanvasCredentialGroup).toHaveBeenCalled()
    )
  })

  it('shows task media directly without a nested tab', async () => {
    renderRuntime()

    const taskMediaBucket = await screen.findByText('canvas-uat-task-media')
    expect(taskMediaBucket.closest('[data-slot="card"]')).toHaveAttribute(
      'data-size',
      'default'
    )
    const taskMediaCard = taskMediaBucket.closest('[data-slot="card"]')
    expect(
      within(taskMediaCard as HTMLElement)
        .getByText('Version 1')
        .closest('[data-slot="badge"]')
    ).toHaveAttribute('data-variant', 'secondary')
    expect(screen.queryByText('Runtime storage')).not.toBeInTheDocument()
    expect(
      screen.queryByText(
        'Task media and database backups use independent buckets, credentials, publications, and connection checks.'
      )
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText('Current environment: UAT')
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('combobox', { name: 'Environment' })
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('tab')).not.toBeInTheDocument()
    expect(screen.queryByRole('tabpanel')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('tab', { name: 'Database backups' })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('form', {
        name: 'Publish task media configuration',
      })
    ).not.toBeInTheDocument()
    expect(screen.queryByText('canvas-uat-db-backups')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('form', {
        name: 'Publish database backup configuration',
      })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByLabelText('Database backup bucket')
    ).not.toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('button', { name: 'Update configuration' })
    )
    expect(
      screen.getByRole('form', { name: 'Publish task media configuration' })
    ).toBeVisible()
    expect(screen.queryByText(/^v[12]$/)).not.toBeInTheDocument()
  })

  it('uses a right-side credential sheet with fixed schemes and one API key', async () => {
    renderProviderConfiguration()

    fireEvent.click(
      await screen.findByRole('button', { name: 'Add API Key group' })
    )
    const editor = await screen.findByRole('form', {
      name: 'Publish provider API Key group',
    })
    expect(
      screen.getByRole('dialog', { name: 'Add API Key group' })
    ).toBeVisible()

    expect(within(editor).getByLabelText('API provider')).toHaveValue('')
    expect(within(editor).queryByText('bearerAuth')).not.toBeInTheDocument()
    fireEvent.change(within(editor).getByLabelText('API provider'), {
      target: { value: providerRuntime.providers[0].id },
    })
    expect(within(editor).getByText('bearerAuth')).toBeVisible()
    expect(within(editor).getByText('googleApiKey')).toBeVisible()
    expect(within(editor).getAllByLabelText('API Key')).toHaveLength(1)
    fireEvent.change(within(editor).getByLabelText('API Key'), {
      target: { value: 'must-not-cross-providers' },
    })
    fireEvent.change(within(editor).getByLabelText('API provider'), {
      target: { value: '' },
    })
    expect(within(editor).getByLabelText('API Key')).toHaveValue('')
    fireEvent.change(within(editor).getByLabelText('API Key group'), {
      target: { value: 'Unsaved group' },
    })
    expect(within(editor).getByRole('button', { name: 'Next' })).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    const discardDialog = await screen.findByRole('dialog', {
      name: 'Discard unsaved changes?',
    })
    fireEvent.click(
      within(discardDialog).getByRole('button', { name: 'Cancel' })
    )
    expect(
      screen.getByRole('dialog', { name: 'Add API Key group' })
    ).toBeVisible()
    fireEvent.click(within(editor).getByRole('button', { name: 'Cancel' }))
    fireEvent.click(
      within(
        await screen.findByRole('dialog', {
          name: 'Discard unsaved changes?',
        })
      ).getByRole('button', { name: 'Discard changes' })
    )
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Add API Key group' })
      ).not.toBeInTheDocument()
    )
    expect(screen.getByRole('combobox', { name: 'API provider' })).toHaveValue(
      providerRuntime.providers[0].id
    )
  })

  it('shows specific credential errors and links them to their controls', async () => {
    renderProviderConfiguration()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Add API Key group' })
    )
    const editor = await screen.findByRole('form', {
      name: 'Publish provider API Key group',
    })
    fireEvent.click(within(editor).getByRole('button', { name: 'Next' }))

    const apiKey = within(editor).getByLabelText('API Key')
    const requiredError = await within(editor).findByText('Enter an API Key')
    expect(apiKey).toHaveAttribute('aria-invalid', 'true')
    expect(apiKey).toHaveAttribute('aria-describedby', requiredError.id)

    fireEvent.change(within(editor).getByLabelText('API Key group'), {
      target: { value: 'x'.repeat(192) },
    })
    expect(
      await within(editor).findByText('Use no more than 191 characters')
    ).toBeVisible()
    expect(screen.getByTestId('navigation-guard')).toHaveAttribute(
      'data-active',
      'true'
    )
  })

  it('omits an empty optional reason and retains publication confirmation after failure', async () => {
    apiMocks.publishCanvasProviderCredentialGroup.mockRejectedValue({
      response: { data: { code: 'IDEMPOTENCY_CONFLICT' } },
    })
    renderProviderConfiguration()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Add API Key group' })
    )
    const editor = await screen.findByRole('form', {
      name: 'Publish provider API Key group',
    })
    expect(
      within(editor).getByRole('option', { name: 'Provider A' })
    ).toBeVisible()
    expect(within(editor).queryByText('hfsyapi')).not.toBeInTheDocument()
    fireEvent.change(within(editor).getByLabelText('API provider'), {
      target: { value: providerRuntime.providers[0].id },
    })
    fireEvent.change(within(editor).getByLabelText('API Key group'), {
      target: { value: 'No reason group' },
    })
    fireEvent.change(within(editor).getByLabelText('API Key'), {
      target: { value: 'not-rendered-secret' },
    })
    fireEvent.click(within(editor).getByRole('button', { name: 'Next' }))
    const confirmation = await screen.findByRole('alertdialog')
    expect(confirmation).toHaveTextContent('Provider A')
    expect(confirmation).not.toHaveTextContent('hfsyapi')
    fireEvent.click(
      within(confirmation).getByRole('button', { name: 'Confirm publication' })
    )
    await waitFor(() =>
      expect(apiMocks.publishCanvasProviderCredentialGroup).toHaveBeenCalled()
    )
    expect(
      apiMocks.publishCanvasProviderCredentialGroup.mock.calls[0]?.[0]
    ).not.toHaveProperty('reason')
    expect(screen.getByRole('alertdialog')).toBeVisible()
    expect(within(editor).getByLabelText('API Key group')).toHaveValue(
      'No reason group'
    )
  })

  it('returns to the form and marks the name when the provider already has a group with it', async () => {
    apiMocks.publishCanvasProviderCredentialGroup.mockRejectedValue({
      response: {
        data: {
          code: 'CREDENTIAL_GROUP_NAME_TAKEN',
          details: { field: 'name' },
        },
      },
    })
    renderProviderConfiguration()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Add API Key group' })
    )
    const editor = await screen.findByRole('form', {
      name: 'Publish provider API Key group',
    })
    fireEvent.change(within(editor).getByLabelText('API provider'), {
      target: { value: providerRuntime.providers[0].id },
    })
    fireEvent.change(within(editor).getByLabelText('API Key group'), {
      target: { value: 'Taken group' },
    })
    fireEvent.change(within(editor).getByLabelText('API Key'), {
      target: { value: 'not-rendered-secret' },
    })
    fireEvent.click(within(editor).getByRole('button', { name: 'Next' }))
    fireEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Confirm publication',
      })
    )
    const message = await within(editor).findByText(
      'This API provider already has an API Key group with this name. Use another name, or edit the existing group.'
    )
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    const name = within(editor).getByLabelText('API Key group')
    expect(name).toHaveAttribute('aria-invalid', 'true')
    expect(name).toHaveAttribute('aria-describedby', message.id)
  })

  it('reviews the exact drawer owner and selects the newly created group', async () => {
    const secondProviderId = '85000000-0000-7000-8000-000000000020'
    const newGroupId = '85000000-0000-7000-8000-000000000021'
    apiMocks.getCanvasProviderConfiguration.mockResolvedValue({
      ...providerRuntime,
      providers: [
        ...providerRuntime.providers,
        {
          id: secondProviderId,
          code: 'provider-b',
          name: 'Provider B',
          credentialSchemes: ['bearerAuth'],
        },
      ],
      credentialGroups: [
        ...providerRuntime.credentialGroups,
        {
          ...providerRuntime.credentialGroups[0],
          id: '85000000-0000-7000-8000-000000000022',
          credentialGroupId: newGroupId,
          providerId: secondProviderId,
          providerCode: 'provider-b',
          name: 'New group',
          boundModelCount: 0,
        },
      ],
    })
    apiMocks.publishCanvasProviderCredentialGroup.mockResolvedValue({
      providerId: secondProviderId,
      credentialGroupId: newGroupId,
    })
    renderProviderConfiguration()

    fireEvent.click(
      await screen.findByRole('button', { name: 'Add API Key group' })
    )
    const editor = await screen.findByRole('form', {
      name: 'Publish provider API Key group',
    })
    fireEvent.change(within(editor).getByLabelText('API provider'), {
      target: { value: secondProviderId },
    })
    fireEvent.change(within(editor).getByLabelText('API Key group'), {
      target: { value: 'New group' },
    })
    fireEvent.change(within(editor).getByLabelText('API Key'), {
      target: { value: 'never-show-this-secret' },
    })
    fireEvent.change(within(editor).getByLabelText('Reason (optional)'), {
      target: { value: 'create dedicated group' },
    })
    fireEvent.click(within(editor).getByRole('button', { name: 'Next' }))

    const review = await screen.findByRole('alertdialog')
    expect(review).toHaveTextContent('Provider B')
    expect(review).not.toHaveTextContent('provider-b')
    expect(review).toHaveTextContent('New group')
    expect(review).not.toHaveTextContent('never-show-this-secret')
    fireEvent.click(
      within(review).getByRole('button', { name: 'Confirm publication' })
    )

    await waitFor(() =>
      expect(
        screen.getByRole('combobox', { name: 'API provider' })
      ).toHaveValue(secondProviderId)
    )
    expect(screen.getByRole('combobox', { name: 'API Key group' })).toHaveValue(
      newGroupId
    )
  })

  it('uses only the provider and API Key group navigation target', async () => {
    renderProviderConfiguration({
      providerId: providerRuntime.providers[0].id,
      credentialGroupId: providerRuntime.credentialGroups[0].credentialGroupId,
    })

    await screen.findByText('Provider API Key groups')
    expect(screen.getByRole('combobox', { name: 'API provider' })).toHaveValue(
      providerRuntime.providers[0].id
    )
    expect(screen.getByRole('combobox', { name: 'API Key group' })).toHaveValue(
      providerRuntime.credentialGroups[0].credentialGroupId
    )
    expect(apiMocks.getCanvasProviderConfiguration).toHaveBeenCalledWith(
      expect.objectContaining({
        providerId: providerRuntime.providers[0].id,
        credentialGroupId:
          providerRuntime.credentialGroups[0].credentialGroupId,
        modelScope: 'BOUND_TO_GROUP',
      }),
      expect.anything()
    )
    const query = apiMocks.getCanvasProviderConfiguration.mock.calls.at(-1)?.[0]
    expect(query).not.toHaveProperty('modelId')
    expect(query).not.toHaveProperty('credentialGroupVersionId')
    expect(
      screen.queryByRole('form', { name: /Publish model.*bindings/ })
    ).not.toBeInTheDocument()
  })

  it('leaves API Key group selection open for a provider-only target', async () => {
    renderProviderConfiguration({
      providerId: providerRuntime.providers[0].id,
    })

    const group = await screen.findByRole('combobox', {
      name: 'API Key group',
    })
    expect(group).toHaveValue('')
    fireEvent.change(group, {
      target: { value: providerRuntime.credentialGroups[0].credentialGroupId },
    })
    await waitFor(() =>
      expect(group).toHaveValue(
        providerRuntime.credentialGroups[0].credentialGroupId
      )
    )
  })

  it('protects a dirty task media draft when cancelling from its footer', async () => {
    renderRuntime()
    await screen.findByText('canvas-uat-task-media')
    fireEvent.click(
      screen.getByRole('button', { name: 'Update configuration' })
    )
    const form = screen.getByRole('form', {
      name: 'Publish task media configuration',
    })
    fireEvent.change(within(form).getByLabelText('Reason (optional)'), {
      target: { value: 'Keep this draft' },
    })
    fireEvent.click(within(form).getByRole('button', { name: 'Cancel' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(within(form).getByLabelText('Reason (optional)')).toHaveValue(
      'Keep this draft'
    )
    fireEvent.click(within(form).getByRole('button', { name: 'Cancel' }))
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Discard changes',
      })
    )
    expect(
      screen.queryByRole('form', {
        name: 'Publish task media configuration',
      })
    ).not.toBeInTheDocument()
    fireEvent.click(
      screen.getByRole('button', { name: 'Update configuration' })
    )
    expect(
      within(
        screen.getByRole('form', {
          name: 'Publish task media configuration',
        })
      ).getByLabelText('Reason (optional)')
    ).toHaveValue('')
    expect(apiMocks.publishCanvasTaskMediaStorage).not.toHaveBeenCalled()
  })

  it('disables storage footer actions while the confirmed publication is pending', async () => {
    apiMocks.publishCanvasTaskMediaStorage.mockReturnValue(
      new Promise(() => {})
    )
    renderRuntime()
    await screen.findByText('canvas-uat-task-media')
    fireEvent.click(
      screen.getByRole('button', { name: 'Update configuration' })
    )
    const form = screen.getByRole('form', {
      name: 'Publish task media configuration',
    })
    for (const [label, value] of [
      ['Endpoint', 'https://example.r2.cloudflarestorage.com'],
      ['Bucket', 'uat-task-media'],
      ['Access key ID', 'mock-access'],
      ['Secret access key', 'mock-secret'],
      ['Reason (optional)', 'Mock publication'],
    ] as const) {
      fireEvent.change(within(form).getByLabelText(label), {
        target: { value },
      })
    }
    fireEvent.click(
      within(form).getByRole('button', {
        name: 'Review task media publication',
      })
    )
    const review = await screen.findByRole('alertdialog')
    fireEvent.click(
      within(review).getByRole('button', { name: 'Confirm publication' })
    )
    await waitFor(() =>
      expect(apiMocks.publishCanvasTaskMediaStorage).toHaveBeenCalledTimes(1)
    )
    expect(
      within(form).getByRole('button', { name: 'Cancel', hidden: true })
    ).toBeDisabled()
    expect(
      within(form).getByRole('button', {
        name: 'Review task media publication',
        hidden: true,
      })
    ).toBeDisabled()
  })

  it('prefills published task-media values and preserves credentials when only retention changes', async () => {
    apiMocks.publishCanvasTaskMediaStorage.mockResolvedValue({})
    renderRuntime()
    await screen.findByText('canvas-uat-task-media')
    fireEvent.click(
      screen.getByRole('button', { name: 'Update configuration' })
    )
    const form = screen.getByRole('form', {
      name: 'Publish task media configuration',
    })

    expect(within(form).getByLabelText('Endpoint')).toHaveValue(
      runtime.taskMedia.endpoint
    )
    expect(within(form).getByLabelText('Bucket')).toHaveValue(
      runtime.taskMedia.bucket
    )
    expect(within(form).getByLabelText('Access key ID')).toHaveValue(
      runtime.taskMedia.accessKeyId
    )
    expect(within(form).getByLabelText('Secret access key')).toHaveValue('')
    expect(
      within(form).getByRole('button', {
        name: 'Review task media publication',
      })
    ).toBeDisabled()

    fireEvent.change(within(form).getByLabelText('Output retention hours'), {
      target: { value: '96' },
    })
    fireEvent.click(
      within(form).getByRole('button', {
        name: 'Review task media publication',
      })
    )
    const review = await screen.findByRole('alertdialog')
    expect(within(review).getByText('72 → 96')).toBeVisible()
    fireEvent.click(
      within(review).getByRole('button', { name: 'Confirm publication' })
    )
    await waitFor(() =>
      expect(apiMocks.publishCanvasTaskMediaStorage).toHaveBeenCalledWith({
        outputRetentionHours: 96,
      })
    )
    expect(
      apiMocks.publishCanvasTaskMediaStorage.mock.calls[0]?.[0]
    ).not.toHaveProperty('mediaCredentials')
  })
  it('publishes the withdrawal image retention hours with their day count', async () => {
    apiMocks.publishCanvasTaskMediaStorage.mockResolvedValue({})
    renderRuntime()
    await screen.findByText('canvas-uat-task-media')
    fireEvent.click(
      screen.getByRole('button', { name: 'Update configuration' })
    )
    const form = screen.getByRole('form', {
      name: 'Publish task media configuration',
    })

    expect(within(form).getByLabelText('Endpoint')).toHaveValue(
      runtime.taskMedia.endpoint
    )
    expect(within(form).getByLabelText('Bucket')).toHaveValue(
      runtime.taskMedia.bucket
    )
    expect(within(form).getByLabelText('Access key ID')).toHaveValue(
      runtime.taskMedia.accessKeyId
    )
    expect(within(form).getByLabelText('Secret access key')).toHaveValue('')
    expect(
      within(form).getByRole('button', {
        name: 'Review task media publication',
      })
    ).toBeDisabled()

    fireEvent.change(
      within(form).getByLabelText('Payment proof retention hours'),
      { target: { value: '720' } }
    )
    expect(within(form).getByText(/= 30 days/u)).toBeVisible()
    fireEvent.click(
      within(form).getByRole('button', {
        name: 'Review task media publication',
      })
    )
    const review = await screen.findByRole('alertdialog')
    expect(within(review).getByText('2160 → 720')).toBeVisible()
    fireEvent.click(
      within(review).getByRole('button', { name: 'Confirm publication' })
    )
    await waitFor(() =>
      expect(apiMocks.publishCanvasTaskMediaStorage).toHaveBeenCalledWith({
        agentFileRetentionHours: 720,
      })
    )
  })
  it('switches the download acceleration address on with the published driver settings', async () => {
    apiMocks.publishCanvasTaskMediaStorage.mockResolvedValue({})
    renderRuntime()
    await screen.findByText('canvas-uat-task-media')
    fireEvent.click(
      screen.getByRole('button', { name: 'Update configuration' })
    )
    const form = screen.getByRole('form', {
      name: 'Publish task media configuration',
    })
    const address = within(form).getByLabelText('Download acceleration address')
    expect(address).toHaveValue('')
    expect(address).toHaveAccessibleDescription(
      'Leave blank to download directly from storage; when set, clients download results through this address.'
    )

    fireEvent.change(address, {
      target: { value: 'https://media-uat.example.com/' },
    })
    fireEvent.click(
      within(form).getByRole('button', {
        name: 'Review task media publication',
      })
    )
    const review = await screen.findByRole('alertdialog')
    expect(
      within(review).getByText('Not configured → https://media-uat.example.com')
    ).toBeVisible()
    fireEvent.click(
      within(review).getByRole('button', { name: 'Confirm publication' })
    )
    await waitFor(() =>
      expect(apiMocks.publishCanvasTaskMediaStorage).toHaveBeenCalledWith({
        driverConfig: {
          ...runtime.taskMedia.driverConfig,
          downloadEndpoint: 'https://media-uat.example.com',
        },
      })
    )
  })
  it('switches the download acceleration address off when it is cleared', async () => {
    apiMocks.getCanvasRuntimeConfiguration.mockResolvedValue({
      ...runtime,
      taskMedia: {
        ...runtime.taskMedia,
        driverConfig: {
          ...runtime.taskMedia.driverConfig,
          downloadEndpoint: 'https://media-uat.example.com',
        },
      },
    })
    apiMocks.publishCanvasTaskMediaStorage.mockResolvedValue({})
    renderRuntime()
    expect(
      await screen.findByText(
        /Download acceleration address: https:\/\/media-uat\.example\.com/u
      )
    ).toBeVisible()
    fireEvent.click(
      screen.getByRole('button', { name: 'Update configuration' })
    )
    const form = screen.getByRole('form', {
      name: 'Publish task media configuration',
    })
    const address = within(form).getByLabelText('Download acceleration address')
    expect(address).toHaveValue('https://media-uat.example.com')

    fireEvent.change(address, { target: { value: '' } })
    fireEvent.click(
      within(form).getByRole('button', {
        name: 'Review task media publication',
      })
    )
    const review = await screen.findByRole('alertdialog')
    expect(
      within(review).getByText('https://media-uat.example.com → Not configured')
    ).toBeVisible()
    fireEvent.click(
      within(review).getByRole('button', { name: 'Confirm publication' })
    )
    await waitFor(() =>
      expect(apiMocks.publishCanvasTaskMediaStorage).toHaveBeenCalledTimes(1)
    )
    expect(
      apiMocks.publishCanvasTaskMediaStorage.mock.calls[0]?.[0].driverConfig
    ).toEqual(runtime.taskMedia.driverConfig)
  })
  it('returns to the form and marks the address when it does not reach the storage', async () => {
    apiMocks.publishCanvasTaskMediaStorage.mockRejectedValue({
      response: {
        data: {
          code: 'DOWNLOAD_ENDPOINT_UNREACHABLE',
          details: { field: 'downloadEndpoint' },
        },
      },
    })
    renderRuntime()
    await screen.findByText('canvas-uat-task-media')
    fireEvent.click(
      screen.getByRole('button', { name: 'Update configuration' })
    )
    const form = screen.getByRole('form', {
      name: 'Publish task media configuration',
    })
    const address = within(form).getByLabelText('Download acceleration address')
    fireEvent.change(address, {
      target: { value: 'https://media-wrong.example.com' },
    })
    fireEvent.click(
      within(form).getByRole('button', {
        name: 'Review task media publication',
      })
    )
    fireEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Confirm publication',
      })
    )

    await waitFor(() =>
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    )
    expect(address).toHaveAttribute('aria-invalid', 'true')
    expect(address).toHaveAccessibleDescription(
      'The file could not be downloaded through the download acceleration address. Check its origin and forwarding settings.'
    )
    expect(address).toHaveFocus()
    expect(address).toHaveValue('https://media-wrong.example.com')
  })
  it('rejects a download acceleration address with a path before review', async () => {
    renderRuntime()
    await screen.findByText('canvas-uat-task-media')
    fireEvent.click(
      screen.getByRole('button', { name: 'Update configuration' })
    )
    const form = screen.getByRole('form', {
      name: 'Publish task media configuration',
    })
    const address = within(form).getByLabelText('Download acceleration address')

    fireEvent.change(address, {
      target: { value: 'https://media-uat.example.com/media' },
    })
    fireEvent.click(
      within(form).getByRole('button', {
        name: 'Review task media publication',
      })
    )
    await waitFor(() => expect(address).toHaveAttribute('aria-invalid', 'true'))
    expect(
      within(form).getByText('Enter an HTTPS origin without a path')
    ).toBeVisible()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })
  it.each([
    ['en', en],
    ['zhCN', zh],
    ['zhTW', zhTW],
    ['ja', ja],
    ['fr', fr],
    ['ru', ru],
    ['vi', vietnamese],
  ] as const)(
    'renders provider selection and API Key validation in %s',
    async (locale, resource) => {
      i18next.addResourceBundle(
        locale,
        'translation',
        resource.translation,
        true,
        true
      )
      await i18next.changeLanguage(locale)
      renderProviderConfiguration()
      fireEvent.click(
        await screen.findByRole('button', {
          name: resource.translation['Add credential group'],
        })
      )
      const editor = await screen.findByRole('form', {
        name: resource.translation['Publish provider credential group'],
      })
      fireEvent.click(
        within(editor).getByRole('button', { name: resource.translation.Next })
      )
      await waitFor(() =>
        expect(
          within(editor).getByLabelText(
            resource.translation['Service provider']
          )
        ).toHaveAccessibleDescription(resource.translation['Select provider'])
      )
      const keyInput = within(editor).getByLabelText('API Key')
      expect(keyInput).toHaveAccessibleDescription(
        resource.translation['Enter an API Key']
      )
      expect(
        within(editor).getByLabelText(resource.translation['Credential group'])
      ).toHaveAccessibleDescription(
        resource.translation['Enter a credential group name']
      )
      expect(
        within(editor).getByLabelText(resource.translation['Reason (optional)'])
      ).not.toHaveAttribute('aria-invalid', 'true')
      expect(
        within(editor).queryByText('Select a provider')
      ).not.toBeInTheDocument()
    }
  )

  it.each([
    ['en', en],
    ['zhCN', zh],
    ['zhTW', zhTW],
    ['ja', ja],
    ['fr', fr],
    ['ru', ru],
    ['vi', vietnamese],
  ] as const)(
    'localizes empty storage numbers and optional reasons in %s',
    async (locale, resource) => {
      i18next.addResourceBundle(
        locale,
        'translation',
        resource.translation,
        true,
        true
      )
      await i18next.changeLanguage(locale)
      renderRuntime()
      await screen.findByText('canvas-uat-task-media')
      fireEvent.click(
        screen.getByRole('button', {
          name: resource.translation['Update configuration'],
        })
      )
      const form = screen.getByRole('form', {
        name: resource.translation['Publish task media configuration'],
      })
      expect(
        within(form).getByLabelText(resource.translation['Reason (optional)'])
      ).toBeVisible()
      fireEvent.change(
        within(form).getByLabelText(
          resource.translation['Input retention hours']
        ),
        { target: { value: '' } }
      )
      fireEvent.click(
        within(form).getByRole('button', {
          name: resource.translation['Review task media publication'],
        })
      )
      await waitFor(() =>
        expect(
          within(form).getByLabelText(
            resource.translation['Input retention hours']
          )
        ).toHaveAccessibleDescription(resource.translation['Enter a number'])
      )
    }
  )
})
