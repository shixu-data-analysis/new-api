/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { useQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import z from 'zod'

import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { LoadingState } from '@/components/loading-state'
import { Button } from '@/components/ui/button'
import { getCurrentCatalog } from '@/features/canvas-cloud/catalog-edit-api'
import { AdminModelCatalog } from '@/features/canvas-cloud/components/AdminModelCatalog'
import { ChannelEditor } from '@/features/canvas-cloud/components/catalog-edit/ChannelEditor'
import { ModelEditor } from '@/features/canvas-cloud/components/catalog-edit/ModelEditor'
import { isModelManagementTab } from '@/features/canvas-cloud/components/model-management-tabs'
import { modelManagementReturnStateKey } from '@/features/canvas-cloud/model-management-navigation-state'
import { monitoringRangeFromSearch } from '@/features/canvas-cloud/model-monitoring-overview'
import { useCanvasSession } from '@/features/canvas-cloud/use-canvas-session'

const searchSchema = z.object({
  tab: z.string().optional(),
  editModel: z.string().optional(),
  editChannel: z.string().optional(),
  modelKey: z.string().optional(),
  view: z.enum(['models', 'categories']).optional(),
  window: z.enum(['hour', 'day', 'week', 'custom']).optional().catch(undefined),
  from: z.string().datetime({ offset: true }).optional().catch(undefined),
  to: z.string().datetime({ offset: true }).optional().catch(undefined),
  legacyError: z
    .enum(['invalid-model', 'invalid-publication', 'missing-model'])
    .optional(),
})

export const Route = createFileRoute(
  '/_authenticated/canvas-cloud/model-management/'
)({
  validateSearch: searchSchema,
  component: ModelManagementIndex,
})

function ModelManagementIndex() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const search = Route.useSearch()
  const session = useCanvasSession()
  if (session.isPending) return <LoadingState />
  if (session.isError) return <ErrorState />
  if (search.legacyError) {
    let description = t('The model parameter is invalid.')
    if (search.legacyError === 'missing-model') {
      description = t('A model is required to open this pricing publication.')
    } else if (search.legacyError === 'invalid-publication') {
      description = t('The pricing publication parameter is invalid.')
    }
    return (
      <ErrorState
        title={t('Invalid model-management link')}
        description={description}
      />
    )
  }
  if (search.editModel || search.editChannel) {
    return <TaskCatalogEditor key={JSON.stringify(search)} />
  }
  const tab = isModelManagementTab(search.tab) ? search.tab : 'published'
  return (
    <AdminModelCatalog
      principalId={session.data.principalId}
      tab={tab}
      presentationModelKey={tab === 'display' ? search.modelKey : undefined}
      presentationView={tab === 'display' ? search.view : undefined}
      monitoringModelKey={tab === 'monitoring' ? search.modelKey : undefined}
      monitoringRange={
        tab === 'monitoring' ? monitoringRangeFromSearch(search) : undefined
      }
      onTabChange={(next, options) =>
        void navigate({
          to: '/canvas-cloud/model-management',
          search:
            next === 'published'
              ? {}
              : {
                  tab: next,
                  ...(options?.modelKey ? { modelKey: options.modelKey } : {}),
                  ...(options?.view ? { view: options.view } : {}),
                  ...(options?.range ? { window: options.range.window } : {}),
                  ...(options?.range?.window === 'custom'
                    ? { from: options.range.from, to: options.range.to }
                    : {}),
                },
        })
      }
      onManagePricing={(modelId, returnContext) =>
        void navigate({
          to: '/canvas-cloud/model-management/$modelId/pricing',
          params: { modelId },
          state: returnContext
            ? (previous) => ({
                ...previous,
                [modelManagementReturnStateKey]: returnContext,
              })
            : undefined,
        })
      }
      onManageBindings={(target, returnContext) =>
        void navigate({
          to: '/canvas-cloud/$section',
          params: { section: 'provider-configuration' },
          search: target,
          state: returnContext
            ? (previous) => ({
                ...previous,
                [modelManagementReturnStateKey]: returnContext,
              })
            : undefined,
        })
      }
    />
  )
}

function TaskCatalogEditor() {
  const { t } = useTranslation()
  const { editModel, editChannel } = Route.useSearch()
  const navigate = Route.useNavigate()
  const catalog = useQuery({
    queryKey: ['canvas-cloud', 'model-catalog', 'current'],
    queryFn: getCurrentCatalog,
  })
  if (catalog.isPending) return <LoadingState />
  if (catalog.isError) return <ErrorState />
  const onEditPresentation = (modelKey: string) =>
    void navigate({ search: { tab: 'display', modelKey } })
  const onClose = () =>
    void navigate({
      search: editChannel ? { tab: 'channels' } : {},
      replace: true,
    })
  if (
    editModel &&
    catalog.data.bundle.models.some((model) => model.productKey === editModel)
  ) {
    return (
      <ModelEditor
        mode={{ kind: 'edit', modelKey: editModel }}
        onClose={onClose}
        onEditPresentation={onEditPresentation}
      />
    )
  }
  if (
    editChannel &&
    catalog.data.bundle.channels.some((channel) => channel.id === editChannel)
  ) {
    return (
      <ChannelEditor
        mode={{ kind: 'edit', channelId: editChannel }}
        onClose={onClose}
        onEditPresentation={onEditPresentation}
        onEditModel={(model) => void navigate({ search: { editModel: model } })}
      />
    )
  }
  return (
    <EmptyState
      title={t('Not available')}
      description={
        editChannel
          ? `${t('Channel configuration')} · ${editChannel}`
          : `${t('Model')} · ${editModel}`
      }
      action={
        <Button variant='outline' onClick={onClose}>
          {t('Model management')}
        </Button>
      }
    />
  )
}
