/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
// The values a Channel form offers to send, by generation type: a text Channel offers its own few, the others all but
// those their canvas never sends.
const CHAT_SOURCES = new Set([
  'upstreamId',
  'prompt',
  'messages',
  'maxTokens',
  'fixed',
  'expr',
])
const NOT_OFFERED: Record<string, string[]> = {
  'video.generate': [
    'promptOptional',
    'imageOne',
    'background',
    'messages',
    'maxTokens',
    'size',
    'apiQuality',
    'count',
    'ratio',
    'imageFiles',
    'imagesBase64',
    'imagesAlways',
    'imagesByRole',
    'modelSize',
    'batchSize',
  ],
  'image.generate': [
    'videoFiles',
    'videosBase64',
    'audioFiles',
    'audiosBase64',
    'messages',
    'maxTokens',
    'durationSeconds',
    'generateAudio',
    'watermark',
    'videos',
    'audios',
    'firstFrame',
    'lastFrame',
    'orientation',
    'modelSize',
    'ratio',
    'imagesByRole',
    'imagesAlways',
  ],
  // An audio upstream reads the line and reference audio; it has no picture, length or image settings.
  'audio.generate': [
    'promptOptional',
    'imageOne',
    'negativePrompt',
    'background',
    'messages',
    'maxTokens',
    'aspectRatio',
    'quality',
    'durationSeconds',
    'generateAudio',
    'batchSize',
    'watermark',
    'size',
    'apiQuality',
    'count',
    'ratio',
    'modelSize',
    'orientation',
    'images',
    'imagesByRole',
    'imagesAlways',
    'imageFiles',
    'imagesBase64',
    'videos',
    'videoFiles',
    'videosBase64',
    'firstFrame',
    'lastFrame',
  ],
}

/** Whether a Channel of this generation type can send a value of this source. */
export function offersSource(capability: string, source: string): boolean {
  return capability === 'chat.generate'
    ? CHAT_SOURCES.has(source)
    : !NOT_OFFERED[capability]?.includes(source)
}
