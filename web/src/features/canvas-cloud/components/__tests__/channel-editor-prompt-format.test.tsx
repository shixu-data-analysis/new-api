import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { ChannelEditor } from '../catalog-edit/ChannelEditor'

vi.mock('../../catalog-edit-api', async (original) => ({
  ...(await original<typeof import('../../catalog-edit-api')>()),
  getCurrentCatalog: () =>
    Promise.resolve({
      bundle: {
        providers: [{ id: 'acme', internalName: 'Acme' }],
        channels: [],
        adapterProfiles: [],
        openapiContracts: [],
        models: [],
      },
      sources: { providers: {}, channels: {}, models: {} },
      versions: { providers: {}, channels: {}, models: {} },
    }),
  getCatalogEditorOptions: () =>
    Promise.resolve({
      usageProtocols: [],
      textUsageProtocols: ['OPENAI_CHAT'],
      mediaDeliveries: ['public-url'],
      workflows: ['sync', 'async'],
      capabilities: [
        'image.generate',
        'video.generate',
        'audio.generate',
        'chat.generate',
      ],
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
}))

// TEXT-IMAGE-INPUT-001: a text Channel that sends images writes their references, so its form offers the setting.
describe('New Channel configuration', () => {
  it('offers the prompt reference forms for a text Channel', async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ChannelEditor
          mode={{ kind: 'new' }}
          onClose={() => undefined}
          onEditPresentation={() => undefined}
          onEditModel={() => undefined}
        />
      </QueryClientProvider>
    )
    fireEvent.change(await screen.findByLabelText('Generation type'), {
      target: { value: 'chat.generate' },
    })
    fireEvent.change(screen.getByLabelText('How to create'), {
      target: { value: 'blank' },
    })
    expect(
      await screen.findByLabelText('Image reference in the prompt')
    ).toBeInTheDocument()
  })
})

function renderBlankChannel(capability: string) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ChannelEditor
        mode={{ kind: 'new' }}
        onClose={() => undefined}
        onEditPresentation={() => undefined}
        onEditModel={() => undefined}
      />
    </QueryClientProvider>
  )
  return (async () => {
    fireEvent.change(await screen.findByLabelText('Generation type'), {
      target: { value: capability },
    })
    fireEvent.change(screen.getByLabelText('How to create'), {
      target: { value: 'blank' },
    })
  })()
}

// AUDIO-GENERATE-001: only a type that takes images offers a second submit for them.
// SEED-AUDIO-001: an audio Channel takes reference images too.
describe('Submit with reference images', () => {
  it.each(['image.generate', 'audio.generate'])(
    'is offered to a %s Channel',
    async (capability) => {
      await renderBlankChannel(capability)
      expect(
        await screen.findByText('Use another submit with reference images')
      ).toBeInTheDocument()
    }
  )

  it('is not offered to a text Channel', async () => {
    await renderBlankChannel('chat.generate')
    await screen.findByText('Request fields')
    expect(
      screen.queryByText('Use another submit with reference images')
    ).toBeNull()
  })
})
