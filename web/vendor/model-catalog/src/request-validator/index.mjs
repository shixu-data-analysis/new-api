/** Catalog-driven request validation shared by browser and server runtimes. */
export const REQUEST_VALIDATOR_VERSION = "1.38.0";
export const REQUEST_VALIDATOR_VECTORS_SHA256 = "779a718bb8be9b387288bec9e775265f947035e4903191520c16e01888aa3a8e";

export const CatalogRequestIssueCode = Object.freeze({
  PROMPT_TOO_LONG: "PROMPT_TOO_LONG",
  PROMPT_TOO_SHORT: "PROMPT_TOO_SHORT",
  REFERENCE_COUNT_BELOW_MINIMUM: "REFERENCE_COUNT_BELOW_MINIMUM",
  REFERENCE_COUNT_EXCEEDS_MAXIMUM: "REFERENCE_COUNT_EXCEEDS_MAXIMUM",
  TOTAL_REFERENCE_COUNT_EXCEEDS_MAXIMUM: "TOTAL_REFERENCE_COUNT_EXCEEDS_MAXIMUM",
  REFERENCE_COMBINATION_UNSUPPORTED: "REFERENCE_COMBINATION_UNSUPPORTED",
  MEDIA_FORMAT_UNSUPPORTED: "MEDIA_FORMAT_UNSUPPORTED",
  MEDIA_FILE_TOO_LARGE: "MEDIA_FILE_TOO_LARGE",
  MEDIA_TOTAL_SIZE_EXCEEDED: "MEDIA_TOTAL_SIZE_EXCEEDED",
  MEDIA_DURATION_OUT_OF_RANGE: "MEDIA_DURATION_OUT_OF_RANGE",
  MEDIA_TOTAL_DURATION_EXCEEDED: "MEDIA_TOTAL_DURATION_EXCEEDED",
  AUDIO_VIDEO_TOTAL_DURATION_EXCEEDED: "AUDIO_VIDEO_TOTAL_DURATION_EXCEEDED",
  MEDIA_WIDTH_OUT_OF_RANGE: "MEDIA_WIDTH_OUT_OF_RANGE",
  MEDIA_HEIGHT_OUT_OF_RANGE: "MEDIA_HEIGHT_OUT_OF_RANGE",
  MEDIA_SHORT_EDGE_OUT_OF_RANGE: "MEDIA_SHORT_EDGE_OUT_OF_RANGE",
  MEDIA_PIXELS_OUT_OF_RANGE: "MEDIA_PIXELS_OUT_OF_RANGE",
  MEDIA_ASPECT_RATIO_OUT_OF_RANGE: "MEDIA_ASPECT_RATIO_OUT_OF_RANGE",
  MEDIA_FRAME_RATE_OUT_OF_RANGE: "MEDIA_FRAME_RATE_OUT_OF_RANGE",
  PARAMETER_VALUE_UNSUPPORTED: "PARAMETER_VALUE_UNSUPPORTED",
  REQUIRED_MEDIA_METADATA_MISSING: "REQUIRED_MEDIA_METADATA_MISSING",
  REFERENCE_VIDEO_ABOVE_PRICED_TIERS: "REFERENCE_VIDEO_ABOVE_PRICED_TIERS",
});

// These are the catalog fields that the shared request validator actually interprets.
// Keeping the schema allowlist derived from this contract prevents catalog-only rules.
export const REQUEST_VALIDATOR_PARAM_SCHEMA_FIELDS = Object.freeze([
  "aspectRatios", "qualities", "apiQualities", "backgroundModes", "backgroundInput", "minBatchSize", "maxBatchSize", "durationRange", "durations", "rules", "supportsAudioGeneration", "options",
  "minOutputTokens",
]);
export const REQUEST_VALIDATOR_DURATION_FIELDS = Object.freeze(["min", "max", "step"]);
export const REQUEST_VALIDATOR_OPTION_FIELDS = Object.freeze(["key", "label", "type", "values", "maxLength", "min", "max", "step", "hint"]);
export const REQUEST_VALIDATOR_OPTION_VALUE_FIELDS = Object.freeze(["value", "label"]);
export const REQUEST_VALIDATOR_OPTION_TYPES = Object.freeze(["enum", "boolean", "text", "number"]);
// The admin form and the canvas show a text option in a few lines; a longer limit would be a second prompt.
export const TEXT_OPTION_MAX_LENGTH = 500;
export const REQUEST_VALIDATOR_REFERENCE_LIMIT_FIELDS = Object.freeze([
  "minImageReferences", "maxImageReferences", "maxVideoReferences", "minAudioReferences", "maxAudioReferences", "maxTotalReferences", "maxImagesWithResults", "minPromptCharacters",
  "maxPromptCharacters", "maxTotalAudioVideoDurationMs",
  "supportsTextToVideo", "supportsImageToVideo", "supportsStartEndFrames", "supportsImageReference", "supportsVideoReference", "supportsAudioReference",
  "requiresImageInputWithVideo", "requiresVisualInputWithAudio", "rejectsImageWithVideoOrAudio", "videoOperations", "audioOperations", "audioSlots",
]);
/**
 * The role a material carries after a Profile's advanced.media.roleMap: the mapped name when the map holds a non-empty
 * string for the role, trimmed, else the role itself. The Executors, the request previews and the Catalog check share it.
 */
export function mappedMediaRole(roleMap, role) {
  const map = object(roleMap);
  const mapped = Object.hasOwn(map, role) ? map[role] : undefined;
  return typeof mapped === "string" && mapped.trim() ? mapped.trim() : role;
}
/** The role of a reference audio on a model that declares no audio slots. */
export const AUDIO_REFERENCE_ROLE = "audio-reference";
// The fields of one audio slot: the role its audio is sent with, its name on the canvas, whether it must be filled, a hint.
const AUDIO_SLOT_FIELDS = Object.freeze(["role", "label", "required", "hint"]);
// One slot: a role (the inputRole its audio carries: lowercase letters, digits and hyphens, starting with a letter), a
// label, whether it is required, an optional hint, and nothing else.
function audioSlotAccepts(slot) {
  return Boolean(slot) && typeof slot === "object" && !Array.isArray(slot)
    && Object.keys(slot).every((key) => AUDIO_SLOT_FIELDS.includes(key))
    && typeof slot.role === "string" && /^[a-z][a-z0-9-]{0,63}$/.test(slot.role)
    && optionLabelAccepts(slot.label) && typeof slot.required === "boolean"
    && (slot.hint === undefined || hintAccepts(slot.hint));
}
/**
 * Why a model's audio slots break the Catalog rule, or undefined when it declares none or keeps the rule. The canvas fills
 * the slots in order, so the required ones come first, and the audio counts are the slots': the required ones at least,
 * all of them at most. kind: "capability" (given a capability, the model is not an audio model), "shape" (no slots, a
 * slot that is not one, or a role twice), "order", "optional" (more than one optional slot) or "counts". The Catalog check reports the message; the admin form
 * names the kind in its own words.
 */
export function audioSlotsIssue(limits, capability) {
  const value = object(limits);
  const slots = value.audioSlots;
  if (slots === undefined) return undefined;
  if (capability !== undefined && capability !== "audio.generate") return { kind: "capability", message: "audioSlots is only for audio.generate models" };
  if (!Array.isArray(slots) || slots.length === 0) return { kind: "shape", message: "audioSlots must list at least one slot" };
  const unfit = slots.findIndex((slot) => !audioSlotAccepts(slot));
  if (unfit >= 0) return { kind: "shape", message: `audioSlots[${unfit}] must have a role of lowercase letters, digits and hyphens starting with a letter, a label of at most ${OPTION_LABEL_MAX_LENGTH} characters, a boolean required and an optional hint of at most ${HINT_MAX_LENGTH} characters, and nothing else` };
  if (new Set(slots.map((slot) => slot.role)).size < slots.length) return { kind: "shape", message: "audioSlots must not repeat a role" };
  if (slots.some((slot, index) => slot.required && index > 0 && !slots[index - 1].required)) return { kind: "order", message: "audioSlots must list the required slots first" };
  // The n-th audio fills the n-th slot, so a second optional slot could not be filled without the first.
  if (slots.filter((slot) => !slot.required).length > 1) return { kind: "optional", message: "audioSlots may have at most one optional slot" };
  const required = slots.filter((slot) => slot.required).length;
  if (value.supportsAudioReference !== true || (value.minAudioReferences ?? 0) !== required || value.maxAudioReferences !== slots.length) {
    return { kind: "counts", required, count: slots.length, message: `audioSlots needs supportsAudioReference, minAudioReferences equal to the required slots (${required}) and maxAudioReferences equal to the slots (${slots.length})` };
  }
  return undefined;
}
/**
 * The audio slots a model declares in referenceLimits.audioSlots (AUDIO-EMOTION-001): what each reference audio is for, in
 * order, such as a voice and then an optional emotion. The canvas sends the n-th audio with the n-th slot's role. It is []
 * when none is declared, the value is no list or a slot has no string role; any other list comes back as written, so only
 * audioSlotsIssue says whether it is valid.
 */
export function audioSlotsOf(limits) {
  const slots = object(limits).audioSlots;
  if (!Array.isArray(slots) || !slots.every((slot) => slot && typeof slot === "object" && typeof slot.role === "string")) return [];
  return slots;
}
export const REQUEST_VALIDATOR_MEDIA_CONSTRAINT_FIELDS = Object.freeze([
  "formats", "minDurationMs", "maxDurationMs", "maxTotalDurationMs", "totalDurationWithinOutput", "maxTotalDurationWithOutputMs", "maxFileSizeBytes", "maxTotalFileSizeBytes",
  "minShortEdgePx", "maxShortEdgePx", "minWidthPx", "maxWidthPx", "minHeightPx", "maxHeightPx", "minPixels", "maxPixels", "minAspectRatio", "maxAspectRatio", "minFrameRate", "maxFrameRate",
]);

// The canvas draws, and the admin form accepts, a ratio only when both sides are positive numbers.
export function isAspectRatio(value) {
  const match = typeof value === "string" ? /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(value) : null;
  return match !== null && Number(match[1]) > 0 && Number(match[2]) > 0;
}

// Cloud compares state values as exact text and treats an unmatched value as still running, so a forgotten comma
// ("queued pending") or a value in two groups would poll until the task times out.
export function profileStatesIssue(states) {
  const groupOf = new Map();
  for (const [group, values] of Object.entries(object(states))) {
    if (!Array.isArray(values)) continue;
    for (const value of values) {
      if (typeof value !== "string") continue;
      if (/\s/.test(value)) return `states.${group} value "${value}" must not contain whitespace`;
      const other = groupOf.get(value);
      if (other !== undefined && other !== group) return `states value "${value}" must not be in both ${other} and ${group}`;
      groupOf.set(value, group);
    }
  }
  return undefined;
}

const object = (value) => value && typeof value === "object" && !Array.isArray(value) ? value : {};
const has = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
const positiveInteger = (value) => typeof value === "number" && Number.isSafeInteger(value) && value > 0;
const nonNegativeInteger = (value) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).sort(([left], [right]) => left.localeCompare(right)).map(([key, entry]) => [key, stable(entry)]));
  return value;
}

function issueValue(value) {
  return typeof value === "string" || typeof value === "number" ? value : JSON.stringify(stable(value)) ?? String(value);
}

function add(issues, code, field, details = {}) { issues.push({ code, field, ...details }); }

function addMissingMetadata(issues, field, details) {
  const duplicate = issues.some((issue) => issue.code === CatalogRequestIssueCode.REQUIRED_MEDIA_METADATA_MISSING
    && issue.field === field
    && issue.assetId === details.assetId
    && issue.assetIndex === details.assetIndex);
  if (!duplicate) add(issues, CatalogRequestIssueCode.REQUIRED_MEDIA_METADATA_MISSING, field, details);
}

export function resolveCatalogRequest({ interaction, parameterBindings, request } = {}) {
  const capability = object(interaction);
  const bindings = object(parameterBindings);
  const submitted = object(request);
  const issues = [];
  for (const [field, expected] of Object.entries(bindings)) {
    if (has(submitted, field) && JSON.stringify(stable(submitted[field])) !== JSON.stringify(stable(expected))) {
      add(issues, CatalogRequestIssueCode.PARAMETER_VALUE_UNSUPPORTED, field, { actual: issueValue(submitted[field]), allowed: [issueValue(expected)] });
    }
  }
  return { request: { ...object(capability.defaultParams), ...bindings, ...submitted }, issues };
}

function metadataFromRequest(request, issues) {
  const ids = request.inputAssetIds;
  const raw = request.inputAssetMetadata;
  if (ids === undefined && raw === undefined) return [];
  if (!Array.isArray(ids)) {
    if (Array.isArray(raw)) for (const [assetIndex, entry] of raw.entries()) addMissingMetadata(issues, "inputAssetIds", { assetIndex, ...(typeof entry?.inputAssetId === "string" ? { assetId: entry.inputAssetId } : {}) });
    else addMissingMetadata(issues, "inputAssetIds", {});
    return [];
  }
  const seenIds = new Set();
  for (const [assetIndex, assetId] of ids.entries()) {
    if (typeof assetId !== "string" || !assetId) addMissingMetadata(issues, "inputAssetIds", { assetIndex, ...(typeof assetId === "string" ? { assetId } : {}) });
    else if (seenIds.has(assetId)) addMissingMetadata(issues, "inputAssetIds", { assetId, assetIndex });
    else seenIds.add(assetId);
  }
  if (ids.some((id) => typeof id !== "string" || !id) || seenIds.size !== ids.length) return [];
  if (!Array.isArray(raw)) {
    for (const assetId of ids) addMissingMetadata(issues, "inputAssetMetadata", { assetId });
    return [];
  }

  const entries = raw.map((entry, assetIndex) => ({ value: object(entry), assetIndex }));
  const metadataIds = new Map();
  for (const { value, assetIndex } of entries) {
    const assetId = value.inputAssetId;
    if (typeof assetId !== "string" || !ids.includes(assetId)) addMissingMetadata(issues, "inputAssetId", { assetIndex, ...(typeof assetId === "string" ? { assetId } : {}) });
    else if (metadataIds.has(assetId)) addMissingMetadata(issues, "inputAssetId", { assetId, assetIndex });
    else metadataIds.set(assetId, assetIndex);
  }

  return ids.flatMap((assetId) => {
    const matches = entries.filter(({ value }) => value.inputAssetId === assetId);
    if (matches.length !== 1) {
      addMissingMetadata(issues, "inputAssetMetadata", { assetId });
      return [];
    }
    const { value } = matches[0];
    const details = { assetId };
    let complete = true;
    if (!["IMAGE", "VIDEO", "AUDIO"].includes(value.mediaType)) {
      addMissingMetadata(issues, "mediaType", details);
      complete = false;
    }
    if (!complete) return [];
    return [{ ...value, ...details, ...(typeof value.mimeType === "string" ? { mimeType: value.mimeType.toLowerCase() } : {}) }];
  });
}

function mediaRules(interaction) {
  const direct = object(interaction.mediaConstraints);
  const result = {};
  for (const kind of Object.keys(direct)) result[kind] = { ...object(direct[kind]) };
  return result;
}

/**
 * Whether a request to this model needs a prompt: every Catalog model declares minPromptCharacters, and only 0 (a video
 * tool, a model the upstream prompts itself) takes none. A local model that declares nothing still needs one. The canvas
 * reads this before submitting; a provided prompt is checked against the minimum by validateCatalogRequest.
 */
export function promptRequired(referenceLimits) {
  return object(referenceLimits).minPromptCharacters !== 0;
}

/**
 * How many images a text model takes: none unless it declares supportsImageReference with a positive maxImageReferences.
 * A text request carries images only through a template that sends them, so an undeclared limit means none here, not
 * an unknown one. canvas-app's local text requests and Cloud's Quote read this one rule.
 */
export function textModelImageLimit(referenceLimits) {
  const limits = object(referenceLimits);
  return limits.supportsImageReference === true && positiveInteger(limits.maxImageReferences) ? limits.maxImageReferences : 0;
}

const MEDIA_LIMIT_FIELDS = Object.freeze({
  image: ["supportsImageReference", "maxImageReferences"],
  video: ["supportsVideoReference", "maxVideoReferences"],
  audio: ["supportsAudioReference", "maxAudioReferences"],
});

/**
 * Whether some request validateCatalogRequest passes can carry a material kind, read from what the model declares: a
 * text model the images textModelImageLimit allows; otherwise not when its maximum is 0, and only through a declared
 * way in: the kind's support flag set to true, a positive maximum or minimum the flag does not refuse, or image-to-video
 * or first and last frames (images). A kind left undeclared is not counted. The Catalog's
 * delivery check reads it, so a Profile sends every kind a request can carry.
 */
export function modelTakesMedia(capability, referenceLimits, kind) {
  const limits = object(referenceLimits);
  if (capability === "chat.generate") return kind === "image" && textModelImageLimit(limits) > 0;
  const [flag, maximumField] = MEDIA_LIMIT_FIELDS[kind] ?? [];
  if (!flag || (nonNegativeInteger(limits[maximumField]) && limits[maximumField] === 0)) return false;
  if (limits[flag] === true) return true;
  if (kind === "image" && (limits.supportsImageToVideo === true || limits.supportsStartEndFrames === true)) return true;
  const minimumField = kind === "image" ? "minImageReferences" : kind === "audio" ? "minAudioReferences" : undefined;
  return limits[flag] !== false && (positiveInteger(limits[maximumField]) || (minimumField !== undefined && positiveInteger(limits[minimumField])));
}

/**
 * The fixed durations a model offers instead of a range (paramSchema.durations), ascending and without repeats; empty when
 * the model declares a range. Request checks, usage estimates and the canvas controls all read the choices through this.
 */
export function declaredDurations(paramSchema) {
  const durations = object(paramSchema).durations;
  if (!Array.isArray(durations)) return [];
  return [...new Set(durations.filter((value) => positiveInteger(value)))].sort((left, right) => left - right);
}

/** The request modes a video model's paramSchema rule may name in when.mode. */
export const PARAM_RULE_MODES = Object.freeze(["text-to-video", "image-to-video", "first-last-frame", "image-reference"]);
/**
 * The paramSchema fields a rule may set. Qualities are not among them: Cloud prices a model by its qualities, so a rule
 * that offered another quality would offer one without a price.
 */
export const PARAM_RULE_SET_FIELDS = Object.freeze(["aspectRatios", "durationRange", "durations"]);
/**
 * The aspect ratio a video model offers when the output's shape is not chosen: with a first frame the video takes the
 * frame's shape (the last frame's when it has only that), otherwise the upstream decides. The Executor sends no aspect
 * ratio for it.
 */
export const ADAPTIVE_ASPECT_RATIO = "adaptive";

/**
 * The paramSchema a request meets: the model's own, with each rule whose conditions the request meets applied in order
 * (a later rule wins). A rule's condition lists the modes or qualities it is for; a request without that value meets none.
 * durationRange merges the bounds it names; durations or a range replaces the other form. Request checks, the canvas
 * controls and the admin preview all read the choices through this.
 */
export function effectiveParamSchema(paramSchema, context = {}) {
  const { rules, ...schema } = object(paramSchema);
  if (!Array.isArray(rules)) return schema;
  const values = object(context);
  for (const rule of rules) {
    const when = object(object(rule).when);
    const conditions = Object.entries(when);
    if (!conditions.length || !conditions.every(([field, allowed]) => Array.isArray(allowed) && allowed.includes(values[field]))) continue;
    for (const [field, value] of Object.entries(object(object(rule).set))) {
      if (field === "durationRange") {
        schema.durationRange = { ...object(schema.durationRange), ...object(value) };
        delete schema.durations;
      } else if (field === "durations") {
        schema.durations = value;
        delete schema.durationRange;
      } else schema[field] = value;
    }
  }
  return schema;
}

/**
 * Every paramSchema a model's requests can meet: one for each mode (and none) by each of its qualities (and none). The
 * Catalog check and the usage estimate check read it so that every choice a rule offers is checked.
 */
export function paramSchemaVariants(paramSchema) {
  const qualities = Array.isArray(object(paramSchema).qualities) ? object(paramSchema).qualities : [];
  return [undefined, ...PARAM_RULE_MODES].flatMap((mode) => [undefined, ...qualities].map((quality) => ({ mode, quality, schema: effectiveParamSchema(paramSchema, { mode, quality }) })));
}

/** Every aspect ratio a model offers in some request: its own and those its rules set, in first-seen order. */
export function offeredAspectRatios(paramSchema) {
  return [...new Set(paramSchemaVariants(paramSchema).flatMap(({ schema }) => (Array.isArray(schema.aspectRatios) ? schema.aspectRatios : [])))];
}

/**
 * Whether a model offers the output length as a choice: fixed durations, or a duration range, which always sets a bound
 * (rules only change bounds). A model that offers none leaves the length to the upstream, so its requests carry no
 * duration. Request checks, the canvas controls, request assembly and per-second pricing all read this.
 */
export function declaresDuration(paramSchema) {
  if (declaredDurations(paramSchema).length) return true;
  const range = object(object(paramSchema).durationRange);
  return positiveInteger(range.min) || positiveInteger(range.max);
}

function checkParameters(interaction, request, issues) {
  const schema = effectiveParamSchema(interaction.paramSchema, { mode: request.mode, quality: request.quality });
  for (const [field, allowedField] of [["aspectRatio", "aspectRatios"], ["quality", "qualities"], ["apiQuality", "apiQualities"], ["background", "backgroundModes"]]) {
    if (has(request, field) && Array.isArray(schema[allowedField]) && !schema[allowedField].includes(request[field])) add(issues, CatalogRequestIssueCode.PARAMETER_VALUE_UNSUPPORTED, field, { actual: request[field], allowed: schema[allowedField] });
  }
  // A model that offers no quality is priced and sent as one fixed quality, so a request naming one is refused: it would
  // be quoted at the default price and still reach the upstream.
  if (request.quality !== undefined && !Array.isArray(schema.qualities)) add(issues, CatalogRequestIssueCode.PARAMETER_VALUE_UNSUPPORTED, "quality", { actual: issueValue(request.quality) });
  // minBatchSize equal to maxBatchSize fixes the result count (e.g. one upstream call always returns four images).
  const hasMaxBatch = nonNegativeInteger(schema.maxBatchSize);
  const hasMinBatch = positiveInteger(schema.minBatchSize);
  if (has(request, "batchSize") && (hasMaxBatch || hasMinBatch)) {
    const tooLarge = hasMaxBatch && (!positiveInteger(request.batchSize) || request.batchSize > schema.maxBatchSize);
    const tooSmall = hasMinBatch && (!positiveInteger(request.batchSize) || request.batchSize < schema.minBatchSize);
    if (tooLarge || tooSmall) add(issues, CatalogRequestIssueCode.PARAMETER_VALUE_UNSUPPORTED, "batchSize", { actual: request.batchSize, ...(hasMinBatch ? { minimum: schema.minBatchSize } : {}), ...(hasMaxBatch ? { maximum: schema.maxBatchSize } : {}) });
  }
  // A toolbar operation's seconds are its source's billed ones: checkToolSource holds them to the source and the length the
  // source plays to the duration range, so a long source reads as a media problem, not a parameter.
  const chosenSeconds = has(request, "durationSeconds") && !toolOperation(interaction.referenceLimits);
  const durations = declaredDurations(schema);
  if (chosenSeconds && !declaresDuration(schema)) add(issues, CatalogRequestIssueCode.PARAMETER_VALUE_UNSUPPORTED, "durationSeconds", { actual: request.durationSeconds });
  else if (chosenSeconds && durations.length) {
    if (!durations.includes(request.durationSeconds)) add(issues, CatalogRequestIssueCode.PARAMETER_VALUE_UNSUPPORTED, "durationSeconds", { actual: request.durationSeconds, allowed: durations });
  } else if (chosenSeconds) {
    const range = object(schema.durationRange);
    const min = positiveInteger(range.min) ? range.min : undefined;
    const max = positiveInteger(range.max) ? range.max : undefined;
    const step = positiveInteger(range.step) ? range.step : 1;
    if (!positiveInteger(request.durationSeconds) || (min !== undefined && request.durationSeconds < min) || (max !== undefined && request.durationSeconds > max) || (min !== undefined && (request.durationSeconds - min) % step !== 0)) add(issues, CatalogRequestIssueCode.PARAMETER_VALUE_UNSUPPORTED, "durationSeconds", { actual: request.durationSeconds, ...(min === undefined ? {} : { minimum: min }), ...(max === undefined ? {} : { maximum: max }) });
  }
  // A text request's own output limit must leave a reasoning model room to answer (minOutputTokens). A limit above the
  // model maximum is left to the Provider, which refuses it.
  if (positiveInteger(schema.minOutputTokens)) {
    const raw = rawParamsObject(request.rawParams);
    for (const [field, value] of [["maxTokens", request.maxTokens], ["rawParams.maxTokens", raw.maxTokens], ["rawParams.max_tokens", raw.max_tokens], ["rawParams.max_output_tokens", raw.max_output_tokens]]) {
      if (typeof value === "number" && value < schema.minOutputTokens) add(issues, CatalogRequestIssueCode.PARAMETER_VALUE_UNSUPPORTED, field, { actual: value, minimum: schema.minOutputTokens });
    }
  }
}

// Model-specific options travel in rawParams (a JSON object or its string form); their defaults live in defaultParams.
function checkOptions(schema, request, issues) {
  if (!Array.isArray(schema.options) || schema.options.length === 0) return;
  const raw = rawParamsObject(request.rawParams);
  for (const option of schema.options) {
    const key = typeof option?.key === "string" ? option.key : undefined;
    if (!key || !has(raw, key)) continue;
    const actual = raw[key];
    if (option.type === "boolean") {
      if (typeof actual !== "boolean") add(issues, CatalogRequestIssueCode.PARAMETER_VALUE_UNSUPPORTED, `rawParams.${key}`, { actual: issueValue(actual), allowed: ["true", "false"] });
    } else if (option.type === "enum") {
      const allowed = Array.isArray(option.values) ? option.values.map((entry) => entry?.value) : [];
      if (!allowed.includes(actual)) add(issues, CatalogRequestIssueCode.PARAMETER_VALUE_UNSUPPORTED, `rawParams.${key}`, { actual: issueValue(actual), allowed });
    } else if (option.type === "number") {
      // The step only spaces the canvas slider; any number within the range is a valid request.
      if (!numberOptionAccepts(actual, option.min, option.max)) add(issues, CatalogRequestIssueCode.PARAMETER_VALUE_UNSUPPORTED, `rawParams.${key}`, { actual: issueValue(actual), minimum: option.min, maximum: option.max });
    } else if (option.type === "text" && !textOptionAccepts(actual, option.maxLength)) {
      const written = typeof actual === "string" && actual.trim() !== "";
      add(issues, CatalogRequestIssueCode.PARAMETER_VALUE_UNSUPPORTED, `rawParams.${key}`, written ? { actual: Array.from(actual).length, maximum: option.maxLength } : { actual: issueValue(actual), minimum: 1 });
    }
  }
}

/**
 * Whether a text option takes this text (its default, a suggestion or a request's value): written, not only blanks, and
 * at most maxLength characters counted as the user sees them (code points). The Provider receives the text as written,
 * so an empty one would send nothing to act on.
 */
export function textOptionAccepts(value, maxLength) {
  return typeof value === "string" && value.trim() !== "" && Array.from(value).length <= maxLength;
}

/** Whether a number option takes this value: a finite number from min to max. */
export function numberOptionAccepts(value, min, max) {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

/**
 * Why a number option's range cannot be offered, or undefined: min below max, and a positive step no wider than the
 * range, which is how far the canvas slider moves at a time. The Catalog check and the admin form read it.
 */
export function numberOptionRangeIssue(min, max, step) {
  if (![min, max, step].every((value) => typeof value === "number" && Number.isFinite(value))) return "min, max and step must be numbers";
  if (min >= max) return "min must be below max";
  if (step <= 0 || step > max - min) return "step must be positive and no wider than max - min";
  return undefined;
}

/** Whether a text option may declare this maxLength: a whole number from 1 to TEXT_OPTION_MAX_LENGTH. */
export function textOptionMaxLengthAccepts(maxLength) {
  return Number.isSafeInteger(maxLength) && maxLength >= 1 && maxLength <= TEXT_OPTION_MAX_LENGTH;
}

// The name of an option, or of one of its values, on a canvas button.
export const OPTION_LABEL_MAX_LENGTH = 40;
/** At most this many characters in the line shown under an option or beside an audio slot. */
export const HINT_MAX_LENGTH = 100;
/** Whether this is a hint an option or an audio slot may have: written, and at most HINT_MAX_LENGTH characters. */
export function hintAccepts(hint) {
  return typeof hint === "string" && hint.trim() !== "" && Array.from(hint).length <= HINT_MAX_LENGTH;
}
/** Whether this is a name an option or one of its values may have: written, and at most OPTION_LABEL_MAX_LENGTH characters. */
export function optionLabelAccepts(label) {
  return typeof label === "string" && label.trim() !== "" && label.length <= OPTION_LABEL_MAX_LENGTH;
}

function rawParamsObject(value) {
  if (typeof value !== "string") return object(value);
  try { return object(JSON.parse(value)); } catch { return {}; }
}

function rangeIssue(issues, code, field, value, rules, details) {
  const suffix = field[0].toUpperCase() + field.slice(1);
  const minimum = rules[`min${suffix}`];
  const maximum = rules[`max${suffix}`];
  if ((minimum !== undefined || maximum !== undefined) && typeof value !== "number") return;
  else if ((minimum !== undefined && value < minimum) || (maximum !== undefined && value > maximum)) add(issues, code, field, { ...details, actual: value, ...(minimum === undefined ? {} : { minimum }), ...(maximum === undefined ? {} : { maximum }) });
}

function derivedRangeIssue(issues, code, field, value, rules, details, entry) {
  const suffix = field[0].toUpperCase() + field.slice(1);
  if (rules[`min${suffix}`] === undefined && rules[`max${suffix}`] === undefined) return;
  if (typeof entry.widthPx !== "number" || typeof entry.heightPx !== "number") return;
  rangeIssue(issues, code, field, value, rules, details);
}

function checkMedia(interaction, metadata, issues, mode, outputSeconds) {
  const limits = object(interaction.referenceLimits);
  const groups = { image: [], video: [], audio: [] };
  for (const entry of metadata) groups[entry.mediaType === "IMAGE" ? "image" : entry.mediaType === "VIDEO" ? "video" : "audio"].push(entry);
  // A text model takes images only as it declares, and never video or audio (PROD 2026-12-07: eleven connected images
  // reached a text model whose Profile sends none, and the task failed after its Quote).
  if (interaction.capability === "chat.generate") {
    if (groups.image.length > 0 && textModelImageLimit(limits) === 0) add(issues, CatalogRequestIssueCode.REFERENCE_COMBINATION_UNSUPPORTED, "inputAssetIds", { mediaKind: "image" });
    for (const kind of ["video", "audio"]) if (groups[kind].length > 0) add(issues, CatalogRequestIssueCode.REFERENCE_COMBINATION_UNSUPPORTED, "inputAssetIds", { mediaKind: kind });
  }
  const imageCount = groups.image.length;
  if (mode === "text-to-video" && metadata.length > 0) add(issues, CatalogRequestIssueCode.REFERENCE_COMBINATION_UNSUPPORTED, "mode", { actual: mode });
  if (mode === "image-to-video") {
    if (limits.supportsImageToVideo !== true) add(issues, CatalogRequestIssueCode.REFERENCE_COMBINATION_UNSUPPORTED, "mode", { actual: mode });
    else if (imageCount !== 1 || groups.video.length > 0 || groups.audio.length > 0) add(issues, CatalogRequestIssueCode.REFERENCE_COMBINATION_UNSUPPORTED, "mode", { actual: mode });
  }
  if (mode === "first-last-frame") {
    if (limits.supportsStartEndFrames !== true) add(issues, CatalogRequestIssueCode.REFERENCE_COMBINATION_UNSUPPORTED, "mode", { actual: mode });
    else if (imageCount !== 2 || groups.video.length > 0 || groups.audio.length > 0) add(issues, CatalogRequestIssueCode.REFERENCE_COMBINATION_UNSUPPORTED, "mode", { actual: mode });
  }
  const referenceFlags = [["image", "supportsImageReference"], ["video", "supportsVideoReference"], ["audio", "supportsAudioReference"]];
  if (mode === "image-reference" && !referenceFlags.some(([, flag]) => limits[flag] === true)) add(issues, CatalogRequestIssueCode.REFERENCE_COMBINATION_UNSUPPORTED, "mode", { actual: mode });
  for (const [kind, flag] of referenceFlags) {
    // A text model's materials were judged above, so its flags do not report them again. Any other model takes images only
    // when it says so (supportsImageReference: true), whatever it generates (design 9.33); video and audio keep their own rule.
    const unsupported = interaction.capability !== "chat.generate" && (mode === "image-reference" ? limits[flag] !== true : mode === undefined && (kind === "image" ? limits[flag] !== true : limits[flag] === false));
    if (unsupported && groups[kind].length > 0) add(issues, CatalogRequestIssueCode.REFERENCE_COMBINATION_UNSUPPORTED, "inputAssetIds", { mediaKind: kind });
  }
  if (mode === "text-to-video" && limits.supportsTextToVideo === false) add(issues, CatalogRequestIssueCode.REFERENCE_COMBINATION_UNSUPPORTED, "mode", { actual: mode });
  // A model with audio slots reads each audio by its slot's role: every audio fills a declared slot once, and once any audio
  // is there the required slots are filled, so the Profile never lacks the audio it must send (too few is counted above).
  const slots = audioSlotsOf(limits);
  if (slots.length && groups.audio.length) {
    const roles = groups.audio.map((entry) => entry.inputRole);
    const declared = new Set(slots.map((slot) => slot.role));
    const missing = slots.some((slot) => slot.required === true && !roles.includes(slot.role));
    if (missing || new Set(roles).size !== roles.length || roles.some((role) => !declared.has(role))) add(issues, CatalogRequestIssueCode.REFERENCE_COMBINATION_UNSUPPORTED, "inputRole", { mediaKind: "audio" });
  }
  if (mode === "first-last-frame" && limits.supportsStartEndFrames === true) {
    const roles = metadata.map((entry) => entry.inputRole).filter((value) => value !== undefined);
    if (roles.length !== 2 || !roles.includes("first-frame") || !roles.includes("last-frame")) add(issues, CatalogRequestIssueCode.REFERENCE_COMBINATION_UNSUPPORTED, "inputRole", { mediaKind: "image" });
  }
  // A text model's images also fit its context, each at what one counts (textContextImageLimit, design 9.33).
  const contextImages = textContextImageLimit(object(interaction.paramSchema));
  const maximumOf = { image: contextImages === null ? limits.maxImageReferences : Math.min(contextImages, nonNegativeInteger(limits.maxImageReferences) ? limits.maxImageReferences : contextImages), video: limits.maxVideoReferences, audio: limits.maxAudioReferences };
  for (const kind of ["image", "video", "audio"]) if (nonNegativeInteger(maximumOf[kind]) && groups[kind].length > maximumOf[kind]) add(issues, CatalogRequestIssueCode.REFERENCE_COUNT_EXCEEDS_MAXIMUM, "inputAssetIds", { mediaKind: kind, actual: groups[kind].length, maximum: maximumOf[kind] });
  for (const [kind, limit] of [["image", "minImageReferences"], ["audio", "minAudioReferences"]]) if (nonNegativeInteger(limits[limit]) && groups[kind].length < limits[limit]) add(issues, CatalogRequestIssueCode.REFERENCE_COUNT_BELOW_MINIMUM, "inputAssetIds", { mediaKind: kind, actual: groups[kind].length, minimum: limits[limit] });
  if (nonNegativeInteger(limits.maxTotalReferences) && metadata.length > limits.maxTotalReferences) add(issues, CatalogRequestIssueCode.TOTAL_REFERENCE_COUNT_EXCEEDS_MAXIMUM, "inputAssetIds", { actual: metadata.length, maximum: limits.maxTotalReferences });
  if (limits.requiresImageInputWithVideo === true && groups.video.length > 0 && groups.image.length === 0) add(issues, CatalogRequestIssueCode.REFERENCE_COMBINATION_UNSUPPORTED, "inputAssetIds", { mediaKind: "video" });
  if (limits.requiresVisualInputWithAudio === true && groups.audio.length > 0 && groups.image.length + groups.video.length === 0) add(issues, CatalogRequestIssueCode.REFERENCE_COMBINATION_UNSUPPORTED, "inputAssetIds", { mediaKind: "audio" });
  // SEED-AUDIO-001: MiaowuAI's Seed Audio fails a task (after submission, refunded) that sends images with a video or audio.
  if (limits.rejectsImageWithVideoOrAudio === true && groups.image.length > 0 && groups.video.length + groups.audio.length > 0) add(issues, CatalogRequestIssueCode.REFERENCE_COMBINATION_UNSUPPORTED, "inputAssetIds", { mediaKind: "image" });
  const constraints = mediaRules(interaction);
  for (const kind of ["image", "video", "audio"]) {
    const rules = object(constraints[kind]);
    for (const entry of groups[kind]) {
      const details = { mediaKind: kind, ...(entry.assetId ? { assetId: entry.assetId } : { assetIndex: entry.assetIndex }) };
      if (Array.isArray(rules.formats) && typeof entry.mimeType === "string" && !rules.formats.some((format) => canonicalMediaFormat(format) === canonicalMediaFormat(entry.mimeType))) add(issues, CatalogRequestIssueCode.MEDIA_FORMAT_UNSUPPORTED, "mimeType", { ...details, actual: entry.mimeType, allowed: rules.formats });
      if (positiveInteger(rules.maxFileSizeBytes) && entry.fileSizeBytes > rules.maxFileSizeBytes) add(issues, CatalogRequestIssueCode.MEDIA_FILE_TOO_LARGE, "fileSizeBytes", { ...details, actual: entry.fileSizeBytes, maximum: rules.maxFileSizeBytes });
      rangeIssue(issues, CatalogRequestIssueCode.MEDIA_DURATION_OUT_OF_RANGE, "durationMs", entry.durationMs, rules, details);
      rangeIssue(issues, CatalogRequestIssueCode.MEDIA_WIDTH_OUT_OF_RANGE, "widthPx", entry.widthPx, rules, details);
      rangeIssue(issues, CatalogRequestIssueCode.MEDIA_HEIGHT_OUT_OF_RANGE, "heightPx", entry.heightPx, rules, details);
      const shortEdge = typeof entry.widthPx === "number" && typeof entry.heightPx === "number" ? Math.min(entry.widthPx, entry.heightPx) : undefined;
      derivedRangeIssue(issues, CatalogRequestIssueCode.MEDIA_SHORT_EDGE_OUT_OF_RANGE, "shortEdgePx", shortEdge, rules, details, entry);
      // The pixel count of one image or one video frame (width x height), not of all the assets together.
      const pixels = typeof entry.widthPx === "number" && typeof entry.heightPx === "number" ? entry.widthPx * entry.heightPx : undefined;
      derivedRangeIssue(issues, CatalogRequestIssueCode.MEDIA_PIXELS_OUT_OF_RANGE, "pixels", pixels, rules, details, entry);
      const aspectRatio = typeof entry.widthPx === "number" && typeof entry.heightPx === "number" ? entry.widthPx / entry.heightPx : undefined;
      derivedRangeIssue(issues, CatalogRequestIssueCode.MEDIA_ASPECT_RATIO_OUT_OF_RANGE, "aspectRatio", aspectRatio, rules, details, entry);
      rangeIssue(issues, CatalogRequestIssueCode.MEDIA_FRAME_RATE_OUT_OF_RANGE, "frameRate", entry.frameRate, rules, details);
    }
    const totalSize = groups[kind].reduce((sum, entry) => sum + entry.fileSizeBytes, 0);
    if (positiveInteger(rules.maxTotalFileSizeBytes) && totalSize > rules.maxTotalFileSizeBytes) add(issues, CatalogRequestIssueCode.MEDIA_TOTAL_SIZE_EXCEEDED, "fileSizeBytes", { mediaKind: kind, actual: totalSize, maximum: rules.maxTotalFileSizeBytes });
    const totalDuration = groups[kind].reduce((sum, entry) => sum + (entry.durationMs ?? 0), 0);
    const cap = mediaTotalDurationCap(rules, outputSeconds);
    if (cap !== undefined && totalDuration > cap.maximum) add(issues, CatalogRequestIssueCode.MEDIA_TOTAL_DURATION_EXCEEDED, "durationMs", { mediaKind: kind, actual: totalDuration, ...cap });
  }
  // Some models cap the reference videos and audio together, on top of any cap per kind.
  if (positiveInteger(limits.maxTotalAudioVideoDurationMs)) {
    const total = [...groups.video, ...groups.audio].reduce((sum, entry) => sum + (entry.durationMs ?? 0), 0);
    if (total > limits.maxTotalAudioVideoDurationMs) add(issues, CatalogRequestIssueCode.AUDIO_VIDEO_TOTAL_DURATION_EXCEEDED, "durationMs", { actual: total, maximum: limits.maxTotalAudioVideoDurationMs });
  }
}

function checkImageCombinations(interaction, value, metadata, issues) {
  const schema = object(interaction.paramSchema);
  const images = metadata.filter((entry) => entry.mediaType === "IMAGE");
  // Only one input image with an alpha channel can produce a transparent result. A browser may not know the channel, so
  // an unknown value passes here; Cloud passes only what its probe verified.
  if (value.background === "transparent" && schema.backgroundInput === "singleAlphaImage" && (images.length !== 1 || images[0].hasAlpha === false)) {
    add(issues, CatalogRequestIssueCode.PARAMETER_VALUE_UNSUPPORTED, "background", { actual: "transparent" });
  }
  // An upstream limit a model declares, per call: reference images plus the results of that call. Split calls make one each.
  const limit = object(interaction.referenceLimits).maxImagesWithResults;
  if (!positiveInteger(limit)) return;
  const resultsPerCall = object(interaction.defaultParams).multiResultMode === "fanout" || !positiveInteger(value.batchSize) ? 1 : value.batchSize;
  const total = images.length + resultsPerCall;
  if (total > limit) add(issues, CatalogRequestIssueCode.TOTAL_REFERENCE_COUNT_EXCEEDS_MAXIMUM, "maxImagesWithResults", { actual: total, maximum: limit });
}

/**
 * The node toolbar operations a model may be for, by the kind of its one source; each sits in the referenceLimits field
 * `<kind>Operations` (VIDEO-UPSCALE-001, DEPTH-VIDEO-001, SEED-AUDIO-002).
 */
export const TOOL_OPERATIONS = Object.freeze({ video: Object.freeze(["upscale", "depth", "dub"]), audio: Object.freeze(["separate"]) });

/**
 * The node toolbar operation a model is for, or undefined for a generation model: the kind of its source, the operation and
 * its declaration (an upscale's { sameResolution }, a separation's { estimatedTracks, maxTracks }, else {}). Such a model
 * takes one source and is billed for that source's billed seconds; the toolbar offers it, not the generation panel.
 */
export function toolOperation(referenceLimits) {
  const limits = object(referenceLimits);
  for (const [sourceKind, names] of Object.entries(TOOL_OPERATIONS)) {
    const operations = object(limits[`${sourceKind}Operations`]);
    const name = names.find((entry) => has(operations, entry));
    if (name) return { sourceKind, name, settings: object(operations[name]) };
  }
  return undefined;
}

/**
 * The tracks a separation's hold assumes (SEED-AUDIO-002): its declared estimatedTracks; undefined for any other model.
 * The Quote holds the source's seconds times them, and the canvases estimate the same.
 */
export function heldTracks(referenceLimits) {
  const tool = toolOperation(referenceLimits);
  return tool?.name === "separate" ? tool.settings.estimatedTracks : undefined;
}

/**
 * The seconds a generation model that settles by the seconds the upstream bills holds at the Quote (SEED-AUDIO-003): its
 * declared paramSchema.heldSeconds; undefined for any other model. The upstream decides the length, so the request names
 * none; the Quote holds these seconds and the settlement charges the billed ones.
 */
export function heldSeconds(paramSchema) {
  const seconds = object(paramSchema).heldSeconds;
  return positiveInteger(seconds) ? seconds : undefined;
}

/** The billing parameter that names whether a request carries a reference video (SEED-AUDIO-003). */
export const REFERENCE_VIDEO_BILLING_PARAMETER = "referenceVideo";

/**
 * Whether a model is priced apart with and without a reference video: one that holds seconds (heldSeconds) and takes a
 * video. Its whole request is then billed at the price with a reference video once it carries one.
 */
export function pricedByReferenceVideo(interaction) {
  const value = object(interaction);
  return heldSeconds(value.paramSchema) !== undefined && positiveInteger(object(value.referenceLimits).maxVideoReferences);
}

/**
 * The billing parameters a request adds from its references, to choose its priced specification: for a model priced by
 * reference video (pricedByReferenceVideo) { referenceVideo } (whether it carries at least one), else none. Cloud and the
 * canvases read this one rule.
 */
export function referenceBillingParameters(interaction, videoReferences) {
  if (!pricedByReferenceVideo(interaction)) return {};
  return { [REFERENCE_VIDEO_BILLING_PARAMETER]: Number(videoReferences) > 0 };
}

/** What a hold is computed from (SEED-AUDIO-005): fixed seconds, the reference videos' length, or the prompt's characters. */
export const HOLD_BASES = Object.freeze(["FIXED", "REFERENCE_VIDEO", "PROMPT_CHARACTERS"]);
/** The longest hold a rule may fix, in seconds: one hour. */
export const HOLD_RULE_MAX_SECONDS = 3600;
/** The fastest speech a characters rule may assume, in characters per second. */
export const HOLD_RULE_MAX_CHARACTERS_PER_SECOND = 50;

/**
 * The hold rule the Catalog gives a priced specification of a model that holds seconds (heldSeconds), or undefined for
 * any other model (SEED-AUDIO-005). `referenceVideo` names the specification with a reference video of a model priced by
 * it (pricedByReferenceVideo). paramSchema.holdBasis chooses: `referenceVideo` holds the video's length on that
 * specification, `charactersPerSecond` the prompt's characters over it on the others; else the declared seconds. The
 * seconds are always heldSeconds, also what a rule holds when its basis cannot be read. Administrators may replace the
 * rule of a specification in its price (holdRuleIssue).
 */
export function catalogHoldRule(interaction, referenceVideo) {
  const value = object(interaction);
  const seconds = heldSeconds(value.paramSchema);
  if (seconds === undefined) return undefined;
  const basis = object(object(value.paramSchema).holdBasis);
  if (referenceVideo && basis.referenceVideo === true && pricedByReferenceVideo(value)) return { basis: "REFERENCE_VIDEO", seconds };
  if (!referenceVideo && charactersPerSecondAccepts(basis.charactersPerSecond)) return { basis: "PROMPT_CHARACTERS", seconds, charactersPerSecond: basis.charactersPerSecond };
  return { basis: "FIXED", seconds };
}

/**
 * The hold rule a request's priced specification holds by (SEED-AUDIO-005): the rule published on its price, else the
 * Catalog's (catalogHoldRule) for the specification its billing parameters name; undefined for a model that holds no
 * seconds. Cloud's Quote and the canvases' estimates choose the rule here.
 */
export function specificationHoldRule(interaction, parameters, publishedRule) {
  const value = object(interaction);
  if (heldSeconds(value.paramSchema) === undefined) return undefined;
  return publishedRule ?? catalogHoldRule(value, object(parameters)[REFERENCE_VIDEO_BILLING_PARAMETER] === true);
}

/**
 * The problem of a hold rule an administrator sets on a priced specification (`referenceVideo`: the one with a reference
 * video), or undefined: a known basis, whole seconds from 1 to HOLD_RULE_MAX_SECONDS, `charactersPerSecond` (a number
 * above 0 up to HOLD_RULE_MAX_CHARACTERS_PER_SECOND, one decimal at most) exactly with PROMPT_CHARACTERS, and
 * REFERENCE_VIDEO only on the specification with a reference video. A specification without one has no video to read,
 * and one with a video bills its seconds, so it never holds by the prompt.
 */
export function holdRuleIssue(rule, referenceVideo) {
  const value = rule && typeof rule === "object" && !Array.isArray(rule) ? rule : undefined;
  if (!value) return "The hold rule must be an object";
  const extra = Object.keys(value).filter((key) => !["basis", "seconds", "charactersPerSecond"].includes(key));
  if (extra.length) return `The hold rule has unsupported fields: ${extra.join(", ")}`;
  if (!HOLD_BASES.includes(value.basis)) return `The hold rule basis must be one of ${HOLD_BASES.join(", ")}`;
  if (!Number.isSafeInteger(value.seconds) || value.seconds < 1 || value.seconds > HOLD_RULE_MAX_SECONDS) return `The hold rule seconds must be a whole number from 1 to ${HOLD_RULE_MAX_SECONDS}`;
  if (value.basis === "PROMPT_CHARACTERS" && !charactersPerSecondAccepts(value.charactersPerSecond)) return `The hold rule charactersPerSecond must be above 0 and at most ${HOLD_RULE_MAX_CHARACTERS_PER_SECOND}, with one decimal at most`;
  if (value.basis !== "PROMPT_CHARACTERS" && value.charactersPerSecond !== undefined) return "Only a PROMPT_CHARACTERS hold rule sets charactersPerSecond";
  if (value.basis === "REFERENCE_VIDEO" && !referenceVideo) return "Only the specification with a reference video holds by its length";
  if (value.basis === "PROMPT_CHARACTERS" && referenceVideo) return "The specification with a reference video holds by the video or fixed seconds";
  return undefined;
}

/** Whether a hold rule's characters per second are above 0, at most HOLD_RULE_MAX_CHARACTERS_PER_SECOND, one decimal at most. */
export function charactersPerSecondAccepts(value) {
  return typeof value === "number" && Number.isFinite(value) && value > 0 && value <= HOLD_RULE_MAX_CHARACTERS_PER_SECOND && Math.round(value * 10) === value * 10;
}

/**
 * What a request holds under a hold rule (SEED-AUDIO-005): the seconds and the basis they were read by. REFERENCE_VIDEO:
 * the reference videos' billed lengths (billedMediaDurationMs, in 0.1 s steps as a toolbar source's) added up and rounded up to whole seconds, at
 * least 1; PROMPT_CHARACTERS: the prompt's characters (billedCharacters) over the rule's characters per second, rounded
 * up, at least 1, with the characters counted; FIXED, and a basis that cannot be read (no video, a video of unknown
 * length, no prompt): the rule's seconds, basis FIXED. Cloud's Quote holds the seconds and the canvases estimate and
 * explain them from this one rule.
 */
export function requestHold(rule, input = {}) {
  const value = object(rule);
  const fixed = { seconds: value.seconds, basis: "FIXED" };
  if (value.basis === "REFERENCE_VIDEO") {
    const durations = Array.isArray(input.videoDurationsMs) ? input.videoDurationsMs : [];
    const measured = durations.map(toolSourceMeasuredSeconds);
    if (measured.length === 0 || measured.some((entry) => entry === undefined)) return fixed;
    return { seconds: Math.max(1, Math.ceil(Math.round(measured.reduce((sum, entry) => sum + entry, 0) * 10) / 10)), basis: "REFERENCE_VIDEO" };
  }
  if (value.basis === "PROMPT_CHARACTERS") {
    const characters = billedCharacters(input.prompt);
    if (characters === 0) return fixed;
    return { seconds: Math.max(1, Math.ceil((characters * 10) / Math.round(value.charactersPerSecond * 10))), basis: "PROMPT_CHARACTERS", characters };
  }
  return fixed;
}

/** The most paths one response path list of a Profile holds (`outputPaths`, `errorPaths`, `billedSecondsPaths`). */
export const RESPONSE_PATHS_MAX = 20;

/**
 * The steps of a restricted JSON path, as the Cloud Executor reads a Profile's response paths: `a.b`, `a[0]`, `a[]` for
 * every item of a list, and `a[type=audio]` for every item of a list whose `type` is the text `audio`. Null for a path
 * the Executor refuses: JSONPath syntax such as `$`, `..` or a filter expression, or over 2,000 characters or 64 steps.
 */
export function responsePathSegments(path) {
  if (typeof path !== "string" || !path || path.length > 2_000 || path.includes("..") || /[?()*@:]/.test(path)) return null;
  const segments = [];
  let offset = 0;
  while (offset < path.length) {
    if (path[offset] === ".") { offset += 1; continue; }
    if (path[offset] === "[") {
      const end = path.indexOf("]", offset + 1);
      if (end < 0) return null;
      const value = path.slice(offset + 1, end);
      if (value === "") segments.push({ type: "expand" });
      else if (/^(?:0|[1-9]\d*)$/.test(value)) segments.push({ type: "index", index: Number(value) });
      else {
        const filter = /^([A-Za-z_][A-Za-z0-9_-]*)=([A-Za-z0-9_.-]+)$/.exec(value);
        if (!filter) return null;
        segments.push({ type: "filter", key: filter[1], value: filter[2] });
      }
      offset = end + 1;
      continue;
    }
    const match = /^[A-Za-z_][A-Za-z0-9_-]*/.exec(path.slice(offset));
    if (!match) return null;
    segments.push({ type: "property", key: match[0] });
    offset += match[0].length;
  }
  return segments.length && segments.length <= 64 ? segments : null;
}

/** The short edge in pixels of a video resolution tier: "720P" is 720, "2K" 1440 and "4K" 2160; unknown text has none. */
export function videoQualityShortEdge(quality) {
  if (typeof quality !== "string") return undefined;
  const progressive = /^(\d+)P$/.exec(quality);
  if (progressive) return Number(progressive[1]);
  return { "2K": 1440, "4K": 2160 }[quality];
}

/**
 * The length a file is billed by (MEDIA-EDITOR-CAPTURE-FIX-004): the length its main picture or sound track states
 * (the default one, else the first), which upstreams charge by. The probe records it as billedDurationMs only when the file plays another length; durationMs, the
 * length it plays, is what the limits check. A source or reference video is billed by this one.
 */
export function billedMediaDurationMs(entry) {
  return entry?.billedDurationMs ?? entry?.durationMs;
}

/**
 * A toolbar operation's source length as the platform measures it: its duration to a tenth of a second, so a 10.01-second
 * probe of a 10-second clip reads 10.0. The model's duration range limits this length.
 */
export function toolSourceMeasuredSeconds(durationMs) {
  if (typeof durationMs !== "number" || !Number.isFinite(durationMs) || durationMs <= 0) return undefined;
  return Math.round(durationMs / 100) / 10;
}

/**
 * The seconds a toolbar operation is billed and sent upstream for its source, from its billed length
 * (billedMediaDurationMs): measured to a tenth and rounded up to whole seconds, at least 1, so 10.0 stays 10 while 10.2 becomes 11. A separation holds against them (SEED-AUDIO-002).
 */
export function toolSourceBilledSeconds(durationMs) {
  const measured = toolSourceMeasuredSeconds(durationMs);
  return measured === undefined ? undefined : Math.max(1, Math.ceil(measured));
}

/**
 * Why a toolbar source cannot be used for its length, or undefined: unknown, or its measured length (not the billed,
 * rounded-up seconds) outside the model's duration range, so a 0.3-second clip is too short for a 1-second minimum while
 * a 30.04-second one (30.0) fits a 30-second maximum. The panel and the Quote read this one rule.
 */
export function toolSourceLengthProblem(paramSchema, durationMs) {
  const measured = toolSourceMeasuredSeconds(durationMs);
  if (measured === undefined) return { problem: "unknown" };
  const range = object(object(paramSchema).durationRange);
  if (typeof range.min === "number" && measured < range.min) return { problem: "too-short", limitSeconds: range.min };
  if (typeof range.max === "number" && measured > range.max) return { problem: "too-long", limitSeconds: range.max };
  return undefined;
}

/**
 * Why an upscale model does not offer a target tier for a source of this size: below the source never, the source's own
 * tier only for a model that rebuilds at the same resolution. Undefined when the tier is offered or the size is unknown.
 */
export function videoUpscaleTierBlock(upscale, quality, widthPx, heightPx) {
  const target = videoQualityShortEdge(quality);
  if (target === undefined || !positiveInteger(widthPx) || !positiveInteger(heightPx)) return undefined;
  const source = Math.min(widthPx, heightPx);
  if (target < source) return "BELOW_SOURCE";
  if (target === source && object(upscale).sameResolution !== true) return "SAME_AS_SOURCE";
  return undefined;
}

// A toolbar operation takes one source of its kind and is billed for that source's billed length; an upscale also offers only
// the tiers the source's size allows.
function checkToolSource(interaction, value, metadata, issues) {
  const tool = toolOperation(interaction.referenceLimits);
  if (!tool) return;
  const sources = metadata.filter((entry) => entry.mediaType === tool.sourceKind.toUpperCase());
  if (sources.length === 0) {
    add(issues, CatalogRequestIssueCode.REFERENCE_COUNT_BELOW_MINIMUM, "inputAssetIds", { mediaKind: tool.sourceKind, actual: 0, minimum: 1 });
    return;
  }
  const source = sources[0];
  const details = { mediaKind: tool.sourceKind, ...(source.assetId ? { assetId: source.assetId } : { assetIndex: source.assetIndex }) };
  const length = toolSourceLengthProblem(interaction.paramSchema, source.durationMs);
  const seconds = toolSourceBilledSeconds(billedMediaDurationMs(source));
  if (length?.problem === "unknown") addMissingMetadata(issues, "durationMs", details);
  else if (value.durationSeconds !== seconds) add(issues, CatalogRequestIssueCode.PARAMETER_VALUE_UNSUPPORTED, "durationSeconds", { actual: issueValue(value.durationSeconds), allowed: [seconds] });
  if (length && length.problem !== "unknown") add(issues, CatalogRequestIssueCode.MEDIA_DURATION_OUT_OF_RANGE, "durationMs", { ...details, actual: source.durationMs, [length.problem === "too-short" ? "minimum" : "maximum"]: length.limitSeconds * 1000 });
  if (tool.name !== "upscale") return;
  const block = videoUpscaleTierBlock(tool.settings, value.quality, source.widthPx, source.heightPx);
  if (block) add(issues, CatalogRequestIssueCode.PARAMETER_VALUE_UNSUPPORTED, "quality", { ...details, actual: value.quality, reason: block, sourceShortEdgePx: Math.min(source.widthPx, source.heightPx) });
}

function checkRequestParameters(capability, value, issues) {
  checkParameters(capability, value, issues);
  checkOptions(object(capability.paramSchema), value, issues);
  if (value.generateAudio === true && object(capability.paramSchema).supportsAudioGeneration === false) add(issues, CatalogRequestIssueCode.PARAMETER_VALUE_UNSUPPORTED, "generateAudio", { actual: "true", allowed: ["false"] });
}

/**
 * A provided prompt's problems against the model's prompt limits: too long, or too little non-whitespace text. An omitted
 * prompt has none; it is left to the caller that composes it. A model's default prompt meets the same limits.
 */
export function promptIssues(referenceLimits, prompt) {
  const limits = object(referenceLimits);
  const issues = [];
  if (typeof prompt !== "string") return issues;
  if (nonNegativeInteger(limits.maxPromptCharacters) && Array.from(prompt).length > limits.maxPromptCharacters) add(issues, CatalogRequestIssueCode.PROMPT_TOO_LONG, "prompt", { actual: Array.from(prompt).length, maximum: limits.maxPromptCharacters });
  if (nonNegativeInteger(limits.minPromptCharacters) && limits.minPromptCharacters > 0 && Array.from(prompt.trim()).length < limits.minPromptCharacters) add(issues, CatalogRequestIssueCode.PROMPT_TOO_SHORT, "prompt", { actual: Array.from(prompt.trim()).length, minimum: limits.minPromptCharacters });
  return issues;
}

/** A customer request that takes the defaults meets the same rules, so a default outside them could never be used. */
export function defaultParamsIssues(interaction) {
  const issues = [];
  checkRequestParameters(object(interaction), object(object(interaction).defaultParams), issues);
  return issues;
}

export function validateCatalogRequest({ model, interaction, request = {} } = {}) {
  const capability = interaction ?? object(object(model).release).publicInteraction;
  const value = object(request);
  const issues = [];
  if (!capability || typeof capability !== "object") return { ok: true, issues, validatorVersion: REQUEST_VALIDATOR_VERSION };
  issues.push(...promptIssues(capability.referenceLimits, value.prompt));
  checkRequestParameters(capability, value, issues);
  const metadata = metadataFromRequest(value, issues);
  checkMedia(capability, metadata, issues, value.mode, value.durationSeconds ?? object(capability.defaultParams).durationSeconds);
  checkImageCombinations(capability, value, metadata, issues);
  checkToolSource(capability, value, metadata, issues);
  return { ok: issues.length === 0, issues, validatorVersion: REQUEST_VALIDATOR_VERSION };
}

// Adapter Profile request options shared by the Catalog validation script, the Cloud import and Executor, and the App
// Profile compiler. Any Profile kind may declare a prompt reference format: a chat Profile that sends images writes their
// references too (TEXT-IMAGE-INPUT-001), as the local text executor does.
const PROMPT_REFERENCE_MEDIA = Object.freeze(["image", "video", "audio"]);
// Headers the Cloud Executor sets itself, and transport-control or hop-by-hop headers that would change the target host
// or the transport.
const RESERVED_REQUEST_HEADERS = new Set([
  "accept", "content-type", "authorization",
  "host", "content-length", "transfer-encoding", "connection", "keep-alive", "upgrade", "te", "trailer", "expect", "proxy-authorization", "proxy-connection", "cookie",
]);

function isPromptReferenceTemplate(value) {
  if (typeof value !== "string" || value.length < 1 || value.length > 32) return false;
  const parts = value.split("{n}");
  return parts.length === 2 && !/[{}\p{Cc}]/u.test(parts.join(""));
}

export function isPromptReferenceFormat(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  return keys.length === PROMPT_REFERENCE_MEDIA.length && PROMPT_REFERENCE_MEDIA.every((media) => keys.includes(media) && isPromptReferenceTemplate(value[media]));
}

// Whitespace collapsing is independent of the reference format: image and video prompts collapse by default, and a
// Profile may turn it off with false.
export const PROMPT_WHITESPACE_KINDS = Object.freeze(["image.generate", "video.generate"]);
export function collapsePromptWhitespaceIssue(value, kind) {
  if (typeof value !== "boolean") return "collapsePromptWhitespace must be a boolean";
  if (!PROMPT_WHITESPACE_KINDS.includes(kind)) return "collapsePromptWhitespace is only allowed for image.generate and video.generate Profiles";
  return undefined;
}

// Only video tasks carry first and last frames. A Provider that sends frames in their own fields, apart from the numbered
// references, sets this to false: a reference bound to a frame is then sent as the user wrote it.
export function rewriteFramePromptReferencesIssue(value, kind) {
  if (typeof value !== "boolean") return "rewriteFramePromptReferences must be a boolean";
  if (kind !== "video.generate") return "rewriteFramePromptReferences is only allowed for video.generate Profiles";
  return undefined;
}

export function credentialHeaderName(securitySchemes, schemeName) {
  if (typeof schemeName !== "string") return undefined;
  const scheme = object(object(securitySchemes)[schemeName]);
  return scheme.type === "apiKey" && scheme.in === "header" && typeof scheme.name === "string" ? scheme.name : undefined;
}

export function idempotencyHeaderIssue(value, workflow, credentialHeader) {
  if (typeof value !== "string" || !/^[A-Za-z0-9-]{1,64}$/.test(value)) return "idempotencyHeader must be a header name of 1-64 letters, digits or hyphens";
  const name = value.toLowerCase();
  if (RESERVED_REQUEST_HEADERS.has(name)) return `idempotencyHeader must not be the reserved header ${value}`;
  if (typeof credentialHeader === "string" && credentialHeader.toLowerCase() === name) return "idempotencyHeader must not be the credential header of the security scheme";
  if (workflow !== "async") return "idempotencyHeader is only allowed for the async workflow";
  return undefined;
}

// The multi-turn protocols Cloud builds a conversation request for itself: messages, tools and their streamed calls.
export const CONVERSATION_PROTOCOLS = Object.freeze(["OPENAI_CHAT", "ANTHROPIC"]);

// A streamed sync text Profile whose usage Cloud reads in a conversation protocol speaks that protocol: the canvas
// assistant's body is built by Cloud instead of the template. Null for any other Profile.
export function conversationProtocolOf(profile) {
  const response = profile?.advanced?.response;
  if (profile?.kind !== "chat.generate" || profile.workflow !== "sync" || response?.streaming !== true) return null;
  return CONVERSATION_PROTOCOLS.find((protocol) => protocol === response.usageProtocol) ?? null;
}

// An upstream that prices a call by its input length counts the whole input, cached or not, and puts the call in the first
// tier its length fits; above the last bound is the last tier. Shared by Cloud settlement and the client prices.
export function inputLengthOf(usage) {
  return ["input", "cacheRead", "cacheWrite", "cacheWrite1h"].reduce((sum, category) => sum + BigInt(usage?.[category] ?? 0), 0n);
}
export function inputTierIndex(inputLength, bounds) {
  const length = BigInt(inputLength);
  const index = (bounds ?? []).findIndex((bound) => length <= BigInt(bound));
  return index === -1 ? (bounds ?? []).length : index;
}

// A price by input length keeps one rate per category and tier in the same vector: the first tier under the category's
// own key, tier n (from 2) under "category@n". A call's usage is booked under its tier's keys, so points, costs and sums
// stay a plain sum over keys and a turn still rounds once (rules 145).
export const MAX_INPUT_TIERS = 9;
export function tierCategory(category, tierIndex) {
  return tierIndex === 0 ? category : `${category}@${tierIndex + 1}`;
}
export function categoryTier(key) {
  const match = /^([A-Za-z0-9]+)@([2-9])$/.exec(String(key));
  return match ? { category: match[1], tierIndex: Number(match[2]) - 1 } : { category: String(key), tierIndex: 0 };
}
export function tieredTokenCategories(categories, bounds) {
  return Array.from({ length: (bounds ?? []).length + 1 }, (_, tierIndex) => categories.map((category) => tierCategory(category, tierIndex))).flat();
}
export function usageAtTier(usage, tierIndex) {
  return Object.fromEntries(Object.entries(object(usage)).map(([category, count]) => [tierCategory(category, tierIndex), count]));
}

// Token usage estimates shared by the Cloud quote and the Canvas Web price, so the points a customer sees before
// submitting equal the points Cloud holds (IMAGE-TOKEN-BILLING-001). The Catalog declares the estimate; code only
// implements these generic methods and never infers a model's numbers from its name.
// total and totalWithVideoInput are the whole usage of an upstream that reports only one count and prices it by whether
// the request has a video input (a Seedance video task, VIDEO-TOKEN-BILLING-001): a request bills one of them.
// cacheWrite1h is the one-hour cache write of an upstream that reports the 5-minute and 1-hour writes apart (Claude); a
// model that lists it bills cacheWrite as the 5-minute write, and one that does not bills every write as cacheWrite.
export const TOKEN_USAGE_CATEGORIES = Object.freeze(["input", "output", "cacheRead", "cacheWrite", "cacheWrite1h", "imageInput", "total", "totalWithVideoInput"]);
export const PROMPT_TOKENIZERS = Object.freeze(["openai", "claude", "gemini"]);
export const IMAGE_OUTPUT_ESTIMATE_METHODS = Object.freeze(["openai-image-grid", "lookup-table"]);
export const IMAGE_REFERENCE_ESTIMATE_METHODS = Object.freeze(["per-input-image"]);
export const VIDEO_ESTIMATE_METHODS = Object.freeze(["video-pixel-seconds"]);

// The weighted character estimator of the pinned New API (2026-09-06), in hundredths of a Token per character class.
const PROMPT_TOKENIZER_WEIGHTS = Object.freeze({
  gemini: { word: 115, number: 280, cjk: 68, symbol: 38, math: 105, url: 120, at: 250, emoji: 108, newline: 115, space: 20 },
  claude: { word: 113, number: 163, cjk: 121, symbol: 40, math: 452, url: 126, at: 282, emoji: 260, newline: 89, space: 39 },
  openai: { word: 102, number: 155, cjk: 85, symbol: 40, math: 268, url: 100, at: 200, emoji: 212, newline: 50, space: 42 },
});
const MATH_SYMBOLS = new Set([..."∑∫∂√∞≤≥≠≈±×÷∈∉∋∌⊂⊃⊆⊇∪∩∧∨¬∀∃∄∅∆∇∝∟∠∡∢°′″‴⁺⁻⁼⁽⁾ⁿ₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎²³¹⁴⁵⁶⁷⁸⁹⁰"]);

export function estimatePromptTokens(tokenizer, text) {
  const weights = PROMPT_TOKENIZER_WEIGHTS[tokenizer];
  if (!weights) throw new Error(`Unknown prompt tokenizer: ${String(tokenizer)}`);
  if (typeof text !== "string" || text === "") return "0";
  let weighted = 0;
  let previous = "NONE";
  for (const character of text) {
    const point = character.codePointAt(0);
    if (/^\p{White_Space}$/u.test(character)) {
      previous = "NONE";
      weighted += character === "\n" || character === "\t" ? weights.newline : weights.space;
    } else if (/^\p{Script=Han}$/u.test(character) || (point >= 0x3040 && point <= 0x30ff) || (point >= 0xac00 && point <= 0xd7a3)) {
      previous = "NONE"; weighted += weights.cjk;
    } else if ((point >= 0x1f300 && point <= 0x1f9ff) || (point >= 0x2600 && point <= 0x26ff) || (point >= 0x2700 && point <= 0x27bf) || (point >= 0x1fa00 && point <= 0x1faff)) {
      previous = "NONE"; weighted += weights.emoji;
    } else if (/^[\p{L}\p{N}]$/u.test(character)) {
      const current = /^\p{N}$/u.test(character) ? "NUMBER" : "LETTER";
      if (previous !== current) weighted += current === "NUMBER" ? weights.number : weights.word;
      previous = current;
    } else {
      previous = "NONE";
      if (MATH_SYMBOLS.has(character) || (point >= 0x2200 && point <= 0x22ff) || (point >= 0x2a00 && point <= 0x2aff) || (point >= 0x1d400 && point <= 0x1d7ff)) weighted += weights.math;
      else if (character === "@") weighted += weights.at;
      else if ("/:?&=;#%".includes(character)) weighted += weights.url;
      else weighted += weights.symbol;
    }
  }
  return Math.ceil(weighted / 100).toString();
}

// Text models pick the weights from the upstream model ID, as New API does. Image models declare their tokenizer
// instead, because the Canvas Web price never sees the upstream model ID.
/** The context a text request keeps beyond its input and its answer (Cloud rules section 4). */
export const TEXT_OUTPUT_CONTEXT_MARGIN_TOKENS = 4096;

/**
 * The most reference images a text model takes within its context (design 9.33): each counts its
 * paramSchema.imageInputTokens, and the context keeps the margin and the least answer (minOutputTokens, else 1). The
 * page offers no more, and Cloud refuses a request whose input leaves less. Null when the model declares no context or
 * no image Tokens.
 */
export function textContextImageLimit(paramSchema) {
  const context = paramSchema?.contextTokens;
  const each = paramSchema?.imageInputTokens;
  const least = positiveInteger(paramSchema?.minOutputTokens) ? paramSchema.minOutputTokens : 1;
  if (!positiveInteger(context) || !positiveInteger(each)) return null;
  return Math.max(0, Math.floor((context - TEXT_OUTPUT_CONTEXT_MARGIN_TOKENS - least) / each));
}

export function estimateTokensByModel(model, text) {
  const lower = String(model).toLowerCase();
  return estimatePromptTokens(lower.includes("gemini") ? "gemini" : lower.includes("claude") ? "claude" : "openai", text);
}

/**
 * Output Tokens of one GPT Image picture by the official OpenAI calculator (image generation guide, "Cost and latency"):
 * u = round(base × short / long) with ties to even, then ceil(base × u × (2,000,000 + width × height) / 4,000,000).
 * Integer arithmetic only, so every runtime gets the same count.
 */
export function openAiImageOutputTokens(width, height, base) {
  if (![width, height, base].every(positiveInteger)) throw new Error("Image width, height and quality base must be positive integers");
  const long = BigInt(Math.max(width, height));
  const short = BigInt(Math.min(width, height));
  const scaled = BigInt(base) * short;
  let units = scaled / long;
  const twiceRemainder = 2n * (scaled - units * long);
  if (twiceRemainder > long || (twiceRemainder === long && units % 2n === 1n)) units += 1n;
  const numerator = BigInt(base) * units * (2_000_000n + BigInt(width) * BigInt(height));
  return ((numerator + 3_999_999n) / 4_000_000n).toString();
}

function imageSize(defaults, aspectRatio, quality) {
  const size = object(object(defaults.sizeMap)[aspectRatio])[quality];
  const match = typeof size === "string" ? /^(\d+)x(\d+)$/.exec(size) : null;
  if (!match) throw new Error(`The size map declares no size for ${String(aspectRatio)} at ${String(quality)}`);
  return [Number(match[1]), Number(match[2])];
}

function perImageOutputTokens(estimate, defaults, request) {
  const output = object(estimate.output);
  const quality = request.quality ?? defaults.quality;
  if (output.method === "openai-image-grid") {
    const apiQuality = request.apiQuality ?? defaults.apiQuality;
    const base = object(output.qualityBases)[apiQuality];
    if (!positiveInteger(base)) throw new Error(`The usage estimate declares no quality base for ${String(apiQuality)}`);
    const [width, height] = imageSize(defaults, request.aspectRatio ?? defaults.aspectRatio, quality);
    return BigInt(openAiImageOutputTokens(width, height, base));
  }
  if (output.method === "lookup-table") {
    const tokens = object(output.tokens)[quality];
    if (!positiveInteger(tokens)) throw new Error(`The usage estimate declares no output Tokens for ${String(quality)}`);
    const margin = output.marginTokens ?? 0;
    if (!nonNegativeInteger(margin)) throw new Error("The usage estimate margin must be a non-negative integer");
    return BigInt(tokens) + BigInt(margin);
  }
  throw new Error(`Unknown image output estimate method: ${String(output.method)}`);
}

/**
 * The Token usage held for one image request: (output + prompt + reference images) per picture, times the picture
 * count, since the upstream charges the input once for every picture. Counts are strings keyed by Token category.
 */
export function estimateImageTokenUsage({ interaction, request = {}, imageReferenceCount = 0 } = {}) {
  const schema = object(object(interaction).paramSchema);
  const defaults = object(object(interaction).defaultParams);
  const estimate = object(schema.usageEstimate);
  const categories = Array.isArray(schema.tokenUsageCategories) ? schema.tokenUsageCategories : [];
  const value = object(request);
  if (!nonNegativeInteger(imageReferenceCount)) throw new Error("The reference image count must be a non-negative integer");
  const batchSize = value.batchSize ?? defaults.batchSize ?? 1;
  if (!positiveInteger(batchSize)) throw new Error("batchSize must be a positive integer");
  const prompt = object(estimate.prompt);
  const reference = object(estimate.referenceImage);
  if (reference.method !== undefined && !IMAGE_REFERENCE_ESTIMATE_METHODS.includes(reference.method)) throw new Error(`Unknown reference image estimate method: ${String(reference.method)}`);
  if (imageReferenceCount > 0 && !positiveInteger(reference.tokens)) throw new Error("The usage estimate declares no Tokens per reference image");
  const referenceCategory = reference.category ?? "input";
  for (const category of ["input", "output", ...(imageReferenceCount > 0 ? [referenceCategory] : [])]) {
    if (!categories.includes(category)) throw new Error(`The model declares no ${category} Token category`);
  }
  const perImage = { input: BigInt(estimatePromptTokens(prompt.tokenizer, value.prompt)), output: perImageOutputTokens(estimate, defaults, value) };
  if (imageReferenceCount > 0) perImage[referenceCategory] = (perImage[referenceCategory] ?? 0n) + BigInt(reference.tokens) * BigInt(imageReferenceCount);
  const count = BigInt(batchSize);
  return Object.fromEntries(Object.entries(perImage).map(([category, tokens]) => [category, (tokens * count).toString()]));
}

function videoPixels(estimate, quality, aspectRatio) {
  const size = object(object(estimate.pixels)[quality])[aspectRatio];
  const match = typeof size === "string" ? /^(\d+)x(\d+)$/.exec(size) : null;
  if (!match) throw new Error(`The usage estimate declares no pixels for ${String(quality)} at ${String(aspectRatio)}`);
  return [BigInt(match[1]), BigInt(match[2])];
}

function minimumInputRatio(value) {
  if (value === undefined) return [0n, 1n];
  const match = typeof value === "string" ? /^([1-9]\d*)\/([1-9]\d*)$/.exec(value) : null;
  if (!match) throw new Error("minInputVideoRatio must be a fraction such as 2/3");
  return [BigInt(match[1]), BigInt(match[2])];
}

const ceilDivide = (numerator, denominator) => (numerator + denominator - 1n) / denominator;

/**
 * The Token usage held for one video request (video-pixel-seconds, Seedance): for every result
 * floor(frames × width × height / pixelsPerToken), frames = (input video seconds + output seconds) × framesPerSecond +
 * extraFrames. The input video seconds are the reference videos' total, rounded up to whole seconds and at least
 * ceil(output seconds × minInputVideoRatio); a reference video whose duration is unknown (null) counts the model's
 * maximum total video duration. Reference images and audio are free. A request with a reference video counts in
 * totalWithVideoInput when the model declares it, otherwise in total. Counts are strings keyed by Token category.
 */
export function estimateVideoTokenUsage({ interaction, request = {}, inputVideoDurationsMs = [] } = {}) {
  const schema = object(object(interaction).paramSchema);
  const defaults = object(object(interaction).defaultParams);
  const estimate = object(schema.usageEstimate);
  if (!VIDEO_ESTIMATE_METHODS.includes(estimate.method)) throw new Error(`Unknown video estimate method: ${String(estimate.method)}`);
  const categories = Array.isArray(schema.tokenUsageCategories) ? schema.tokenUsageCategories : [];
  if (!categories.includes("total")) throw new Error("The model declares no total Token category");
  for (const [field, test] of [["framesPerSecond", positiveInteger], ["extraFrames", nonNegativeInteger], ["pixelsPerToken", positiveInteger]]) {
    if (!test(estimate[field])) throw new Error(`The usage estimate ${field} is invalid`);
  }
  const value = object(request);
  const batchSize = value.batchSize ?? defaults.batchSize ?? 1;
  if (!positiveInteger(batchSize)) throw new Error("batchSize must be a positive integer");
  const outputSeconds = value.durationSeconds ?? defaults.durationSeconds;
  if (!positiveInteger(outputSeconds)) throw new Error("durationSeconds must be a positive integer");
  const [width, height] = videoPixels(estimate, value.quality ?? defaults.quality, value.aspectRatio ?? defaults.aspectRatio);
  if (!Array.isArray(inputVideoDurationsMs) || inputVideoDurationsMs.some((duration) => duration !== null && !nonNegativeInteger(duration))) {
    throw new Error("Input video durations must be non-negative integer milliseconds or null when unknown");
  }
  let inputSeconds = 0n;
  if (inputVideoDurationsMs.length > 0) {
    const maximum = object(object(object(interaction).mediaConstraints).video).maxTotalDurationMs;
    if (inputVideoDurationsMs.includes(null) && !positiveInteger(maximum)) throw new Error("An unknown input video duration needs mediaConstraints.video.maxTotalDurationMs");
    const totalMs = inputVideoDurationsMs.includes(null) ? BigInt(maximum) : inputVideoDurationsMs.reduce((sum, duration) => sum + BigInt(duration), 0n);
    const [numerator, denominator] = minimumInputRatio(estimate.minInputVideoRatio);
    const minimum = ceilDivide(BigInt(outputSeconds) * numerator, denominator);
    const seconds = ceilDivide(totalMs, 1000n);
    inputSeconds = seconds > minimum ? seconds : minimum;
  }
  const frames = (inputSeconds + BigInt(outputSeconds)) * BigInt(estimate.framesPerSecond) + BigInt(estimate.extraFrames);
  const perResult = frames * width * height / BigInt(estimate.pixelsPerToken);
  const category = inputVideoDurationsMs.length > 0 && categories.includes("totalWithVideoInput") ? "totalWithVideoInput" : "total";
  return { [category]: (perResult * BigInt(batchSize)).toString() };
}

/**
 * Why a Token-billed video model cannot be held, or undefined: every quality × aspect ratio × duration it offers must
 * estimate without and, when it accepts reference videos, with a reference video of unknown duration.
 */
export function videoTokenEstimateIssue(interaction) {
  const defaults = object(object(interaction).defaultParams);
  const acceptsVideo = positiveInteger(object(object(interaction).referenceLimits).maxVideoReferences);
  const choices = (values, fallback) => (Array.isArray(values) ? values : [fallback]);
  for (const { quality: ruleQuality, schema } of paramSchemaVariants(object(interaction).paramSchema)) {
    const range = object(schema.durationRange);
    const declared = declaredDurations(schema);
    const durations = declared.length ? declared : positiveInteger(range.min) && positiveInteger(range.max)
      ? Array.from({ length: Math.floor((range.max - range.min) / (range.step ?? 1)) + 1 }, (_, index) => range.min + index * (range.step ?? 1))
      : [defaults.durationSeconds];
    for (const quality of ruleQuality === undefined ? choices(schema.qualities, defaults.quality) : [ruleQuality]) {
      for (const aspectRatio of choices(schema.aspectRatios, defaults.aspectRatio)) {
        for (const durationSeconds of durations) {
          for (const inputVideoDurationsMs of acceptsVideo ? [[], [null]] : [[]]) {
            try {
              estimateVideoTokenUsage({ interaction, request: { quality, aspectRatio, durationSeconds }, inputVideoDurationsMs });
            } catch (error) {
              return `usageEstimate cannot estimate ${[quality, aspectRatio, `${durationSeconds}s`, inputVideoDurationsMs.length ? "with video input" : ""].filter(Boolean).join(" / ")}: ${error.message}`;
            }
          }
        }
      }
    }
  }
  return undefined;
}

const TOKEN_RATE_SCALE = 100_000_000n;
const TOKEN_POINTS_DENOMINATOR = TOKEN_RATE_SCALE * 1_000_000n * 100n;

function scaledTokenRate(value, category) {
  const match = typeof value === "string" ? /^(0|[1-9]\d*)(?:\.(\d{1,8}))?$/.exec(value) : null;
  if (!match) throw new Error(`The ${category} Token rate must be a decimal with at most 8 places`);
  return BigInt(match[1]) * TOKEN_RATE_SCALE + BigInt((match[2] ?? "").padEnd(8, "0"));
}

/**
 * Points for Token usage at rates in points per million Tokens and a multiplier in hundredths: every category is
 * summed exactly and the total is rounded up once, so any positive usage costs at least 1 point.
 */
export function tokenUsagePoints(usage, rates, multiplierHundredths = 100n) {
  let numerator = 0n;
  for (const [category, count] of Object.entries(object(usage))) {
    const tokens = BigInt(count);
    if (tokens < 0n) throw new Error(`The ${category} Token count must be non-negative`);
    if (tokens === 0n) continue;
    if (object(rates)[category] === undefined) throw new Error(`Token usage category ${category} is unsupported by the published rate`);
    numerator += tokens * scaledTokenRate(rates[category], category);
  }
  numerator *= BigInt(multiplierHundredths);
  return ((numerator + TOKEN_POINTS_DENOMINATOR - 1n) / TOKEN_POINTS_DENOMINATOR).toString();
}

/** The characters an audio model is billed for: the text it reads, in code points like the prompt limits (AUDIO-GENERATE-001). */
export function billedCharacters(text) {
  return typeof text === "string" ? Array.from(text).length : 0;
}

/** Points of some characters at a price in points per thousand characters, rounded up once. */
export function thousandCharacterPoints(unitPoints, characters) {
  return ((BigInt(unitPoints) * BigInt(characters) + 999n) / 1000n).toString();
}

/** Splits a whole amount over positions as evenly as possible; the remainder adds one each from the first position. */
export function splitEvenly(total, count) {
  if (!positiveInteger(count)) throw new Error("The position count must be a positive integer");
  const amount = BigInt(total);
  if (amount < 0n) throw new Error("The amount to split must be non-negative");
  const parts = BigInt(count);
  const base = amount / parts;
  const remainder = amount % parts;
  return Array.from({ length: count }, (_, index) => (base + (BigInt(index) < remainder ? 1n : 0n)).toString());
}

/**
 * Why a Token-billed image model cannot be held, or undefined: every aspect ratio × quality × API quality it offers
 * must estimate, with as many references as it accepts. The Catalog check and the Cloud import both run it.
 */
export function imageTokenEstimateIssue(interaction) {
  const schema = object(object(interaction).paramSchema);
  const defaults = object(object(interaction).defaultParams);
  const maxReferences = nonNegativeInteger(object(object(interaction).referenceLimits).maxImageReferences) ? object(interaction).referenceLimits.maxImageReferences : 0;
  if (maxReferences > 0 && object(schema.usageEstimate).referenceImage === undefined) return "the model accepts reference images but its usageEstimate declares no referenceImage";
  const choices = (values, fallback) => (Array.isArray(values) ? values : [fallback]);
  for (const aspectRatio of choices(schema.aspectRatios, defaults.aspectRatio)) {
    for (const quality of choices(schema.qualities, defaults.quality)) {
      for (const apiQuality of choices(schema.apiQualities, defaults.apiQuality)) {
        try {
          estimateImageTokenUsage({ interaction, request: { aspectRatio, quality, apiQuality, prompt: "x" }, imageReferenceCount: maxReferences });
        } catch (error) {
          return `usageEstimate cannot estimate ${[aspectRatio, quality, apiQuality].filter(Boolean).join(" / ")}: ${error.message}`;
        }
      }
    }
  }
  return undefined;
}

// INPUT-ASSET-BILLING-001: reference materials the upstream charges for on top of the result. How they are charged is
// part of the published price, not of the Catalog model; Cloud's quote and the canvas estimate both run this code.

/** The default reference video tiers of a model: its qualities at their short edges, ascending; unknown qualities are left out. */
export function defaultReferenceVideoTiers(qualities) {
  const tiers = (Array.isArray(qualities) ? qualities : [])
    .map((name) => ({ name, maxShortEdgePx: videoQualityShortEdge(name) }))
    .filter((tier) => tier.maxShortEdgePx !== undefined);
  return tiers.sort((left, right) => left.maxShortEdgePx - right.maxShortEdgePx);
}

/** Why reference video tiers cannot be priced, or undefined: names unique and non-empty, short edges positive and ascending. */
export function referenceVideoTiersIssue(tiers) {
  if (!Array.isArray(tiers) || tiers.length === 0) return "at least one tier is required";
  const names = new Set();
  let previous = 0;
  for (const [index, tier] of tiers.entries()) {
    const value = object(tier);
    if (typeof value.name !== "string" || value.name.trim() === "") return `tier ${index + 1} needs a name`;
    if (names.has(value.name)) return `tier name ${value.name} is repeated`;
    names.add(value.name);
    if (!positiveInteger(value.maxShortEdgePx)) return `tier ${value.name} needs a positive whole short edge`;
    if (value.maxShortEdgePx <= previous) return "tiers must be in ascending short edge order";
    previous = value.maxShortEdgePx;
  }
  return undefined;
}

const wholePoints = (value, field) => {
  if (typeof value !== "string" || !/^(0|[1-9]\d*)$/.test(value)) throw new Error(`${field} must be whole points`);
  return BigInt(value);
};
// A reference video is billed per clip to a tenth of a second, rounded up, so it is never less than the upstream measures.
const tenthsOfSecond = (durationMs) => Math.ceil(durationMs / 100);

/**
 * The tightest cap on the total length of one kind's references, from its mediaConstraints rules and the output length in
 * seconds: { maximum, maximumSource?, ... }, or undefined when none applies. A model may cap the references outright, at
 * the length of what it makes, or together with that length; a tie goes to the simpler cap. The request check reports
 * it, and the canvas prices a clip of unknown length up to it (SEED-AUDIO-001).
 */
export function mediaTotalDurationCap(rules, outputSeconds) {
  const limits = object(rules);
  const outputMs = positiveInteger(outputSeconds) ? outputSeconds * 1000 : undefined;
  const caps = [];
  if (positiveInteger(limits.maxTotalDurationMs)) caps.push({ maximum: limits.maxTotalDurationMs });
  if (limits.totalDurationWithinOutput === true && outputMs !== undefined) caps.push({ maximum: outputMs, maximumSource: "OUTPUT_DURATION" });
  if (positiveInteger(limits.maxTotalDurationWithOutputMs) && outputMs !== undefined) {
    const combined = limits.maxTotalDurationWithOutputMs;
    // An output as long as the cap leaves no room; never below 0, so a request without references still passes.
    caps.push({ maximum: Math.max(0, combined - outputMs), maximumSource: "TOTAL_WITH_OUTPUT", outputDurationMs: outputMs, combinedMaximumMs: combined });
  }
  return caps.reduce((tightest, candidate) => (tightest === undefined || candidate.maximum < tightest.maximum ? candidate : tightest), undefined);
}

/**
 * The points of one result with its reference-material surcharges (INPUT-ASSET-BILLING-001).
 *
 * surcharge is the published price's: { video?: { basis: "OUTPUT_QUALITY", points } | { basis: "INPUT_TIER", tiers:
 * [{ name, maxShortEdgePx, points }] } | { basis: "OUTPUT_SECONDS", points }, image?: { freeCount, points } }, video points
 * per second and image points per image. Every reference video clip is billed by its billed length (billedMediaDurationMs),
 * rounded up to a tenth of a second; by INPUT_TIER each clip takes the first tier whose short edge is not below its own.
 * The base and the surcharges are added in tenths of a point and rounded up once.
 *
 * By OUTPUT_SECONDS (REF-VIDEO-SECONDS-001) a request with any reference video pays the points for every second of its
 * result, outputSeconds, however many clips it has and however long they are, so no clip's metadata is read.
 *
 * With estimate (the canvas), a clip of unknown length shares what is left of maxTotalDurationMs (the video cap from
 * mediaTotalDurationCap) and one of unknown size
 * takes the highest tier; without it (Cloud, on verified metadata) missing metadata is an issue. A clip above the highest
 * tier is an issue either way, and then there are no points.
 */
export function inputSurchargeQuote({ surcharge, basePoints, inputAssetMetadata = [], outputSeconds, maxTotalDurationMs, estimate = false } = {}) {
  const setting = object(surcharge);
  const base = wholePoints(String(basePoints), "basePoints");
  const metadata = (Array.isArray(inputAssetMetadata) ? inputAssetMetadata : []).map((entry, assetIndex) => ({ ...object(entry), assetIndex }));
  const issues = [];
  const video = [];
  let estimated = false;
  let tenthPoints = base * 10n;
  const videoSetting = setting.video === undefined ? undefined : object(setting.video);
  if (videoSetting?.basis === "OUTPUT_SECONDS") {
    const points = wholePoints(videoSetting.points, "video points");
    if (metadata.some((entry) => entry.mediaType === "VIDEO")) {
      if (typeof outputSeconds !== "number" || !Number.isFinite(outputSeconds) || outputSeconds <= 0) throw new Error("A reference video charged by the output's seconds needs outputSeconds");
      const tenths = tenthsOfSecond(outputSeconds * 1000);
      const amountTenths = points * BigInt(tenths);
      video.push({ mediaKind: "video", tenths, points: points.toString(), amountTenths: amountTenths.toString(), estimated: false });
      tenthPoints += amountTenths;
    }
  } else if (videoSetting) {
    const byTier = videoSetting.basis === "INPUT_TIER";
    if (!byTier && videoSetting.basis !== "OUTPUT_QUALITY") throw new Error(`Unknown reference video basis: ${String(videoSetting.basis)}`);
    const tierIssue = byTier ? referenceVideoTiersIssue(videoSetting.tiers) : undefined;
    if (tierIssue) throw new Error(`Reference video tiers are invalid: ${tierIssue}`);
    const tiers = byTier ? videoSetting.tiers.map((tier) => ({ name: tier.name, maxShortEdgePx: tier.maxShortEdgePx, points: wholePoints(tier.points, `tier ${tier.name} points`) })) : [];
    const flatPoints = byTier ? 0n : wholePoints(videoSetting.points, "video points");
    const highest = tiers[tiers.length - 1];
    let unknown = null;
    for (const clip of metadata.filter((entry) => entry.mediaType === "VIDEO")) {
      const details = { mediaKind: "video", assetIndex: clip.assetIndex, ...(typeof clip.inputAssetId === "string" ? { assetId: clip.inputAssetId } : {}) };
      const billedMs = billedMediaDurationMs(clip);
      const knownLength = nonNegativeInteger(billedMs);
      const knownSize = positiveInteger(clip.widthPx) && positiveInteger(clip.heightPx);
      if (!estimate && !knownLength) addMissingMetadata(issues, "durationMs", details);
      if (!estimate && byTier && !knownSize) addMissingMetadata(issues, "widthPx", details);
      let tier = null;
      if (byTier && knownSize) {
        const shortEdge = Math.min(clip.widthPx, clip.heightPx);
        tier = tiers.find((candidate) => candidate.maxShortEdgePx >= shortEdge) ?? null;
        if (!tier) add(issues, CatalogRequestIssueCode.REFERENCE_VIDEO_ABOVE_PRICED_TIERS, "inputAssetIds", { ...details, actual: shortEdge, maximum: highest.maxShortEdgePx });
      }
      if (byTier && !knownSize) tier = highest;
      if (!knownLength) {
        // Unknown lengths are priced together at the dearest tier among them, an upper bound until the page reads them.
        if (!unknown || (tier && tier.points > unknown.tier.points)) unknown = { tier, details };
        continue;
      }
      video.push({ ...details, tenths: tenthsOfSecond(billedMs), ...(byTier ? { tier } : {}), estimated: byTier && !knownSize });
      if (byTier && !knownSize) estimated = true;
    }
    if (unknown && estimate) {
      if (!positiveInteger(maxTotalDurationMs)) throw new Error("An unknown reference video length needs maxTotalDurationMs, the cap mediaTotalDurationCap gives");
      const known = video.reduce((sum, line) => sum + line.tenths, 0);
      video.push({ mediaKind: "video", tenths: Math.max(0, tenthsOfSecond(maxTotalDurationMs) - known), ...(byTier ? { tier: unknown.tier } : {}), estimated: true });
      estimated = true;
    }
    for (const line of video) {
      line.points = (byTier ? line.tier?.points ?? 0n : flatPoints).toString();
      line.amountTenths = (BigInt(line.points) * BigInt(line.tenths)).toString();
      if (byTier) line.tier = line.tier ? line.tier.name : null;
      tenthPoints += BigInt(line.amountTenths);
    }
  }
  let image = null;
  if (setting.image !== undefined) {
    const imageSetting = object(setting.image);
    if (!nonNegativeInteger(imageSetting.freeCount)) throw new Error("The free reference image count must be a non-negative whole number");
    const points = wholePoints(imageSetting.points, "image points");
    const count = Math.max(0, metadata.filter((entry) => entry.mediaType === "IMAGE").length - imageSetting.freeCount);
    image = { count, points: points.toString(), amountTenths: (points * BigInt(count) * 10n).toString() };
    tenthPoints += BigInt(image.amountTenths);
  }
  const ok = issues.length === 0;
  return {
    ok,
    issues,
    estimated,
    video,
    image,
    points: ok ? ((tenthPoints + 9n) / 10n).toString() : null,
  };
}

// What a media file is, decided once for the App and Cloud (MEDIA-FORMAT-UNIFY-001): both read the same facts about a file,
// Cloud with ffprobe and the App with `ffmpeg -i`, and pass them to mediaFormatOf, so the format the App declares for an upload
// is the one Cloud verifies. The facts are the demuxer names, the codec of the file's main stream of the kind, the MP4 or
// QuickTime major brand (the last `ftyp` box the demuxer read, not the first bytes of the file), and whether it holds a picture
// stream that is not cover art.

/** The formats each media kind can be, as MIME types: what mediaFormatOf returns and what a model may list in its formats. */
export const MEDIA_FORMATS = Object.freeze({
  image: Object.freeze(["image/png", "image/jpeg", "image/webp", "image/gif", "image/bmp", "image/tiff"]),
  video: Object.freeze(["video/mp4", "video/quicktime", "video/webm"]),
  audio: Object.freeze(["audio/wav", "audio/mpeg", "audio/mp4", "audio/aac", "audio/ogg", "audio/webm"]),
});

// Other names catalogs give a format of MEDIA_FORMATS.
const MEDIA_FORMAT_ALIASES = Object.freeze({ "audio/x-wav": "audio/wav", "audio/x-m4a": "audio/mp4", "audio/m4a": "audio/mp4" });

// The image demuxers: ffmpeg names a still image by its codec, as image2 when the file name has an extension and as <codec>_pipe
// when it has none (Cloud's stored inputs).
const IMAGE_DEMUXERS = Object.freeze(["image2", "png_pipe", "apng", "jpeg_pipe", "webp_pipe", "gif", "gif_pipe", "bmp_pipe", "tiff_pipe"]);
// An animated PNG is a valid PNG: a reader that knows no animation shows its first frame.
const IMAGE_CODEC_FORMATS = Object.freeze({ png: "image/png", apng: "image/png", mjpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", bmp: "image/bmp", tiff: "image/tiff" });
// Matroska is WebM when the main stream of the kind uses one of these codecs; other streams are not read. Any other
// Matroska file is not one of MEDIA_FORMATS.
const WEBM_VIDEO_CODECS = Object.freeze(["vp8", "vp9", "av1"]);
const WEBM_AUDIO_CODECS = Object.freeze(["opus", "vorbis"]);

/**
 * The demuxers whose files mediaFormatOf can name. Cloud lets ffprobe open no others, which also keeps playlist and descriptor
 * demuxers (HLS, DASH, concat) from fetching the other resources a file names.
 */
export const MEDIA_DEMUXERS = Object.freeze([...IMAGE_DEMUXERS, "mov", "matroska", "ogg", "wav", "mp3", "aac"]);

/** A format of MEDIA_FORMATS by its catalog name: lower case, with the aliases catalogs use. */
export function canonicalMediaFormat(mimeType) {
  const lower = String(mimeType).trim().toLowerCase();
  return MEDIA_FORMAT_ALIASES[lower] ?? lower;
}

/** The format of a file of the kind from what ffprobe or `ffmpeg -i` reported about it; null when it is none of MEDIA_FORMATS. */
export function mediaFormatOf(kind, facts) {
  const names = (facts?.formatNames ?? []).map((name) => String(name).trim().toLowerCase());
  const codec = String(facts?.codec ?? "").trim().toLowerCase();
  if (!codec) return null;
  const isoMedia = names.includes("mov") || names.includes("mp4");
  if (kind === "image") return names.some((name) => IMAGE_DEMUXERS.includes(name)) ? IMAGE_CODEC_FORMATS[codec] ?? null : null;
  if (kind === "video") {
    if (isoMedia) return String(facts.majorBrand ?? "").trim().toLowerCase() === "qt" ? "video/quicktime" : "video/mp4";
    return names.includes("matroska") && WEBM_VIDEO_CODECS.includes(codec) ? "video/webm" : null;
  }
  if (kind !== "audio" || facts.hasVideo) return null;
  if (names.includes("wav")) return "audio/wav";
  if (names.includes("mp3")) return "audio/mpeg";
  if (isoMedia) return "audio/mp4";
  if (names.includes("aac")) return "audio/aac";
  if (names.includes("matroska")) return WEBM_AUDIO_CODECS.includes(codec) ? "audio/webm" : null;
  return names.includes("ogg") ? "audio/ogg" : null;
}
