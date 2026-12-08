/**
 * What the canvas generation panel shows for a model. Canvas Web renders it and the admin form previews it, so one rule
 * change takes effect in both; each side keeps its own controls and styles.
 */
import { declaredDurations, durationRangeForQuality, sourceVideoBilledSeconds, sourceVideoLengthProblem, videoDepthOperation, videoQualityShortEdge, videoToolOperation, videoUpscaleOperation, videoUpscaleTierBlock } from "../request-validator/index.mjs";

const object = (value) => (value && typeof value === "object" && !Array.isArray(value) ? value : {});
const stringList = (value) => (Array.isArray(value) ? value.filter((entry) => typeof entry === "string") : []);

// Choice order (CATALOG-QUALITY-ORDER-001): the canvas shows choices in the order a model lists them, so Cloud serves its
// model list, price rows and import previews in this order and the admin editor shows and compares models in it; the
// stored order does not matter, and an unchanged list keeps it. A value none of these rules can read keeps its place
// after the ones they can; equal values keep theirs too, since the sort is stable.

/** A resolution tier's rank, ignoring case: "720P" is 720, "1.5K" 1500 and "2K" 2000; other text has none. */
export function qualityRank(quality) {
  const match = typeof quality === "string" ? /^(\d+(?:\.\d+)?)([PK])$/i.exec(quality) : null;
  if (!match) return undefined;
  return Number(match[1]) * (match[2].toUpperCase() === "K" ? 1000 : 1);
}

/** Width per height of "W:H"; other text has none. */
export function aspectRatioValue(ratio) {
  const match = typeof ratio === "string" ? /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(ratio) : null;
  if (!match || !Number(match[1]) || !Number(match[2])) return undefined;
  return Number(match[1]) / Number(match[2]);
}

const API_QUALITY_ORDER = ["low", "medium", "high"];

function byRank(rank) {
  return (left, right) => {
    const a = rank(left);
    const b = rank(right);
    if (a === undefined || b === undefined) return (a === undefined) - (b === undefined);
    return a - b;
  };
}

/** Resolutions from low to high. */
export const compareQualities = byRank(qualityRank);
/** Aspect ratios from wide to tall. */
export const compareAspectRatios = byRank((ratio) => { const value = aspectRatioValue(ratio); return value === undefined ? undefined : -value; });
/** API qualities low, medium, high. */
export const compareApiQualities = byRank((quality) => { const index = API_QUALITY_ORDER.indexOf(quality); return index < 0 ? undefined : index; });

const CHOICE_ORDER = { qualities: compareQualities, aspectRatios: compareAspectRatios, apiQualities: compareApiQualities };

/** The paramSchema with its quality, aspect ratio and API quality lists in choice order; other fields are unchanged. */
export function paramSchemaInChoiceOrder(schema) {
  const ordered = { ...object(schema) };
  for (const [field, compare] of Object.entries(CHOICE_ORDER)) {
    if (Array.isArray(ordered[field])) ordered[field] = [...ordered[field]].sort(compare);
  }
  return ordered;
}

/** The first paramSchema list that is not in choice order, or undefined. */
export function choiceOrderIssue(schema) {
  const source = object(schema);
  const ordered = paramSchemaInChoiceOrder(source);
  return Object.keys(CHOICE_ORDER).find((field) => Array.isArray(source[field]) && source[field].some((value, index) => value !== ordered[field][index]));
}

/** Full reference has no field of its own: the canvas offers it when any reference type is on. */
export function videoModeSupported(mode, limits) {
  if (mode === "text-to-video") return limits.supportsTextToVideo !== false;
  if (mode === "image-to-video") return limits.supportsImageToVideo === true;
  if (mode === "first-last-frame") return limits.supportsStartEndFrames === true;
  return Boolean(limits.supportsImageReference || limits.supportsVideoReference || limits.supportsAudioReference);
}

export function modelOptionsFromSchema(schema) {
  const raw = object(schema).options;
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry) => {
    if (!entry || typeof entry !== "object" || typeof entry.key !== "string" || !entry.key || typeof entry.label !== "string") return [];
    if (entry.type === "boolean") return [{ key: entry.key, label: entry.label, type: "boolean" }];
    if (entry.type !== "enum" || !Array.isArray(entry.values)) return [];
    const values = entry.values.filter((value) => value && typeof value === "object" && typeof value.value === "string" && typeof value.label === "string").map((value) => ({ value: value.value, label: value.label }));
    return values.length ? [{ key: entry.key, label: entry.label, type: "enum", values }] : [];
  });
}

function batchLimit(value, fallback) {
  const number = Math.trunc(Number(value));
  return Number.isFinite(number) && number > 0 ? number : fallback;
}

/** Counts offered on the canvas; an equal minimum and maximum fixes the count. */
export function modelBatchOptions(schema) {
  const source = object(schema);
  const min = batchLimit(source.minBatchSize, 1);
  const max = Math.max(min, batchLimit(source.maxBatchSize, min));
  return Array.from({ length: max - min + 1 }, (_, index) => min + index);
}

export function durationOptions(schema, quality) {
  const source = object(schema);
  const discrete = declaredDurations(source);
  if (discrete.length) return { values: discrete, discrete: true };
  if (!Object.keys(object(source.durationRange)).length) return { values: [], discrete: false };
  const range = durationRangeForQuality(source, quality);
  const min = Math.max(1, Math.trunc(Number(range.min) || 1));
  const max = Math.max(min, Math.trunc(Number(range.max) || min));
  const step = Math.max(1, Math.trunc(Number(range.step) || 1));
  const values = [];
  for (let value = min; value <= max; value += step) values.push(value);
  return { values, discrete: false };
}

export function generationPanelRules(input) {
  const schema = object(input?.paramSchema);
  const defaults = object(input?.defaultParams);
  const limits = object(input?.referenceLimits);
  const video = input?.capability === "video.generate";
  const image = input?.capability === "image.generate";
  const backgroundModes = stringList(schema.backgroundModes);
  const durations = video ? durationOptions(schema, input?.quality ?? defaults.quality) : { values: [], discrete: false };
  return {
    aspectRatios: stringList(schema.aspectRatios),
    defaultAspectRatio: typeof defaults.aspectRatio === "string" ? defaults.aspectRatio : undefined,
    qualities: stringList(schema.qualities),
    defaultQuality: typeof defaults.quality === "string" ? defaults.quality : undefined,
    apiQualities: image ? stringList(schema.apiQualities) : [],
    defaultApiQuality: typeof defaults.apiQuality === "string" ? defaults.apiQuality : undefined,
    durations: durations.values,
    durationDiscrete: durations.discrete,
    defaultDuration: typeof defaults.durationSeconds === "number" ? defaults.durationSeconds : undefined,
    supportsAudioGeneration: video && (schema.supportsAudioGeneration === true || typeof defaults.generateAudio === "boolean"),
    defaultGenerateAudio: defaults.generateAudio === true,
    supportsTransparentBackground: image && backgroundModes.includes("transparent"),
    transparentNeedsSingleAlphaImage: schema.backgroundInput === "singleAlphaImage",
    modelOptions: modelOptionsFromSchema(schema),
    optionDefaults: Object.fromEntries(modelOptionsFromSchema(schema).map((option) => [option.key, defaults[option.key]])),
    batchOptions: modelBatchOptions(schema),
    defaultBatchSize: typeof defaults.batchSize === "number" ? defaults.batchSize : undefined,
    // Upscale and depth models are used from the video node toolbar, not the generation panel (VIDEO-UPSCALE-001, DEPTH-VIDEO-001).
    videoUpscale: video ? videoUpscaleOperation(limits) ?? null : null,
    videoDepth: video && videoDepthOperation(limits) !== undefined,
    videoModes: video && !videoToolOperation(limits) ? {
      textToVideo: videoModeSupported("text-to-video", limits),
      imageToVideo: videoModeSupported("image-to-video", limits),
      firstLastFrame: videoModeSupported("first-last-frame", limits),
      fullReference: videoModeSupported("image-reference", limits),
    } : null,
    regionEdit: image && Boolean(object(limits.imageOperations)["region-edit"]),
  };
}

/**
 * The upscale panel of a video node for a source: each tier the model lists, why it is not offered for this source, and
 * the size it makes (the source's short edge becomes the tier, the ratio is kept); and the seconds it bills, or why the
 * source cannot be upscaled. Canvas Web shows it and the admin form previews it.
 */
export function videoUpscalePanelRules(input, source) {
  const schema = object(input?.paramSchema);
  const upscale = videoUpscaleOperation(input?.referenceLimits);
  const width = Number(source?.width) || null;
  const height = Number(source?.height) || null;
  const tiers = stringList(schema.qualities).map((quality) => {
    const block = videoUpscaleTierBlock(upscale, quality, width, height);
    const edge = videoQualityShortEdge(quality);
    if (!edge || !width || !height) return { quality, ...(block ? { block } : {}), outputSize: null, sameSize: false };
    const even = (value) => Math.round(value / 2) * 2;
    const outputSize = width <= height ? { width: edge, height: even(height * edge / width) } : { width: even(width * edge / height), height: edge };
    return { quality, ...(block ? { block } : {}), outputSize, sameSize: outputSize.width === width && outputSize.height === height };
  });
  return { tiers, duration: sourceDuration(schema, source) };
}

/**
 * The depth panel of a video node for a source (DEPTH-VIDEO-001): the seconds it bills, or why the source cannot be used.
 * The depth video's size follows the source (the canvas sends it at most 540 on the short edge), so there is nothing to choose. Canvas Web shows it and the admin form previews it.
 */
export function videoDepthPanelRules(input, source) {
  return { duration: sourceDuration(object(input?.paramSchema), source) };
}

// A toolbar operation bills the source's own seconds; the model's duration range limits its measured length, the one
// limit of the source's length, by the rule the Quote reads too.
function sourceDuration(schema, source) {
  return sourceVideoLengthProblem(schema, source?.durationMs) ?? { seconds: sourceVideoBilledSeconds(source?.durationMs) };
}
