import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import {
  catalogChange,
  catalogDiagnostic,
  catalogPlanModel,
} from '../../__tests__/catalog-plan-fixtures'
import {
  catalogSharedChanges,
  reviewCatalogModel,
} from '../../catalog-plan-review'
import { CatalogDecisionProvider } from '../catalog-decision-context'
import { CatalogSharedResources } from '../CatalogSharedResources'

const channel = catalogChange({
  resourceType: 'PROVIDER_CHANNEL',
  key: 'image-channel',
  action: 'CREATE_VERSION',
  currentVersion: 1,
  proposedVersion: 2,
  detail: { adapterProfile: 'image-profile@2.0.0' },
  definition: {
    current: { code: 'image-channel', adapterProfile: 'image-profile@1.0.0' },
    proposed: { code: 'image-channel', adapterProfile: 'image-profile@2.0.0' },
  },
})
const newProfile = catalogChange({
  resourceType: 'MODEL_DEFINITION_ARTIFACT',
  key: 'image-profile@2.0.0',
  action: 'CREATE',
  detail: { kind: 'ADAPTER_PROFILE' },
  definition: {
    current: { id: 'image-profile', version: '1.0.0' },
    proposed: { id: 'image-profile', version: '2.0.0' },
  },
})
const conflictingProvider = catalogChange({
  resourceType: 'PROVIDER',
  key: 'image-provider',
  action: 'CONFLICT',
  definition: {
    current: { id: 'image-provider', internalName: 'Old' },
    proposed: { id: 'image-provider', internalName: 'New' },
  },
})
const unchangedProvider = catalogChange({
  resourceType: 'PROVIDER',
  key: 'other-provider',
})
const changes = [unchangedProvider, newProfile, channel, conflictingProvider]
const models = [
  catalogPlanModel({
    productKey: 'a',
    displayName: 'Moved model',
    action: 'CREATE_VERSION',
  }),
]
const diagnostics = [
  catalogDiagnostic({
    code: 'PROVIDER_CONFLICT',
    params: { providerId: 'image-provider' },
  }),
]

function renderShared() {
  return render(
    <CatalogSharedResources
      plan={{ changes, models, diagnostics, decisions: [] }}
      changes={catalogSharedChanges(changes)}
      reviews={models.map((model) => reviewCatalogModel(model, changes))}
      focus={null}
    />
  )
}

function rowFor(key: string) {
  const row = screen.getByText(key).closest('tr')
  if (!row) throw new Error(`No row for ${key}`)
  return row
}

describe('Catalog shared resources', () => {
  it('leads with an admin-changed channel the Bundle would replace, as kept with its choice', () => {
    const kept = catalogChange({
      resourceType: 'PROVIDER_CHANNEL',
      key: 'kept-channel',
      action: 'REUSE',
    })
    const decision = {
      resourceType: 'PROVIDER_CHANNEL' as const,
      key: 'kept-channel',
      overridden: false,
      currentVersion: 3,
      impact: [],
      definition: { current: {}, proposed: {} },
    }
    const all = [...changes, kept]
    render(
      <CatalogDecisionProvider
        value={{ decisions: [decision], onToggle: () => undefined }}
      >
        <CatalogSharedResources
          plan={{ changes: all, models, diagnostics, decisions: [decision] }}
          changes={catalogSharedChanges(all)}
          reviews={models.map((model) => reviewCatalogModel(model, all))}
          focus={null}
        />
      </CatalogDecisionProvider>
    )

    const keys = screen
      .getAllByRole('row')
      .slice(1)
      .map((row) => row.querySelectorAll('td')[1]?.textContent)
    expect(keys[0]).toBe('kept-channel')
    const row = rowFor('kept-channel')
    expect(row).toHaveTextContent('Admin version kept')
    expect(row).not.toHaveTextContent('Unchanged')
    expect(row).toHaveTextContent('Overwrite with the Bundle')
    // A kept version publishes nothing: the decision's own details are the row's only ones.
    expect(
      within(row).getAllByRole('button', { name: 'View details' })
    ).toHaveLength(1)
    expect(row).not.toHaveTextContent('imported as they are')
  })

  it('offers kept admin versions as a change filter, and reads a selected Bundle version as new but keeps it first', async () => {
    const user = userEvent.setup()
    const kept = catalogChange({
      resourceType: 'PROVIDER_CHANNEL',
      key: 'kept-channel',
      action: 'REUSE',
    })
    const decision = (overridden: boolean) => ({
      resourceType: 'PROVIDER_CHANNEL' as const,
      key: 'kept-channel',
      overridden,
      currentVersion: 3,
      impact: [],
      definition: { current: {}, proposed: {} },
    })
    const renderWith = (overridden: boolean) => {
      const all = [
        ...changes,
        overridden ? { ...kept, action: 'CREATE_VERSION' as const } : kept,
      ]
      return render(
        <CatalogDecisionProvider
          value={{
            decisions: [decision(overridden)],
            onToggle: () => undefined,
          }}
        >
          <CatalogSharedResources
            plan={{
              changes: all,
              models,
              diagnostics,
              decisions: [decision(overridden)],
            }}
            changes={catalogSharedChanges(all)}
            reviews={models.map((model) => reviewCatalogModel(model, all))}
            focus={null}
          />
        </CatalogDecisionProvider>
      )
    }

    const keptView = renderWith(false)
    const shownKeys = () =>
      screen
        .getAllByRole('row')
        .slice(1)
        .map((row) => row.querySelectorAll('td')[1]?.textContent)
    const chooseChange = async (label: string) => {
      await user.click(
        screen.getByRole('combobox', { name: 'Change in this Bundle' })
      )
      await user.click(await screen.findByRole('option', { name: label }))
    }
    fireEvent.click(screen.getByRole('button', { name: /Column filters/ }))
    await chooseChange('Admin version kept')
    expect(shownKeys()).toEqual(['kept-channel'])
    // A kept version is neither changed nor unchanged.
    await chooseChange('Changed')
    expect(shownKeys()).not.toContain('kept-channel')
    await chooseChange('Unchanged')
    expect(shownKeys()).toEqual(['other-provider'])
    keptView.unmount()

    renderWith(true)
    const keys = screen
      .getAllByRole('row')
      .slice(1)
      .map((row) => row.querySelectorAll('td')[1]?.textContent)
    expect(keys[0]).toBe('kept-channel')
    expect(rowFor('kept-channel')).toHaveTextContent('New version')
  })

  it('puts conflicts first and explains each row impact', () => {
    renderShared()

    const keys = screen
      .getAllByRole('row')
      .slice(1)
      .map((row) => row.querySelectorAll('td')[1]?.textContent)
    expect(keys).toEqual([
      'image-provider',
      'image-channel',
      'image-profile@2.0.0',
      'other-provider',
    ])
    expect(rowFor('image-provider')).toHaveTextContent(
      'Blocks publication: Restore the original internal name, or use a new API provider ID.'
    )
    expect(rowFor('image-channel')).toHaveTextContent(
      'Causes new versions of 1 models: Moved model'
    )
    expect(rowFor('image-profile@2.0.0')).toHaveTextContent(
      'Used by channels image-channel'
    )
    expect(rowFor('other-provider')).toHaveTextContent('—')
  })

  it('starts with every filter set to all', () => {
    renderShared()

    expect(
      screen.queryByRole('button', { name: 'Clear filters' })
    ).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Column filters/ }))
    expect(
      screen.getByRole('combobox', { name: 'Resource type' })
    ).toHaveTextContent('All resource types')
    expect(
      screen.getByRole('combobox', { name: 'Change in this Bundle' })
    ).toHaveTextContent('All change types')
  })

  it('compares a new file version with the previous version and offers no detail for unchanged rows', () => {
    renderShared()

    expect(rowFor('other-provider')).not.toHaveTextContent('View details')
    fireEvent.click(screen.getAllByRole('button', { name: 'View details' })[2])
    expect(
      screen.getByText('Compared with the previous version image-profile@1.0.0')
    ).toBeInTheDocument()
  })
})
