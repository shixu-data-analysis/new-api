import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import type { Accepts } from '../catalog-channel-draft'
import type { SentFields } from '../catalog-edit-logic'
import type { CatalogModelDefinition } from '../catalog-edit-types'
import { ModelReferenceSection } from '../components/catalog-edit/ModelEditorSections'

function modelOf(
  capability: string,
  referenceLimits: Record<string, unknown> = {},
  paramSchema: Record<string, unknown> = {}
): CatalogModelDefinition {
  return {
    capability,
    release: { publicInteraction: { referenceLimits, paramSchema } },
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

// SEED-AUDIO-001: a model may refuse images sent with a video or audio.
describe('the combination rules', () => {
  it('turn on refusing images with a video or audio', async () => {
    const changes: Array<[string[], unknown]> = []
    renderSection(
      modelOf('video.generate', {
        supportsImageReference: true,
        supportsVideoReference: true,
      }),
      { reference: true, video: true },
      (path, value) => changes.push([path, value])
    )
    await userEvent.click(
      screen.getByRole('switch', {
        name: 'An image reference cannot go with a video or audio reference',
      })
    )
    expect(changes).toContainEqual([
      ['referenceLimits', 'rejectsImageWithVideoOrAudio'],
      true,
    ])
  })
})

// AUDIO-GENERATE-001: an audio model may require its reference voice.
// SEED-AUDIO-001: it may take reference images and videos too, and refuse an image with the others.
describe('an audio model', () => {
  it('offers image and video rows its Channel takes, and the rule refusing an image with them', async () => {
    const changes: Array<[string[], unknown]> = []
    renderSection(
      modelOf('audio.generate', {
        supportsImageReference: true,
        supportsVideoReference: true,
      }),
      { reference: true, video: true, audio: true },
      (path, value) => changes.push([path, value])
    )
    for (const name of [
      'Image reference',
      'Video reference',
      'Audio reference',
    ]) {
      expect(screen.getByRole('switch', { name })).toBeInTheDocument()
    }
    expect(
      screen.queryByLabelText('Reference images plus results, at most')
    ).not.toBeInTheDocument()
    await userEvent.click(
      screen.getByRole('switch', {
        name: 'An image reference cannot go with a video or audio reference',
      })
    )
    expect(changes).toContainEqual([
      ['referenceLimits', 'rejectsImageWithVideoOrAudio'],
      true,
    ])
  })

  it('offers no combination rule while it takes images only', () => {
    renderSection(modelOf('audio.generate', { supportsImageReference: true }), {
      reference: true,
      video: true,
      audio: true,
    })
    expect(
      screen.queryByRole('switch', {
        name: 'An image reference cannot go with a video or audio reference',
      })
    ).not.toBeInTheDocument()
  })

  it('offers only the audio row when its Channel takes only audio, with its fewest and most', async () => {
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

  it('explains why it has no reference materials', () => {
    renderSection(modelOf('audio.generate'), {})
    expect(
      screen.getByText(
        'Not available: the Channel configuration takes no reference images, videos or audio.'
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

// AUDIO-EMOTION-001: an audio model taking reference audio names what each audio is for, and names its prompt.
describe('audio slots', () => {
  const voice = { role: 'voice', label: '音色', required: true }
  const emotion = { role: 'emotion', label: '情绪', required: false }
  const slotted = (audioSlots: unknown[]) =>
    modelOf('audio.generate', {
      supportsAudioReference: true,
      minAudioReferences: 1,
      maxAudioReferences: 2,
      audioSlots,
    })

  it('adds a first slot as required, and the reference audio counts follow the slots', async () => {
    const calls: Array<[string[], unknown]> = []
    renderSection(
      modelOf('audio.generate', { supportsAudioReference: true }),
      { audio: true },
      (path, value) => calls.push([path, value])
    )
    await userEvent.click(screen.getByRole('button', { name: 'Add a slot' }))
    expect(calls).toEqual([
      [
        ['referenceLimits', 'audioSlots'],
        [{ role: '', label: '', required: true }],
      ],
      [['referenceLimits', 'minAudioReferences'], 1],
      [['referenceLimits', 'maxAudioReferences'], 1],
    ])
  })

  it('edits a slot, drops an emptied hint, moves a slot up and deletes one', async () => {
    const calls: Array<[string[], unknown]> = []
    renderSection(
      slotted([voice, { ...emotion, hint: '不加时沿用音色的语气' }]),
      { audio: true },
      (path, value) => calls.push([path, value])
    )
    fireEvent.change(
      screen.getAllByRole('textbox', { name: 'Name on the canvas' })[0],
      { target: { value: '声音' } }
    )
    expect(calls[0]).toEqual([
      ['referenceLimits', 'audioSlots'],
      [
        { ...voice, label: '声音' },
        { ...emotion, hint: '不加时沿用音色的语气' },
      ],
    ])
    calls.length = 0
    fireEvent.change(
      screen.getAllByRole('textbox', { name: 'Hint on the canvas' })[1],
      { target: { value: '' } }
    )
    expect(Object.keys((calls[0][1] as Array<object>)[1])).toEqual([
      'role',
      'label',
      'required',
    ])
    calls.length = 0
    await userEvent.click(screen.getByRole('button', { name: 'Move up' }))
    expect(calls).toEqual([
      [
        ['referenceLimits', 'audioSlots'],
        [{ ...emotion, hint: '不加时沿用音色的语气' }, voice],
      ],
      [['referenceLimits', 'minAudioReferences'], 1],
      [['referenceLimits', 'maxAudioReferences'], 2],
    ])
    calls.length = 0
    await userEvent.click(screen.getAllByRole('button', { name: 'Delete' })[0])
    expect(calls).toEqual([
      [
        ['referenceLimits', 'audioSlots'],
        [{ ...emotion, hint: '不加时沿用音色的语气' }],
      ],
      [['referenceLimits', 'minAudioReferences'], undefined],
      [['referenceLimits', 'maxAudioReferences'], 1],
    ])
  })

  it('are cleared with the reference audio they name', async () => {
    const calls: Array<[string[], unknown]> = []
    renderSection(slotted([voice, emotion]), { audio: true }, (path, value) =>
      calls.push([path, value])
    )
    await userEvent.click(
      screen.getByRole('switch', { name: 'Audio reference' })
    )
    expect(calls).toContainEqual([['referenceLimits', 'audioSlots'], undefined])
    // The minimum the slots wrote goes too: a model that takes no audio cannot require one.
    expect(calls).toContainEqual([
      ['referenceLimits', 'minAudioReferences'],
      undefined,
    ])
  })

  it('are not offered to an audio model without reference audio', () => {
    renderSection(modelOf('audio.generate'), { audio: true })
    expect(
      screen.queryByRole('button', { name: 'Add a slot' })
    ).not.toBeInTheDocument()
  })

  it("name an audio model's prompt, and only an audio model's", () => {
    const calls: Array<[string[], unknown]> = []
    renderSection(
      modelOf('audio.generate', {}, { promptLabel: '要朗读的台词' }),
      { audio: true },
      (path, value) => calls.push([path, value])
    )
    const field = screen.getByRole('textbox', {
      name: 'Prompt name on the canvas',
    })
    expect(field).toHaveValue('要朗读的台词')
    fireEvent.change(field, { target: { value: '' } })
    expect(calls).toEqual([[['paramSchema', 'promptLabel'], undefined]])
  })
})

// SEED-AUDIO-002: a video model can be made a dubbing model; an audio model a separation model with its default prompt.
describe('a video model can be made a dubbing model', () => {
  it('replaces another toolbar operation when dubbing is turned on', async () => {
    const calls: Array<[string[], unknown]> = []
    renderSection(
      modelOf('video.generate', { videoOperations: { depth: {} } }),
      { video: true },
      (path, value) => calls.push([path, value])
    )
    await userEvent.click(screen.getByRole('switch', { name: 'Dubbing only' }))
    expect(calls).toEqual([
      [['referenceLimits', 'videoOperations'], { dub: {} }],
    ])
  })

  it('cannot be turned on when the interface takes no video', () => {
    renderSection(modelOf('video.generate'), { first: true })
    expect(
      screen.getByRole('switch', { name: 'Dubbing only' })
    ).toHaveAttribute('aria-disabled', 'true')
  })
})

describe('an audio model can be made a separation model', () => {
  it('turns separation on while it takes a reference audio, leaving its tracks to fill in', async () => {
    const calls: Array<[string[], unknown]> = []
    renderSection(
      modelOf('audio.generate', { supportsAudioReference: true }),
      { audio: true },
      (path, value) => calls.push([path, value])
    )
    expect(screen.queryByLabelText('Default prompt')).not.toBeInTheDocument()
    await userEvent.click(
      screen.getByRole('switch', { name: 'Separation only' })
    )
    expect(calls).toEqual([
      [['referenceLimits', 'audioOperations'], { separate: {} }],
    ])
  })

  it('sets the estimated and most tracks and the default prompt once on', () => {
    const calls: Array<[string[], unknown]> = []
    renderSection(
      modelOf('audio.generate', {
        supportsAudioReference: true,
        audioOperations: { separate: { estimatedTracks: 3, maxTracks: 6 } },
      }),
      { audio: true },
      (path, value) => calls.push([path, value])
    )
    fireEvent.change(screen.getByLabelText('Most tracks'), {
      target: { value: '4' },
    })
    fireEvent.change(screen.getByLabelText('Default prompt'), {
      target: { value: '分成人声和伴奏' },
    })
    expect(calls).toEqual([
      [
        ['referenceLimits', 'audioOperations'],
        { separate: { estimatedTracks: 3, maxTracks: 4 } },
      ],
      [['paramSchema', 'defaultPrompt'], '分成人声和伴奏'],
    ])
  })

  it('cannot be turned on while it takes no reference audio', () => {
    renderSection(modelOf('audio.generate', { supportsImageReference: true }), {
      reference: true,
      audio: true,
    })
    expect(
      screen.getByRole('switch', { name: 'Separation only' })
    ).toHaveAttribute('aria-disabled', 'true')
  })
})
