import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import type { Accepts } from '../catalog-channel-draft'
import type { SentFields } from '../catalog-edit-logic'
import type { CatalogModelDefinition } from '../catalog-edit-types'
import { ModelReferenceSection } from '../components/catalog-edit/ModelEditorSections'

function modelOf(
  capability: string,
  referenceLimits: Record<string, unknown> = {}
): CatalogModelDefinition {
  return {
    capability,
    release: { publicInteraction: { referenceLimits } },
  } as unknown as CatalogModelDefinition
}

type Was = (
  keys: string[],
  named?: (before: unknown) => string
) => string | undefined

function renderSection(
  draft: CatalogModelDefinition,
  accepted: Accepts,
  set: (path: string[], value: unknown) => void = () => undefined,
  was: Was = () => undefined
) {
  render(
    <ModelReferenceSection
      draft={draft}
      base={null}
      sent={{} as SentFields}
      catalogValues={() => []}
      errors={{}}
      set={set}
      was={was}
      accepted={accepted}
    />
  )
}

describe('modes a model can turn on follow what its interface takes', () => {
  it('greys out first and last frames and full reference when the interface takes only the first frame', () => {
    renderSection(modelOf('video.generate'), { first: true })
    expect(
      screen.getByRole('switch', { name: 'Image to video' })
    ).not.toHaveAttribute('aria-disabled', 'true')
    expect(
      screen.getByRole('switch', { name: 'First and last frames' })
    ).toHaveAttribute('aria-disabled', 'true')
    expect(
      screen.getByText(
        'Not available: the Channel configuration does not take both frames, so first and last frames cannot be turned on.'
      )
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('switch', { name: 'Full reference' })
    ).not.toBeInTheDocument()
  })

  it('keeps a mode that is already on switchable, so it can be turned off', () => {
    renderSection(
      modelOf('video.generate', { supportsStartEndFrames: true }),
      {}
    )
    expect(
      screen.getByRole('switch', { name: 'First and last frames' })
    ).not.toHaveAttribute('aria-disabled', 'true')
    expect(
      screen.getByRole('switch', { name: 'Image to video' })
    ).toHaveAttribute('aria-disabled', 'true')
  })

  it('explains why an image model has no reference images', () => {
    renderSection(modelOf('image.generate'), {})
    expect(
      screen.getByText(
        'Not available: the Channel configuration does not take reference images, so reference images and camera angle, relight and region edit cannot be turned on.'
      )
    ).toBeInTheDocument()
  })
})

describe('a video model can be made an upscale model', () => {
  it('turns upscale on when the interface takes a video, without accepting the source resolution', async () => {
    const calls: Array<[string[], unknown]> = []
    renderSection(modelOf('video.generate'), { video: true }, (path, value) =>
      calls.push([path, value])
    )
    const upscale = screen.getByRole('switch', { name: 'Upscale only' })
    expect(upscale).not.toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(upscale)
    expect(calls).toEqual([
      [
        ['referenceLimits', 'videoOperations'],
        { upscale: { sameResolution: false } },
      ],
    ])
  })

  it('offers the same-resolution rebuild once on, and keeps upscale switchable off without a video', () => {
    renderSection(
      modelOf('video.generate', {
        videoOperations: { upscale: { sameResolution: true } },
      }),
      {}
    )
    expect(
      screen.getByRole('switch', { name: 'Upscale only' })
    ).not.toHaveAttribute('aria-disabled', 'true')
    expect(
      screen.getByRole('switch', {
        name: 'Accepts the source resolution (rebuilds at the same size)',
      })
    ).toBeChecked()
  })

  it('cannot be turned on when the interface takes no video', () => {
    renderSection(modelOf('video.generate'), { first: true })
    expect(
      screen.getByRole('switch', { name: 'Upscale only' })
    ).toHaveAttribute('aria-disabled', 'true')
  })
})

// DEPTH-VIDEO-001: a model serves one video toolbar operation, so its switches replace each other.
describe('a video model can be made a depth motion capture model', () => {
  it('turns depth motion capture on when the interface takes a video', async () => {
    const calls: Array<[string[], unknown]> = []
    renderSection(modelOf('video.generate'), { video: true }, (path, value) =>
      calls.push([path, value])
    )
    const depth = screen.getByRole('switch', {
      name: 'Depth motion capture only',
    })
    expect(depth).not.toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(depth)
    expect(calls).toEqual([
      [['referenceLimits', 'videoOperations'], { depth: {} }],
    ])
  })

  it('replaces depth motion capture when upscale is turned on', async () => {
    const calls: Array<[string[], unknown]> = []
    renderSection(
      modelOf('video.generate', { videoOperations: { depth: {} } }),
      { video: true },
      (path, value) => calls.push([path, value])
    )
    expect(
      screen.getByRole('switch', { name: 'Depth motion capture only' })
    ).toBeChecked()
    await userEvent.click(screen.getByRole('switch', { name: 'Upscale only' }))
    expect(calls).toEqual([
      [
        ['referenceLimits', 'videoOperations'],
        { upscale: { sameResolution: false } },
      ],
    ])
  })

  it('cannot be turned on when the interface takes no video', () => {
    renderSection(modelOf('video.generate'), { first: true })
    expect(
      screen.getByRole('switch', { name: 'Depth motion capture only' })
    ).toHaveAttribute('aria-disabled', 'true')
  })
})

// MEDIA-PIXEL-AV-LIMITS-001: reference video and audio capped together, typed in seconds and stored in milliseconds.
describe('video and audio together', () => {
  it('shows the stored milliseconds as seconds and stores what is typed in milliseconds', () => {
    const calls: Array<[string[], unknown]> = []
    renderSection(
      modelOf('video.generate', {
        supportsVideoReference: true,
        supportsAudioReference: true,
        maxTotalAudioVideoDurationMs: 30000,
      }),
      { video: true, audio: true },
      (path, value) => calls.push([path, value])
    )
    const field = screen.getByLabelText(
      'Longest video and audio together (seconds)'
    )
    expect(field).toHaveValue(30)
    fireEvent.change(field, { target: { value: '15' } })
    expect(calls.at(-1)).toEqual([
      ['referenceLimits', 'maxTotalAudioVideoDurationMs'],
      15000,
    ])
  })

  it('shows the published value in seconds beside a changed field', () => {
    const published: Was = (keys, named) =>
      keys.join('.') === 'referenceLimits.maxTotalAudioVideoDurationMs'
        ? (named?.(30000) ?? String(30000))
        : undefined
    renderSection(
      modelOf('video.generate', {
        supportsVideoReference: true,
        supportsAudioReference: true,
        maxTotalAudioVideoDurationMs: 15000,
      }),
      { video: true, audio: true },
      undefined,
      published
    )
    expect(screen.getByText('Original: 30')).toBeInTheDocument()
  })

  it('is not offered when the model takes no video or audio reference', () => {
    renderSection(modelOf('video.generate', { supportsImageReference: true }), {
      reference: true,
    })
    expect(
      screen.queryByLabelText('Longest video and audio together (seconds)')
    ).not.toBeInTheDocument()
  })
})

// AUDIO-GENERATE-001: an audio model takes only the reference voice, which it may require.
describe('an audio model', () => {
  it('offers only the audio row, with its fewest and most', async () => {
    const changes: Array<[string[], unknown]> = []
    renderSection(modelOf('audio.generate'), { audio: true }, (path, value) =>
      changes.push([path, value])
    )
    expect(
      screen.getByRole('switch', { name: 'Audio reference' })
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('switch', { name: 'Image reference' })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByLabelText('Reference images plus results, at most')
    ).not.toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Fewest Audio'), '1')
    expect(changes).toContainEqual([
      ['referenceLimits', 'minAudioReferences'],
      1,
    ])
  })

  it('explains why it has no reference audio', () => {
    renderSection(modelOf('audio.generate'), {})
    expect(
      screen.getByText(
        'Not available: the Channel configuration does not take reference audio.'
      )
    ).toBeInTheDocument()
    expect(
      screen.queryByText(
        'Not available: the Channel configuration does not take reference images, so reference images and camera angle, relight and region edit cannot be turned on.'
      )
    ).not.toBeInTheDocument()
  })

  it('leaves a video model without a fewest audio', () => {
    renderSection(modelOf('video.generate', { supportsAudioReference: true }), {
      audio: true,
    })
    expect(screen.getByLabelText('Most Audio')).toBeInTheDocument()
    expect(screen.queryByLabelText('Fewest Audio')).not.toBeInTheDocument()
  })
})

// TEXT-IMAGE-TOKENS-EDIT-001: a text model that takes images sets what one image counts in the form.
describe('a text model that takes images', () => {
  function textModel(
    referenceLimits: Record<string, unknown>,
    paramSchema: Record<string, unknown> = {}
  ) {
    return {
      capability: 'chat.generate',
      release: { publicInteraction: { referenceLimits, paramSchema } },
    } as unknown as CatalogModelDefinition
  }

  it('sets the input Tokens per reference image while image references are on', () => {
    const calls: Array<[string[], unknown]> = []
    renderSection(
      textModel({ supportsImageReference: true }, { imageInputTokens: 1600 }),
      { reference: true },
      (path, value) => calls.push([path, value])
    )
    const field = screen.getByLabelText('Input Tokens per reference image')
    expect(field).toHaveValue(1600)
    fireEvent.change(field, { target: { value: '2000' } })
    expect(calls.at(-1)).toEqual([['paramSchema', 'imageInputTokens'], 2000])
  })

  it('hides the field while image references are off', () => {
    renderSection(textModel({}), { reference: true })
    expect(
      screen.queryByLabelText('Input Tokens per reference image')
    ).not.toBeInTheDocument()
  })

  it('removes the input Tokens per reference image when image references are turned off', async () => {
    const calls: Array<[string[], unknown]> = []
    renderSection(
      textModel({ supportsImageReference: true }, { imageInputTokens: 1600 }),
      { reference: true },
      (path, value) => calls.push([path, value])
    )
    await userEvent.click(
      screen.getByRole('switch', { name: 'Image reference' })
    )
    expect(calls).toEqual([
      [['referenceLimits', 'supportsImageReference'], false],
      [['paramSchema', 'imageInputTokens'], undefined],
    ])
  })
})

// AUDIO-EMOTION-001: an audio model taking reference audio can read the second one as the emotion.
describe('an emotion reference', () => {
  it('is offered only while the audio model takes reference audio, and is stored as true or nothing', async () => {
    const calls: Array<[string[], unknown]> = []
    renderSection(
      modelOf('audio.generate', { supportsAudioReference: true }),
      { audio: true },
      (path, value) => calls.push([path, value])
    )
    await userEvent.click(
      screen.getByRole('switch', {
        name: 'The second audio is the emotion reference',
      })
    )
    expect(calls).toEqual([
      [['referenceLimits', 'supportsEmotionAudioReference'], true],
    ])
  })

  it('is cleared with the reference audio it reads', async () => {
    const calls: Array<[string[], unknown]> = []
    renderSection(
      modelOf('audio.generate', {
        supportsAudioReference: true,
        supportsEmotionAudioReference: true,
      }),
      { audio: true },
      (path, value) => calls.push([path, value])
    )
    expect(
      screen.getByRole('switch', {
        name: 'The second audio is the emotion reference',
      })
    ).toBeChecked()
    await userEvent.click(
      screen.getByRole('switch', { name: 'Audio reference' })
    )
    expect(calls).toContainEqual([
      ['referenceLimits', 'supportsEmotionAudioReference'],
      undefined,
    ])
  })

  it('is not offered to an audio model without reference audio', () => {
    renderSection(modelOf('audio.generate'), { audio: true })
    expect(
      screen.queryByRole('switch', {
        name: 'The second audio is the emotion reference',
      })
    ).not.toBeInTheDocument()
  })
})
