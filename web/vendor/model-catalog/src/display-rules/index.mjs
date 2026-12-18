/**
 * What the canvas generation panel shows for a model. Canvas Web renders it and the admin form previews it, so one rule
 * change takes effect in both; each side keeps its own controls and styles.
 */
import { declaredDurations, declaresDuration, effectiveParamSchema, toolSourceBilledSeconds, toolSourceLengthProblem, audioSlotsOf, hintAccepts, numberOptionRangeIssue, optionLabelAccepts, textOptionMaxLengthAccepts, toolOperation, videoQualityShortEdge, videoUpscaleTierBlock } from "../request-validator/index.mjs";

const object = (value) => (value && typeof value === "object" && !Array.isArray(value) ? value : {});
const stringList = (value) => (Array.isArray(value) ? value.filter((entry) => typeof entry === "string") : []);

// Choice order (CATALOG-QUALITY-ORDER-001): the canvas shows choices in the order a model lists them, so Cloud serves its
// model list, price rows and import previews in this order and the admin editor shows and compares models in it; the
// stored order does not matter, and an unchanged list keeps it. A value none of these rules can read keeps its place
// after the ones they can; equal values keep theirs too, since the sort is stable.

// "720P" is 720, "1.5K" 1500 and "2K" 2000, ignoring case; other text has none.
function qualityRank(quality) {
  const match = typeof quality === "string" ? /^(\d+(?:\.\d+)?)([PK])$/i.exec(quality) : null;
  if (!match) return undefined;
  return Number(match[1]) * (match[2].toUpperCase() === "K" ? 1000 : 1);
}

// Width per height of "W:H", negated so that wider comes first; other text has none.
function aspectRatioRank(ratio) {
  const match = typeof ratio === "string" ? /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(ratio) : null;
  if (!match || !Number(match[1]) || !Number(match[2])) return undefined;
  return -Number(match[1]) / Number(match[2]);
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
export const compareAspectRatios = byRank(aspectRatioRank);

const CHOICE_ORDER = {
  qualities: compareQualities,
  aspectRatios: compareAspectRatios,
  apiQualities: byRank((quality) => { const index = API_QUALITY_ORDER.indexOf(quality); return index < 0 ? undefined : index; }),
};

/** The paramSchema lists the choice order applies to. */
export const CHOICE_ORDER_FIELDS = Object.freeze(Object.keys(CHOICE_ORDER));

/**
 * The paramSchema with its quality, aspect ratio and API quality lists in choice order, other fields unchanged; the
 * same object when every list is already in order, so a caller can tell by identity and nothing is copied.
 */
export function paramSchemaInChoiceOrder(schema) {
  const source = object(schema);
  let ordered = source;
  for (const [field, compare] of Object.entries(CHOICE_ORDER)) {
    const list = source[field];
    if (!Array.isArray(list)) continue;
    const sorted = [...list].sort(compare);
    if (sorted.every((value, index) => value === list[index])) continue;
    if (ordered === source) ordered = { ...source };
    ordered[field] = sorted;
  }
  return ordered;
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
    // A line shown under the control, such as the speed most lines read well at (AUDIO-EMOTION-001).
    const hint = hintAccepts(entry.hint) ? { hint: entry.hint } : {};
    if (entry.type === "boolean") return [{ key: entry.key, label: entry.label, type: "boolean", ...hint }];
    // A number option is chosen on a slider from min to max, moving step at a time.
    if (entry.type === "number") return numberOptionRangeIssue(entry.min, entry.max, entry.step) ? [] : [{ key: entry.key, label: entry.label, type: "number", min: entry.min, max: entry.max, step: entry.step, ...hint }];
    const values = Array.isArray(entry.values) ? entry.values.filter((value) => value && typeof value === "object" && typeof value.value === "string" && typeof value.label === "string").map((value) => ({ value: value.value, label: value.label })) : [];
    // A text option is written freely within a maxLength the validator allows; its values are only suggestions, so it
    // may have none.
    if (entry.type === "text") return textOptionMaxLengthAccepts(entry.maxLength) ? [{ key: entry.key, label: entry.label, type: "text", maxLength: entry.maxLength, values, ...hint }] : [];
    return entry.type === "enum" && values.length ? [{ key: entry.key, label: entry.label, type: "enum", values, ...hint }] : [];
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

/** The lengths offered for a request of this mode and quality, after the model's rules. */
export function durationOptions(schema, context) {
  const source = effectiveParamSchema(schema, context);
  const discrete = declaredDurations(source);
  if (discrete.length) return { values: discrete, discrete: true };
  if (!declaresDuration(source)) return { values: [], discrete: false };
  const range = object(source.durationRange);
  const min = Math.max(1, Math.trunc(Number(range.min) || 1));
  const max = Math.max(min, Math.trunc(Number(range.max) || min));
  const step = Math.max(1, Math.trunc(Number(range.step) || 1));
  const values = [];
  for (let value = min; value <= max; value += step) values.push(value);
  return { values, discrete: false };
}

/** A number option's value with as many decimals as its step, so 0.6 on a 0.1 step reads "0.6" and 1 reads "1.0". */
export function numberOptionValueLabel(option, value) {
  return value.toFixed(String(option.step).split(".")[1]?.length ?? 0);
}

export function generationPanelRules(input) {
  // The choices of the node's mode and quality: a rule may change them (CATALOG-PARAM-RULES-001).
  const schema = effectiveParamSchema(input?.paramSchema, { mode: input?.mode, quality: input?.quality ?? object(input?.defaultParams).quality });
  const defaults = object(input?.defaultParams);
  const limits = object(input?.referenceLimits);
  const video = input?.capability === "video.generate";
  const image = input?.capability === "image.generate";
  const backgroundModes = stringList(schema.backgroundModes);
  const durations = video ? durationOptions(schema) : { values: [], discrete: false };
  const tool = toolOperation(limits);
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
    // What an audio model's prompt is called and what each reference audio is for (AUDIO-EMOTION-001).
    promptLabel: input?.capability === "audio.generate" && optionLabelAccepts(schema.promptLabel) ? schema.promptLabel : undefined,
    audioSlots: input?.capability === "audio.generate" ? audioSlotsOf(limits) : [],
    optionDefaults: Object.fromEntries(modelOptionsFromSchema(schema).map((option) => [option.key, defaults[option.key]])),
    batchOptions: modelBatchOptions(schema),
    defaultBatchSize: typeof defaults.batchSize === "number" ? defaults.batchSize : undefined,
    // Toolbar models are used from a media node toolbar, not the generation panel (VIDEO-UPSCALE-001, DEPTH-VIDEO-001,
    // SEED-AUDIO-002); a model of another capability has no toolbar operation.
    toolOperation: tool && input?.capability === `${tool.sourceKind}.generate` ? tool : null,
    // A separation fills in its 分轨要求 for the customer to change (SEED-AUDIO-002).
    defaultPrompt: input?.capability === "audio.generate" && typeof schema.defaultPrompt === "string" ? schema.defaultPrompt : undefined,
    // A dub's one option, an enum, lists its target languages; each chosen language is a run of its own (SEED-AUDIO-002).
    dubLanguages: tool?.name === "dub" && input?.capability === "video.generate" ? modelOptionsFromSchema(schema).find((option) => option.type === "enum") : undefined,
    videoModes: video && !tool ? {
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
  const upscale = toolOperation(input?.referenceLimits)?.settings;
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
 * The panel of a toolbar operation that offers no tiers, for a source: the seconds it bills, or why the source cannot be
 * used. A depth video's and a dub's size follow the source (DEPTH-VIDEO-001, SEED-AUDIO-002); a separation holds against
 * these seconds. Canvas Web shows it and the admin form previews it.
 */
export function toolSourcePanelRules(input, source) {
  return { duration: sourceDuration(object(input?.paramSchema), source) };
}

// A toolbar operation bills the source's own seconds; the model's duration range limits its measured length, the one
// limit of the source's length, by the rule the Quote reads too.
function sourceDuration(schema, source) {
  return toolSourceLengthProblem(schema, source?.durationMs) ?? { seconds: toolSourceBilledSeconds(source?.durationMs) };
}
