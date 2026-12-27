/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import en from '@/i18n/locales/en.json'
import fr from '@/i18n/locales/fr.json'
import ja from '@/i18n/locales/ja.json'
import ru from '@/i18n/locales/ru.json'
import vi from '@/i18n/locales/vi.json'
import zhTW from '@/i18n/locales/zh-TW.json'
import zh from '@/i18n/locales/zh.json'

import { AUDIT_ACTIONS, auditActionLabelKey } from '../audit-log-format'
import { canvasBusinessTermConfig } from '../business-terms'
import { errorRuleJsonFieldReference } from '../error-rule-json-reference'
import {
  PRICING_CONFLICT_MESSAGES,
  PRICING_MESSAGES,
} from '../lib/model-pricing-editor'

const localizedResources = { fr, ja, ru, vi, 'zh-TW': zhTW, zh }
const unifiedPricingSources = [
  'UnifiedModelPricing.tsx',
  'UnifiedModelPricingHistory.tsx',
  'PricingQuestionnaire.tsx',
  'ModelPricingEditorCells.tsx',
  'ModelPricingEditorTable.tsx',
  'ModelPricingPublishBar.tsx',
  'ModelPricingPublishConfirmation.tsx',
  'ModelPricingScheduleCancelDialog.tsx',
  'ModelPricingUnitSummary.tsx',
]
const unifiedPricingKeys = [
  ...Object.values(PRICING_MESSAGES),
  ...Object.values(PRICING_CONFLICT_MESSAGES),
  'Image models are always billed per request',
  'This model is always billed per million tokens',
  'Initial',
  'Provider cost and customer sale price',
  'Customer sale price retained',
  'Scheduled',
  'Current',
  'Partially current',
  'Superseded',
  'Cancelled',
  'Input',
  'Output',
  'Cache read',
  'Cache write',
  'Text input',
  'Image input',
  ...new Set(
    unifiedPricingSources.flatMap((file) => {
      const source = readFileSync(
        resolve('src/features/canvas-cloud/components', file),
        'utf8'
      )
      return [...source.matchAll(/\bt\(\s*(['"])(.*?)\1/gs)].map(
        (match) => match[2]
      )
    })
  ),
]
const adminRework004Sources = [
  'AdminPointAdjustments.tsx',
  'AdminCustomerOperations.tsx',
  'CustomerPointHistory.tsx',
  'CustomerPriceAssignment.tsx',
  'CustomerBusinessFacts.tsx',
]
const adminRework004Keys = [
  ...new Set(
    adminRework004Sources.flatMap((file) => {
      const source = readFileSync(
        resolve('src/features/canvas-cloud/components', file),
        'utf8'
      )
      return [...source.matchAll(/\bt\(\s*(['"])(.*?)\1/gs)].map(
        (match) => match[2]
      )
    })
  ),
]
const adminRework005Sources = [
  'AdminTaskLogs.tsx',
  'AdminTaskRecordDetails.tsx',
  'TaskCallHistory.tsx',
  'TaskLogCells.tsx',
  'CallResults.tsx',
]
const taskParameterLabelKeys = [
  'Quality',
  'Size',
  'Resolution',
  'Output aspect ratio',
  'Quantity',
  'Duration',
  'Max Tokens',
  'Seed',
  'Generate audio',
]
const adminRework005Keys = [
  ...new Set(
    adminRework005Sources.flatMap((file) => {
      const source = readFileSync(
        resolve('src/features/canvas-cloud/components', file),
        'utf8'
      )
      return [...source.matchAll(/\bt\(\s*(['"])(.*?)\1/gs)].map(
        (match) => match[2]
      )
    })
  ),
  'Task deduction from paid points',
  'Task deduction from bonus points',
  'Task deduction from grace bonus points',
  'Paid points debt repayment',
  'Bonus points debt repayment',
  'Grace bonus points debt repayment',
  'Task released points',
  'Lot remaining points',
  'Lot frozen points',
  ...taskParameterLabelKeys,
]
const adminRework006Sources = [
  'ExecutionTargetCoverage.tsx',
  'LogicalModelControlDialog.tsx',
  'ModelManagementLayout.tsx',
  'ModelIdentityTooltip.tsx',
  'PublishedModelCatalog.tsx',
  'TaskRecordDetailsSheet.tsx',
  'UnifiedModelPricing.tsx',
  'UnifiedModelPricingHistory.tsx',
]
const adminRework006RouteSources = [
  'src/routes/_authenticated/canvas-cloud/model-management/index.tsx',
  'src/routes/_authenticated/canvas-cloud/model-management/$modelId/pricing.tsx',
  'src/features/canvas-cloud/model-pricing-error.ts',
]
const adminRework006Keys = [
  ...new Set(
    [
      ...adminRework006Sources.map((file) =>
        resolve('src/features/canvas-cloud/components', file)
      ),
      ...adminRework006RouteSources,
    ].flatMap((file) => {
      const source = readFileSync(file, 'utf8')
      return [...source.matchAll(/\bt\(\s*(['"])(.*?)\1/gs)].map(
        (match) => match[2]
      )
    })
  ),
  'Missing pricing',
  'Model unavailable',
  'Internal routing unavailable',
]

it.each(Object.entries({ en, ...localizedResources }))(
  'defines every ADMIN-REWORK-004 customer-management message in %s',
  (locale, resource) => {
    const translations = resource.translation as Record<string, string>
    for (const key of adminRework004Keys) {
      expect(translations[key], `${locale}: ${key}`).toBeTypeOf('string')
      expect(translations[key], `${locale}: ${key}`).not.toBe('')
    }
  }
)

it.each(Object.entries({ en, ...localizedResources }))(
  'defines every ADMIN-REWORK-005 task-record message in %s',
  (locale, resource) => {
    const translations = resource.translation as Record<string, string>
    for (const key of adminRework005Keys) {
      expect(translations[key], `${locale}: ${key}`).toBeTypeOf('string')
      expect(translations[key], `${locale}: ${key}`).not.toBe('')
    }
  }
)

it.each(Object.entries({ en, ...localizedResources }))(
  'defines every ADMIN-REWORK-006 model-management message in %s',
  (locale, resource) => {
    const translations = resource.translation as Record<string, string>
    for (const key of adminRework006Keys) {
      expect(translations[key], `${locale}: ${key}`).toBeTypeOf('string')
      expect(translations[key], `${locale}: ${key}`).not.toBe('')
    }
  }
)

const catalogPublicationPreviewSources = [
  'AdminModelCatalog.tsx',
  'CatalogModelPreview.tsx',
  'CatalogSharedResources.tsx',
  'CatalogJsonDiff.tsx',
  'catalog-plan-labels.ts',
]
const catalogPublicationPreviewKeys = [
  ...new Set(
    catalogPublicationPreviewSources.flatMap((file) => {
      const source = readFileSync(
        resolve('src/features/canvas-cloud/components', file),
        'utf8'
      )
      return [
        ...[...source.matchAll(/\bt\(\s*(['"])(.*?)\1/gs)].map(
          (match) => match[2]
        ),
        ...[...source.matchAll(/emptyLabelKey='([^']*)'/g)].map(
          (match) => match[1]
        ),
      ]
    })
  ),
]

it.each(Object.entries({ en, ...localizedResources }))(
  'defines every MODEL-CATALOG-REVIEW-001 publication preview message in %s',
  (locale, resource) => {
    const translations = resource.translation as Record<string, string>
    for (const key of catalogPublicationPreviewKeys) {
      expect(translations[key], `${locale}: ${key}`).toBeTypeOf('string')
      expect(translations[key], `${locale}: ${key}`).not.toBe('')
    }
  }
)

it.each(Object.entries(localizedResources))(
  'does not fall back to English for publication preview terms in %s',
  (_locale, resource) => {
    const translations = resource.translation as Record<string, string>
    const english = en.translation as Record<string, string>
    for (const key of [
      'Publication preview',
      'Shared resources',
      'Model definition file',
      'Not visible yet',
      'Blocks publication: {{reason}}',
    ]) {
      expect(translations[key]).toBeTruthy()
      expect(translations[key]).not.toBe(english[key])
    }
  }
)

it.each(Object.entries(localizedResources))(
  'does not fall back to English for model availability reasons in %s',
  (_locale, resource) => {
    const translations = resource.translation as Record<string, string>
    const english = en.translation as Record<string, string>
    for (const key of [
      'Model manually disabled',
      'Model unavailable',
      'Provider unavailable',
      'Internal routing unavailable',
    ]) {
      expect(translations[key]).toBeTruthy()
      expect(translations[key]).not.toBe(english[key])
    }
  }
)

it.each(Object.entries(localizedResources))(
  'does not fall back to English for model identity labels in %s',
  (_locale, resource) => {
    const translations = resource.translation as Record<string, string>
    const english = en.translation as Record<string, string>
    for (const key of [
      'Catalog default name',
      'Model key',
      'View model identity',
    ]) {
      expect(translations[key]).toBeTruthy()
      expect(translations[key]).not.toBe(english[key])
    }
  }
)

it.each(Object.entries({ en, ...localizedResources }))(
  'defines every unified pricing UI message in %s without missing-key fallback',
  (locale, resource) => {
    const translations = resource.translation as Record<string, string>
    for (const key of unifiedPricingKeys) {
      expect(translations[key], `${locale}: ${key}`).toBeTypeOf('string')
      expect(translations[key], `${locale}: ${key}`).not.toBe('')
    }
  }
)
const canvasKeys = Object.keys(en.translation).filter((key) =>
  key.includes('Canvas')
)
const businessTermKeys = Object.values(canvasBusinessTermConfig).flatMap(
  (group) => [group.helpKey, ...Object.values(group.labels)]
)
const guidedPricingKeys = [
  'Published point issuance rate',
  'How often do you expect this task to succeed?',
  'What does one attempt cost?',
  'Service provider cost when successful',
  'Unrecoverable service provider cost when failed',
  'How many points should the customer pay?',
  'Pricing recommendation',
] as const
const modelIdentityKeys = ['Search model name or ID', 'Model ID'] as const
const canvasCloudCoverageKeys = [
  'Publish a versioned REQUEST × quality cost. Customer point prices remain unchanged.',
  'Upstream task ID',
  'records',
  'Production',
  'Quality',
] as const
const inviteBonusKeys = [
  'Bonus promotion',
  'Initial Bonus points',
  'Bonus validity days',
  'Optional',
] as const
const inviteStatusKeys = [
  'Invite status DRAFT',
  'Invite status ACTIVE',
  'Invite status EXHAUSTED',
  'Invite status PAUSED',
  'Invite status REVOKED',
  'Invite status EXPIRED',
] as const
const inviteCapacityKeys = [
  'Edit invite code',
  'Capacity and expiration are submitted separately.',
  'Current invite summary',
  'Current capacity',
  'Current remaining',
  'Increase capacity',
  'Additional registrations',
  'After expansion: total capacity {{total}}, remaining {{remaining}}',
  'This invite is paused and will remain paused after expansion.',
  'This invite is expired and will remain expired after expansion.',
  'Confirm capacity expansion',
  'Invite capacity expanded',
  'Invite capacity changed. The latest capacity is shown; review it and submit again.',
  'Invite capacity changed, but the latest capacity could not be loaded. Submit again to retry the refresh.',
  'Invite capacity could not be expanded',
] as const
const paidExpiryKeys = [
  'Decision summary (optional)',
  'Default configuration',
  'Pricing and point rules',
  'Price plans',
  'Point validity',
  'Quote rules',
  'Task and point policy settings',
  'Paid points validity',
  'Whole days from 1 to 3650. Default: 90 days (3 months).',
  'This applies only to Paid points issued by recharge-code redemption after publication. Existing Paid points without an expiry remain valid, and Bonus points keep their separate validity.',
  'Enter a whole number from 1 to 3650',
  'Published settings are versioned. Paid validity applies only to newly redeemed Paid points; Bonus keeps its own independent validity and failure-grace rules.',
] as const

it('uses the confirmed concise Chinese pricing labels', () => {
  expect(zh.translation['Decision summary (optional)']).toBe('决策摘要（选填）')
  expect(zh.translation['Default configuration']).toBe('默认配置')
  expect(zh.translation['Price group name']).toBe('方案名称')
  expect(zh.translation['Price group code']).toBe('方案编码')
  expect(zh.translation['Group version']).toBe('方案版本')
  expect(zh.translation['Price group records']).toBe('方案记录')
  expect(zh.translation['Review new price group']).toBe('核对新方案')
  expect(zh.translation['points per RMB']).toBe('积分／元')
})
const runtimeConfigurationKeys = [
  'Current environment',
  'Task media',
  'Database backups',
  'Publish task media configuration',
  'Publish database backup configuration',
  'Access key ID',
  'Secret access key',
  'Review task media publication',
  'Review database backup publication',
  'Credential entries',
  'Current credential group',
  'Provider credential group',
  'Credential group and version',
  'Selected models',
  'Mock mode',
  'Real mode',
  'Updated by',
  'Backup check',
  'Credential schemes',
  'Last check',
  'Not checked',
  'Please check this field',
  'No matching models',
  'Passed',
  'Runtime management',
  'Monitor executor capacity, manage provider credential groups, and maintain storage through separate operational boundaries.',
  'Execution overview',
  'Execution capacity',
  'Available capacity',
  'Request concurrency full',
  'Asynchronous in-flight full',
  'Query capacity reserved',
  'Request rate limited',
  'Token rate limited',
  'Capacity data needs attention',
  'Multiple capacity limits reached',
  'Executor unavailable',
  'Request concurrency',
  'Asynchronous in-flight',
  'Waiting tasks',
  'View waiting tasks',
  'No execution capacity records',
  'No waiting tasks',
  'Unable to load execution capacity',
  'Unable to load waiting tasks',
  'Unable to load waiting task details',
  'Waiting for cloud execution resources',
  'Submitted and generating',
  'Retrieving generation result',
  'Not sent',
  'Submission status uncertain',
  'Accepted by provider',
  'Waiting task details',
  'Blocking reason',
  'Request status',
  'Waiting since',
  'Next attempt',
  'Last updated',
  'You do not have permission to view execution capacity.',
  'Your session has expired. Sign in again.',
  'Reserving capacity for result queries',
  'Token quota limited',
  'Capacity data anomaly',
  'May have been sent',
  'Unknown capacity status',
  'Unknown request status',
  'Submit',
  'Query stage',
  'Unknown waiting stage',
  '{{value}} min',
  '{{hours}} hr {{minutes}} min',
  'Waiting stage',
  'Wait and next attempt',
  'Time waiting',
  'Last scheduled',
  'Choose one provider and credential group. The overview keeps current status, bound models, and version history together.',
  'Add credential group',
  'Select credential group',
  'Overview',
  'Current version',
  'Bound models',
  'Eligible models',
  'Select this page ({{count}})',
  'Selected models: {{count}}',
  'Reason (optional)',
  'Finish managing bindings',
  'No eligible models',
  'No bound models',
  'Binding time',
  'Credential version history',
  'Model credential bindings',
  'Publish model credential bindings',
  'Version rows are read-only. Expand a row to load its recorded affected models.',
  'Expand affected models',
  'Collapse affected models',
  'No recorded affected-model snapshot is available for this version.',
  'Affected model',
  'No affected models',
  'Binding target',
  'Select model',
  'Binding history',
  'No binding history',
  'Version change',
  'Select a credential group to edit its execution policy.',
  'Credential group execution policy',
  'Set timeouts and base capacity for this group. Additional limits below apply by target. Error mappings are shared by the provider.',
  'The maximum wait for one request (a submission, a query and the like) to an asynchronous interface. A result download waits this long only for the provider to start answering; while it transfers, the stream no-data timeout applies.',
  'A synchronous interface answers only after the whole generation: the maximum wait for that request. A result download waits this long only for the provider to start answering; while it transfers, the stream no-data timeout applies.',
  'syncRequestTimeoutMs',
  'The maximum time a streaming response or a result download may go without new data.',
  'How often to query the provider for the result; this does not control client refresh. Leave empty to use the default.',
  'The asynchronous result deadline measured from task acceptance, not a per-request timeout.',
  'Selected credential group',
  'Publish credential group execution policy',
  'This creates a new policy version for the selected credential group.',
  'Restore credential group defaults',
  'The next version will inherit every credential group default.',
  'This replaces the configured limit-rule list for the selected credential group.',
  'Configure credential-group, credential, model, shared-group, and token limits.',
  'Bind at least one model before previewing provider errors.',
  'Discard unsaved changes?',
  'Changing the provider or credential group will discard the current unsubmitted form and model selection.',
  'Discard changes',
  'This model is not bound to a credential group. Select the intended group before managing bindings.',
  'Configuration changed. Preview again before confirming.',
  'The credential version changed. Refresh and select the current version.',
  'Some selected models no longer belong to this provider. Review the filters and selection.',
  'The credential scheme no longer matches every selected model. Update the credential group or selection.',
  'The configuration no longer exists. Refresh and try again.',
  'API Key group publication failed. Retry.',
  'Model binding publication failed. Retry.',
  'This API Key group is archived. Restore it before publishing changes.',
  'There are no API Key group changes to publish.',
  'Another publication used this request identity. Retry from the current configuration.',
  'Preview failed. Refresh the configuration and try again.',
  'Enter a credential group name',
  'Use no more than 191 characters',
  'Enter an API Key',
  'Use no more than 65536 characters',
  'API Key contains an invalid character',
  'Enter a reason',
  'Use no more than 255 characters',
] as const
const limitEditorKeys = [
  'Limit target',
  'Upper limit',
  'Additional rules apply only to this API Key group and its bound models. Group request concurrency and unfinished asynchronous task limits are set above.',
  'No additional rules are configured; the group capacity above and platform limits still apply.',
  'Set group concurrency and unfinished asynchronous task limits above.',
  'Only models bound to this API Key group can be selected; this limit remains subject to group capacity.',
  'Only models bound to this API Key group can be selected; selected models share the limit and remain subject to group capacity.',
  'RPM · Requests per minute',
  'TPM · Tokens per minute',
  'Concurrency · Simultaneous requests',
  'Unfinished asynchronous tasks',
  'Choose RPM or TPM',
  'Select RPM or TPM for the entire API Key group',
  'This existing group rule uses a metric configured above. Choose RPM or TPM before publishing changes.',
  'Entire API Key group',
  'Single model',
  'Multiple models share',
  'Current API Key group',
  'All bound models in this API Key group share this limit.',
  'Select a bound model',
  'Select bound models',
  'Search bound models',
  'Selected models ({{count}})',
  'No bound models are available. Manage bindings before adding a model limit.',
  'Selected models share this limit.',
  'Models',
  'Previous limit target',
  'New limit target',
  'Removed limit target',
  'No prior rule',
  'No longer configured',
  'Single model: {{models}}',
  'Multiple models share: {{models}}',
  'Entire API Key group: {{group}}',
  'Shared counting key',
  'Counted token types: {{types}}',
  'Select at least one model',
  'Select exactly one model',
  'Enter a positive whole number',
  'Limit is too large',
  'Fix the highlighted rule fields',
] as const
const executionPolicyKeys = [
  'Add JSON condition',
  'All models in this credential group share this limit.',
  ...limitEditorKeys,
  'Asynchronous in-flight requests',
  'Blank languages use the system message for the selected category.',
  'Client HTTP status',
  'Client output',
  'Client response language',
  'Concurrent requests',
  'Credential',
  'Credential and model scope',
  'Credential group scope',
  'Credential scope',
  'Custom JSON mapping',
  'Mappings match from top to bottom, and matching stops at the first hit. All conditions must be met; add another mapping for alternatives. If unsure, start from an example in “Add mapping”.',
  'Custom JSON order',
  'Custom mapping',
  'Custom message',
  'Customized',
  'Error mapping preview request failed',
  'Every language uses the system message for the selected category.',
  'HTTP status mapping',
  'Invalid request',
  'JSON field path',
  'Language',
  'Mapping type',
  'Match method',
  'Match upstream error',
  'Match value',
  'Message source',
  'Model group',
  'Model group scope',
  'Move mapping down',
  'Move mapping up',
  'New custom mapping',
  'No model-group source is available. Configure model groups before publishing this scope.',
  'Other languages',
  'Preview fields do not match the error rule contract',
  'Return to client',
  'Rule details',
  'Shared limit meaning',
  'Stable error code',
  'System built-in',
  'Test current edits without saving',
  'Test error mappings',
  'The built-in matching condition cannot be changed.',
  'This simulates the final mapping result for the current unsaved rule list and does not call the provider.',
  'Upstream HTTP status',
  'Upstream HTTP status (optional)',
  'Upstream HTTP status must be between 100 and 599',
  'Upstream error JSON must be an object',
  'Upstream error response JSON',
  'Use custom client messages',
  'Uses system default',
  'Value type',
  'Test result is out of date. Run preview again.',
  'Changes',
  'Added',
  'Previous custom JSON order',
  'New custom JSON order',
] as const
const pointAdjustmentKeys = [
  'Username',
  'Search username',
  'Record externally confirmed refund',
  'Refund point recovery',
  'Open refund point recovery',
  'Prefilled customer',
  'Canvas recharge order number or customer',
  'Fuzzy matches the Canvas recharge order number or username. A customer opened from Customers & Points remains scoped to that customer.',
  'Canvas recharge order',
  'Customer confirmation reference',
  'Calculated points',
  'Grant Bonus points',
  'Correct Paid points',
  'Deduct from a Point Lot',
  'Unknown status',
  'In review',
  'Recovered',
  'Waived',
] as const

describe('Canvas interface localization', () => {
  it('uses business language instead of internal model names in rule tooltips', () => {
    const fields = [
      'GROUP_VERSION',
      'GROUP_STATUS',
      'GROUP_CREATED',
      'GROUP_EFFECTIVE',
      'RATE_VERSION',
      'RATE_STATUS',
      'RATE_DECISION',
      'RATE_CREATED',
    ] as const
    for (const resource of [en, ...Object.values(localizedResources)]) {
      const translations = resource.translation as Record<string, string>
      for (const field of fields) {
        const key = canvasBusinessTermConfig.pricingField.helpKeys[field]
        expect(translations[key]).toBeTruthy()
        expect(translations[key]).not.toMatch(
          /PriceGroup|ConfigVersion|payload/
        )
      }
    }
    expect(
      (zh.translation as Record<string, string>)[
        canvasBusinessTermConfig.pricingField.helpKeys.GROUP_EFFECTIVE
      ]
    ).toBe('此版本发布后，可用于新的定价和客户方案分配。')
  })

  it.each(Object.entries(localizedResources))(
    'translates runtime configuration labels in %s',
    (_locale, resource) => {
      const translations = resource.translation as Record<string, string>
      for (const key of runtimeConfigurationKeys) {
        expect(translations[key], key).toBeTypeOf('string')
        expect(translations[key], key).not.toBe(key)
      }
    }
  )
  it.each(Object.entries(localizedResources))(
    'translates execution-policy labels in %s',
    (_locale, resource) => {
      const translations = resource.translation as Record<string, string>
      for (const key of executionPolicyKeys) {
        expect(translations[key], key).toBeTypeOf('string')
        expect(translations[key], key).not.toBe(key)
      }
    }
  )
  it.each(Object.entries({ en, ...localizedResources }))(
    'defines every limit-editor label in %s',
    (_locale, resource) => {
      const translations = resource.translation as Record<string, string>
      for (const key of limitEditorKeys) {
        expect(translations[key], key).toBeTypeOf('string')
        expect(translations[key], key).not.toBe('')
      }
    }
  )
  it.each(Object.entries(localizedResources))(
    'translates every Canvas label in %s without retaining the English word',
    (_locale, resource) => {
      for (const key of canvasKeys) {
        const value =
          resource.translation[key as keyof typeof resource.translation]
        expect(value, key).toBeTypeOf('string')
        if (
          key === 'Canvas access activated · Bonus points credited: {{points}}'
        ) {
          continue
        }
        expect(value, key).not.toMatch(/Canvas/i)
      }
    }
  )

  it.each(Object.entries({ en, ...localizedResources }))(
    'defines every configured business term in %s',
    (_locale, resource) => {
      const translations = resource.translation as Record<string, string>
      for (const key of businessTermKeys) {
        expect(translations[key], key).toBeTypeOf('string')
        expect(translations[key], key).not.toBe('')
      }
    }
  )

  it('uses customer-facing Chinese instead of raw point codes', () => {
    expect(zh.translation.Points).toBe('积分')
    expect(zh.translation['Bonus points']).toBe('赠送积分')
    expect(zh.translation.Issued).toBe('发放')
    expect(zh.translation['Reservation released']).toBe('冻结释放')
    expect(zh.translation['Released from reservation']).toBe('已释放')
    expect(zh.translation['Invite registration']).toBe('邀请注册')
    expect(zh.translation['Provider channel']).toBe('接口配置')
    expect(
      zh.translation[
        'The reviewed RMB Provider cost of one successful chargeable attempt. A confirmed change creates a new immutable published version.'
      ]
    ).not.toMatch(/Provider/i)
  })

  it.each(Object.entries(localizedResources))(
    'translates every guided pricing label in %s',
    (_locale, resource) => {
      const translations = resource.translation as Record<string, string>
      for (const key of guidedPricingKeys) {
        expect(translations[key], key).toBeTypeOf('string')
        expect(translations[key], key).not.toBe(key)
      }
    }
  )

  it.each(Object.entries(localizedResources))(
    'translates model identity labels in %s',
    (_locale, resource) => {
      const translations = resource.translation as Record<string, string>
      for (const key of modelIdentityKeys) {
        expect(translations[key], key).toBeTypeOf('string')
        expect(translations[key], key).not.toBe(key)
      }
    }
  )

  it.each(Object.entries({ en, ...localizedResources }))(
    'defines the Canvas Cloud page coverage keys in %s',
    (_locale, resource) => {
      const translations = resource.translation as Record<string, string>
      for (const key of canvasCloudCoverageKeys) {
        expect(translations[key], key).toBeTypeOf('string')
        expect(translations[key], key).not.toBe('')
      }
    }
  )

  it('does not expose upstream pricing implementation terms in Chinese', () => {
    expect(
      zh.translation[
        'Publish a versioned REQUEST × quality cost. Customer point prices remain unchanged.'
      ]
    ).not.toMatch(/REQUEST|quality/i)
    expect(zh.translation.Quality).toBe('质量')
  })

  it.each(Object.entries(localizedResources))(
    'localizes invite promotional-point labels in %s',
    (_locale, resource) => {
      const translations = resource.translation as Record<string, string>
      for (const key of inviteBonusKeys) {
        expect(translations[key], key).toBeTypeOf('string')
        expect(translations[key], key).not.toBe(key)
        expect(translations[key], key).not.toMatch(/Bonus|Optional/i)
      }
    }
  )

  it.each(Object.entries(localizedResources))(
    'localizes Paid expiry policy in %s',
    (_locale, resource) => {
      const translations = resource.translation as Record<string, string>
      for (const key of paidExpiryKeys) {
        expect(translations[key], key).toBeTypeOf('string')
        expect(translations[key], key).not.toBe(key)
      }
    }
  )

  it.each(Object.entries(localizedResources))(
    'localizes administrator point adjustment and recovery states in %s',
    (_locale, resource) => {
      const translations = resource.translation as Record<string, string>
      for (const key of pointAdjustmentKeys) {
        expect(translations[key], key).toBeTypeOf('string')
        expect(translations[key], key).not.toBe(key)
      }
    }
  )

  it.each(Object.entries(localizedResources))(
    'localizes every invite status in %s',
    (_locale, resource) => {
      const translations = resource.translation as Record<string, string>
      for (const key of inviteStatusKeys) {
        expect(translations[key], key).toBeTypeOf('string')
        expect(translations[key], key).not.toBe(key)
      }
    }
  )

  it.each(Object.entries(localizedResources))(
    'localizes every invite capacity label in %s',
    (_locale, resource) => {
      const translations = resource.translation as Record<string, string>
      for (const key of inviteCapacityKeys) {
        expect(translations[key], key).toBeTypeOf('string')
        expect(translations[key], key).not.toBe(key)
      }
    }
  )

  it('distinguishes valid code states from activation actions in Chinese', () => {
    expect(zh.translation['Invite status ACTIVE']).toBe('有效')
    expect(zh.translation['Invite status EXHAUSTED']).toBe('已用尽')
    expect(zh.translation.Valid).toBe('有效')
    expect(zh.translation['Activation time']).toBe('生效时间')
    expect(zhTW.translation['Invite status ACTIVE']).toBe('有效')
    expect(zhTW.translation['Invite status EXHAUSTED']).toBe('已用盡')
    expect(zhTW.translation.Valid).toBe('有效')
    expect(zhTW.translation['Activation time']).toBe('生效時間')
  })

  it('uses display wording for the Chinese column visibility control', () => {
    expect(zh.translation.View).toBe('显示')
    expect(zhTW.translation.View).toBe('顯示')
  })

  it('localizes the recharge-code creation-time filter in every supported locale', () => {
    expect(en.translation['Creation time']).toBe('Creation time')
    expect(zh.translation['Creation time']).toBe('创建时间')
    expect(zh.translation['Created time / Note']).toBe('创建时间 / 备注')
    expect(
      zh.translation['Recharge codes in this batch (total {{total}})']
    ).toBe('本批充值码（共 {{total}} 张）')
    for (const resource of Object.values(localizedResources)) {
      expect(resource.translation['Creation time']).not.toBe('Creation time')
      expect(resource.translation['Created time / Note']).toBeTruthy()
      expect(
        resource.translation['Recharge codes in this batch (total {{total}})']
      ).toBeTruthy()
    }
  })

  it('uses the confirmed Chinese model-selection wording', () => {
    expect(zh.translation['Current credential group']).toBe('当前 API Key 组')
    expect(zh.translation['Select this page ({{count}})']).toBe(
      '选择本页（{{count}}）'
    )
    expect(zh.translation['Selected models: {{count}}']).toBe(
      '已选 {{count}} 个模型'
    )
    expect(zh.translation['Reason (optional)']).toBe('原因（选填）')
  })

  it('localizes running-worker counts and recovery facts in every supported locale', () => {
    const resources = { en, fr, ja, ru, vi, 'zh-TW': zhTW, zh }
    for (const [locale, resource] of Object.entries(resources)) {
      const translations = resource.translation as Record<string, string>
      expect(translations['1 worker'], locale).toBeTruthy()
      expect(translations['{{count}} workers'], locale).toBeTruthy()
      expect(translations['Deployment target instances'], locale).toBeTruthy()
    }
    expect(en.translation['1 worker']).toBe('1 worker')
    expect(en.translation['{{count}} workers']).toBe('{{count}} workers')
    expect(fr.translation['{{count}} workers']).not.toContain('worker')
    expect(vi.translation['{{count}} workers']).not.toContain('worker')
    expect(vi.translation['Deployment target instances']).toBe(
      'Số phiên bản mục tiêu triển khai'
    )
  })

  it.each([
    ['en', en, 'API Key group', 'Add API Key group', 'Provider API Key groups'],
    ['zh', zh, 'API Key 组', '新增 API Key 组', '服务商 API Key 组'],
    ['zh-TW', zhTW, 'API Key 群組', '新增 API Key 群組', '供應商 API Key 群組'],
    [
      'fr',
      fr,
      'Groupe d’API Key',
      'Ajouter un groupe d’API Key',
      'Groupes d’API Key du fournisseur',
    ],
    [
      'ru',
      ru,
      'Группа API Key',
      'Добавить группу API Key',
      'Группы API Key поставщика',
    ],
    [
      'ja',
      ja,
      'API Key グループ',
      'API Key グループを追加',
      'プロバイダー API Key グループ',
    ],
    [
      'vi',
      vi,
      'Nhóm API Key',
      'Thêm nhóm API Key',
      'Nhóm API Key của nhà cung cấp',
    ],
  ] as const)(
    'uses the API Key group product term in %s',
    (_locale, resource, group, addGroup, providerGroups) => {
      expect(resource.translation['Credential group']).toBe(group)
      expect(resource.translation['Add credential group']).toBe(addGroup)
      expect(resource.translation['Provider credential groups']).toBe(
        providerGroups
      )
      expect(resource.translation['Replace API Key']).toBeTruthy()
    }
  )
})

it('keeps the shared New API "Current" label for login sessions', () => {
  // Canvas pricing uses its own status key; "Current" belongs to the core session list.
  expect(zh.translation.Current).toBe('当前')
  expect(zhTW.translation.Current).toBe('目前')
})

it('localizes customer price assignment labels in every supported language', () => {
  const keys = [
    'Confirm',
    'Confirm price plan change',
    'Current',
    'Current price plan',
    'Customer',
    'Customer price plan',
    'Customer price plan updated',
    'Effective at',
    'Ended at',
    'New price plan',
    'No other published price plans',
    'No price plan history',
    'Only new quotes use the new plan. Existing quotes and tasks keep their original prices.',
    'Operator',
    'Price plan',
    'Price plan change failed. Refresh the current plan before retrying.',
    'Price plan history',
    'Reason',
    'Refresh',
    'Review price plan change',
    'Select a published price plan',
    'Unable to load price plans or assignment history',
    'Unknown',
  ]
  for (const resource of Object.values(localizedResources)) {
    for (const key of keys) {
      expect((resource.translation as Record<string, string>)[key]).toBeTruthy()
    }
  }
})

it.each([
  ['zh-TW', zhTW, '名額占用中'],
  ['ja', ja, '一時的に満員'],
  ['fr', fr, 'Temporairement complet'],
  ['ru', ru, 'Временно заполнен'],
  ['vi', vi, 'Tạm thời đủ chỗ'],
] as const)(
  'keeps the UAT-021 temporary-full label exact in %s',
  (_locale, resource, expected) => {
    expect(resource.translation['Invite status TEMPORARILY_FULL']).toBe(
      expected
    )
  }
)

describe('provider error handling localization', () => {
  it.each([
    ['zh', zh],
    ['zh-TW', zhTW],
    ['ja', ja],
  ] as const)(
    'joins execution-setting help sentences without spaces in %s',
    (_locale, resource) => {
      const translation = resource.translation as Record<string, string>
      expect(translation['{{description}} {{current}}']).toBe(
        '{{description}}{{current}}'
      )
      for (const key of [
        'That is {{duration}}.',
        'Currently within {{duration}} after acceptance (limited by the execution deadline).',
      ]) {
        expect(translation[key], key).not.toMatch(/\{\{duration\}\}\s/)
      }
    }
  )
  const english = en.translation as Record<string, string>
  const customerViewKeys = Object.keys(english).filter((key) =>
    key.startsWith('Customer task view ')
  )
  const referenceMeanings = errorRuleJsonFieldReference.map(
    ([, meaning]) => meaning
  )
  it.each(Object.entries(localizedResources))(
    'translates the customer view and JSON field reference in %s',
    (_locale, resource) => {
      const translation = resource.translation as Record<string, string>
      expect(customerViewKeys.length).toBeGreaterThan(10)
      for (const key of [...customerViewKeys, ...referenceMeanings]) {
        expect(translation[key], key).toBeTypeOf('string')
        expect(translation[key]?.trim(), key).not.toBe('')
        // French shares the word “Points” with English, as in Canvas Web.
        if (_locale === 'fr' && key === 'Customer task view points') continue
        // A layout pattern rather than words: only the brackets differ by language.
        if (key === 'Customer task view deadline value') continue
        expect(translation[key], key).not.toBe(english[key])
      }
    }
  )
})

// EXECUTOR-CAPACITY-002: the execution pages and the task-log filters they link to.
const executorCapacitySources = [
  'ExecutionCapacityOverview.tsx',
  'ExecutionAttention.tsx',
  'ExecutionSettings.tsx',
  'ExecutorDrain.tsx',
  'RuntimeManagement.tsx',
  'AdminTaskLogs.tsx',
]
const executorCapacityKeys = [
  ...new Set(
    executorCapacitySources.flatMap((file) => {
      const source = readFileSync(
        resolve('src/features/canvas-cloud/components', file),
        'utf8'
      )
      return [
        ...source.matchAll(/\bt\(\s*(['"])(.*?)\1/gs),
        ...source.matchAll(/i18nKey=(['"])(.*?)\1/gs),
      ].map((match) => match[2])
    })
  ),
  'Result position waiting',
  'Result position generating',
  'Result position completed',
  'Result position failed',
  'Result file too large',
  'Failed after repeated result fetches',
  'Present (can be queried)',
  'Absent (cannot be queried)',
  'Has a provider task ID',
  '{{count}} tasks in the last 24 hours failed because the result file was too large',
  '{{count}} tasks in the last 24 hours failed after repeated attempts to fetch the result',
  '{{count}} executor instances are nearly full of tasks waiting for results',
  '{{count}} executor instances failed to reach the database repeatedly in the last 10 minutes',
  'defaultPollIntervalMs',
  'defaultDownloadRetryStatusCodes',
  'downloadRetryStatusCodes',
  'A result download that times out, loses its connection or answers with one of these statuses is tried again until the result retrieval deadline; other statuses fail after five tries. Used when an API Key group sets none; empty retries only timeouts and lost connections.',
  'A result download that times out, loses its connection or answers with one of these statuses is tried again until the result retrieval deadline; other statuses fail after five tries. Empty follows the global default.',
  'Enter HTTP statuses from 400 to 599, separated by commas',
  'outputRetrievalDeadlineMs',
  'Measured from task acceptance. After a result download or save fails, retries go on until this time at the latest; a counted failure, such as an expired address, stops after five tries. Empty uses 12 hours, or the execution deadline when that is longer.',
  'Wait at least as long as the execution deadline',
  'unknownReleaseMs',
  'deadlineMs',
  'streamIdleTimeoutMs',
  'requestConcurrency',
  'asyncInFlightLimit',
  'instanceConcurrency',
  'queryReservedConcurrency',
]

it.each(Object.entries({ en, ...localizedResources }))(
  'defines every executor capacity message in %s',
  (locale, resource) => {
    const translations = resource.translation as Record<string, string>
    for (const key of executorCapacityKeys) {
      expect(translations[key], `${locale}: ${key}`).toBeTypeOf('string')
      expect(translations[key], `${locale}: ${key}`).not.toBe('')
    }
  }
)

it('uses the plain execution wording in Chinese', () => {
  const translations = zh.translation as Record<string, string>
  expect(
    Object.fromEntries(
      [
        'Upstream task ID',
        'Group request concurrency',
        'Upstream unfinished asynchronous tasks',
        'Upstream unfinished asynchronous task limit',
        'Instance concurrency',
        'Query reserved concurrency',
        'Unknown result release wait (milliseconds)',
        'Execution deadline (milliseconds)',
        'streamIdleTimeoutMs',
        'Drain',
        'Draining',
        'Start draining',
        'Cancel draining',
        'Heartbeat interval (milliseconds)',
        'Lease duration (milliseconds)',
        'Scan interval (milliseconds)',
        'Latest heartbeat',
        'Service provider',
      ].map((key) => [key, translations[key]])
    )
  ).toEqual({
    'Upstream task ID': '服务商任务编号',
    'Group request concurrency': '同时请求数',
    'Upstream unfinished asynchronous tasks': '服务商处理中',
    'Upstream unfinished asynchronous task limit': '服务商处理中上限',
    'Instance concurrency': '实例同时处理数',
    'Query reserved concurrency': '查询结果预留数',
    'Unknown result release wait (milliseconds)':
      '无法查询时的退积分等待（毫秒）',
    'Execution deadline (milliseconds)': '最长处理时间（毫秒）',
    streamIdleTimeoutMs: '流式无数据超时（毫秒）',
    Drain: '暂停接单',
    Draining: '暂停接单中',
    'Start draining': '开始暂停接单',
    'Cancel draining': '恢复接单',
    'Heartbeat interval (milliseconds)': '报到间隔（毫秒）',
    'Lease duration (milliseconds)': '任务占用有效期（毫秒）',
    'Scan interval (milliseconds)': '检查新任务间隔（毫秒）',
    'Latest heartbeat': '最近报到',
    'Service provider': 'API 服务商',
  })
  // The task log uses the catalog field name alongside the provider task number.
  expect(executorCapacityKeys).toContain('Upstream model ID')
  for (const key of executorCapacityKeys) {
    if (key === 'Upstream model ID') {
      expect(translations[key]).toBe('上游模型 ID')
      continue
    }
    expect(translations[key], key).not.toMatch(
      /上游|异步在途|请求并发|实例并发|查询预留并发|结果不明释放|执行截止时间|流空闲|排空|心跳|租约|提供商/
    )
  }
})

describe('operation log localization', () => {
  const formatSource = readFileSync(
    resolve('src/features/canvas-cloud/audit-log-format.ts'),
    'utf8'
  )
  const operationLogKeys = [
    ...new Set([
      ...AUDIT_ACTIONS.map((action) => auditActionLabelKey(action) ?? action),
      auditActionLabelKey('task.execution.succeeded') ?? '',
      ...[
        ...formatSource.matchAll(
          /(?:label|objectType|idLabel|bucketLabel)\s*[:=]\s*'([^']+)'/g
        ),
      ].map((match) => match[1]),
      ...[...formatSource.matchAll(/thresholdPair\('([^']+)'\)/g)].map(
        (match) => match[1]
      ),
      'Operation log',
      'Operation source',
      'Operation object',
      'Basic information',
      'No operation logs',
      'No matching operation logs',
      'Unable to load operation logs',
      'You do not have permission to view operation logs.',
      'Copy {{label}}',
      'Copied {{label}}',
      'ADMIN_EARLY_RELEASE',
      'CLAIMED',
      'LEASE_EXPIRED_OR_RESTART',
      'CAPACITY_RECHECK',
      'QUEUE_OWNER_REJECTED',
      'SAFE_CAPACITY_FACTS_REPAIRED',
      'UNCERTAIN_PROVIDER_CALL_PRESERVED',
      'TEMPORARY_LOSS_EXPIRED',
      'WINDOW_MISSED_DURING_DOWNTIME',
    ]),
  ]

  it.each(Object.entries({ en, ...localizedResources }))(
    'names every operation-log action, object, ID and field in %s',
    (_locale, resource) => {
      const translations = resource.translation as Record<string, string>
      for (const key of operationLogKeys) {
        expect(translations[key], key).toBeTypeOf('string')
      }
    }
  )

  it.each(Object.entries(localizedResources))(
    'does not leave operation-log action codes untranslated in %s',
    (_locale, resource) => {
      const translations = resource.translation as Record<string, string>
      for (const key of operationLogKeys.filter((key) =>
        /^[a-z_]+\./.test(key)
      )) {
        expect(translations[key], key).not.toBe(key)
      }
    }
  )
})

describe('Canvas wording and Chinese punctuation', () => {
  const canvasSources = () => {
    const root = resolve(process.cwd(), 'src/features/canvas-cloud')
    const files: string[] = []
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = resolve(dir, entry.name)
        if (entry.isDirectory()) {
          if (entry.name !== '__tests__') walk(path)
        } else if (/\.tsx?$/.test(entry.name)) {
          files.push(path)
        }
      }
    }
    walk(root)
    return files.map((file) => ({ file, source: readFileSync(file, 'utf8') }))
  }

  it('hands label separators and brackets to translation so Chinese uses full-width marks', () => {
    for (const locale of [zh, zhTW]) {
      expect(locale.translation['{{label}}: ']).toBe('{{label}}：')
      expect(locale.translation['{{label}} ({{detail}})']).toBe(
        '{{label}}（{{detail}}）'
      )
    }
    expect(en.translation['{{label}}: ']).toBe('{{label}}: ')
    const concatenated = canvasSources().filter(({ source }) =>
      /\bt\((?:'[^']+'|`[^`]+`)\)\}?: |\{t\('[^']+'\)\} \(\{t\(/.test(source)
    )
    expect(concatenated.map(({ file }) => file)).toEqual([])
  })

  it('uses the unified activity names and "原因" in Chinese', () => {
    const values = Object.values(zh.translation as Record<string, string>)
    for (const retired of [
      '注册赠分',
      '邀请赠送',
      '等待发放',
      '审批理由',
      '审批原因',
      '评审理由',
      '手动赠送',
      '任务特价活动',
    ]) {
      expect(values.filter((value) => value.includes(retired))).toEqual([])
    }
    expect(zh.translation['Activity status WAITING']).toBe('待发放')
    expect('Activity status PENDING' in zh.translation).toBe(false)
    expect('Initial Bonus' in zh.translation).toBe(false)
  })
})
