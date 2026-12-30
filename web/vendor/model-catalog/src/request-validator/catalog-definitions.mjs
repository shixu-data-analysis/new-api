/** Catalog definition rules shared by the repository check and Cloud. */
import { collapsePromptWhitespaceIssue, rewriteFramePromptReferencesIssue, MAX_INPUT_TIERS, CONVERSATION_PROTOCOLS, conversationProtocolOf, defaultParamsIssues, ADAPTIVE_ASPECT_RATIO, PARAM_RULE_MODES, PARAM_RULE_SET_FIELDS, paramSchemaVariants, offeredAspectRatios, credentialHeaderName, declaresDuration, idempotencyHeaderIssue, imageTokenEstimateIssue, isAspectRatio, isPromptReferenceFormat, profileStatesIssue, responsePathSegments, RESPONSE_PATHS_MAX, videoTokenEstimateIssue, VIDEO_ESTIMATE_METHODS, IMAGE_OUTPUT_ESTIMATE_METHODS, IMAGE_REFERENCE_ESTIMATE_METHODS, PROMPT_TOKENIZERS, REQUEST_VALIDATOR_DURATION_FIELDS, REQUEST_VALIDATOR_MEDIA_CONSTRAINT_FIELDS, REQUEST_VALIDATOR_OPTION_FIELDS, REQUEST_VALIDATOR_OPTION_TYPES, REQUEST_VALIDATOR_OPTION_VALUE_FIELDS, REQUEST_VALIDATOR_PARAM_SCHEMA_FIELDS, REQUEST_VALIDATOR_REFERENCE_LIMIT_FIELDS, TOKEN_USAGE_CATEGORIES, videoQualityShortEdge, toolOperation, TOOL_OPERATIONS, heldSeconds, charactersPerSecondAccepts, HOLD_RULE_MAX_CHARACTERS_PER_SECOND, pricedByReferenceVideo, promptIssues, modelTakesMedia, OPTION_LABEL_MAX_LENGTH, TEXT_OPTION_MAX_LENGTH, optionLabelAccepts, textOptionAccepts, textOptionMaxLengthAccepts, numberOptionAccepts, numberOptionRangeIssue, audioSlotsIssue, audioSlotsOf, mappedMediaRole, HINT_MAX_LENGTH, hintAccepts, MEDIA_FORMATS, canonicalMediaFormat } from "./index.mjs";

const ID = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const PROFILE_ID = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/;
const SEMVER = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const CAPABILITIES = new Set(["chat.generate", "image.generate", "video.generate", "audio.generate"]);
const WORKFLOWS = new Set(["sync", "async", "asset-async"]);
const SOURCE_KINDS = new Set(["official", "relay"]);
const HTTP_METHODS = new Set(["get", "post", "put", "delete"]);

function fail(message) {
  throw new Error(message);
}

function object(value, location) {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail(`${location} must be an object`);
  return value;
}

function array(value, location, minimum = 0) {
  if (!Array.isArray(value) || value.length < minimum) fail(`${location} must be an array with at least ${minimum} item(s)`);
  return value;
}

function string(value, location, maximum = 512) {
  if (typeof value !== "string" || !value.trim() || value.length > maximum) fail(`${location} must be a non-empty string of at most ${maximum} characters`);
  return value;
}

function exactKeys(value, allowed, location) {
  const unknown = Object.keys(value).filter((key) => !allowed.includes(key));
  if (unknown.length) fail(`${location} contains unknown field(s): ${unknown.join(", ")}`);
}

function identifier(value, location, maximum = 128) {
  const result = string(value, location, maximum);
  if (!ID.test(result)) fail(`${location} is not a valid identifier`);
  return result;
}

function unique(items, key, location) {
  const seen = new Set();
  for (const item of items) {
    const value = key(item);
    if (seen.has(value)) fail(`Duplicate ${location}: ${value}`);
    seen.add(value);
  }
}

function safeRelative(value, location) {
  const result = string(value, location);
  if (result.includes("\\") || result.startsWith("/") || result.split("/").some((part) => !part || part === "." || part === "..")) {
    fail(`${location} must be a safe relative path`);
  }
  return result;
}


function scanForSecrets(value, location) {
  const text = JSON.stringify(value);
  const signatures = [
    /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
    /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/,
    /\bsk-[A-Za-z0-9_-]{20,}\b/,
    /\bAKIA[0-9A-Z]{16}\b/,
    /\bBearer\s+[A-Za-z0-9._~+\/-]{20,}\b/i,
  ];
  if (signatures.some((pattern) => pattern.test(text))) fail(`Possible plaintext credential detected in ${location}`);
}

function resolvePointer(document, reference, location) {
  if (!reference.startsWith("#/")) fail(`Remote or file OpenAPI reference is forbidden at ${location}: ${reference}`);
  let current = document;
  for (const raw of reference.slice(2).split("/")) {
    const segment = raw.replace(/~1/g, "/").replace(/~0/g, "~");
    if (!current || typeof current !== "object" || !Object.hasOwn(current, segment)) fail(`Unresolved OpenAPI reference at ${location}: ${reference}`);
    current = current[segment];
  }
  return current;
}

const CREDENTIAL_MARK = "x-canvas-credential";

/**
 * The top-level request body field an operation's contract marks `x-canvas-credential: true`, for a Provider that takes
 * its key in the body (RunningHub, DEPTH-VIDEO-001), or why the marking is invalid. The Cloud Executor fills the field
 * with the credential after the contract check, so it must not be required, and one body has at most one. `resolve`
 * follows a local `$ref`.
 */
export function credentialBodyField(schema, resolve = (value) => value) {
  const resolved = resolve(schema);
  const properties = resolve(resolved?.properties);
  if (!properties || typeof properties !== "object") return {};
  const fields = Object.entries(properties).filter(([, value]) => resolve(value)?.[CREDENTIAL_MARK] === true).map(([name]) => name);
  if (fields.length > 1) return { issue: "request body marks more than one credential field" };
  const [field] = fields;
  if (field === undefined) return {};
  if (Array.isArray(resolved.required) && resolved.required.includes(field)) return { issue: `credential field ${field} must not be required; the Executor adds it after the contract check` };
  return { field };
}

/** The first invalid credential field marking of an OpenAPI document, or undefined; only a JSON body can carry the key. */
export function credentialBodyFieldIssue(document) {
  const resolve = (value) => resolveLocal(document, value);
  for (const [endpoint, pathItem] of Object.entries(document?.paths ?? {})) {
    for (const [method, operation] of Object.entries(pathItem ?? {})) {
      if (!HTTP_METHODS.has(method.toLowerCase())) continue;
      for (const [contentType, media] of Object.entries(resolve(operation?.requestBody)?.content ?? {})) {
        const { field, issue } = credentialBodyField(media?.schema, resolve);
        const where = `${method.toUpperCase()} ${endpoint}`;
        if (issue) return `${where}: ${issue}`;
        if (field !== undefined && contentType !== "application/json") return `${where}: only a JSON request body can carry the credential field ${field}`;
      }
    }
  }
  return undefined;
}

/** A value with its local $ref followed to the end of the chain; a cycle or a missing target reads as undefined. */
function resolveLocal(document, value) {
  const seen = new Set();
  let current = value;
  while (current && typeof current === "object" && typeof current.$ref === "string") {
    if (seen.has(current)) return undefined;
    seen.add(current);
    current = localReference(document, current.$ref);
  }
  return current;
}

function localReference(document, reference) {
  if (!reference.startsWith("#/")) return undefined;
  return reference.slice(2).split("/").reduce((current, raw) => (current && typeof current === "object" ? current[raw.replace(/~1/g, "/").replace(/~0/g, "~")] : undefined), document);
}

function validateOpenApi(document, id, location) {
  if (typeof document.openapi !== "string" || !document.openapi.startsWith("3.1.")) fail(`${location} must use OpenAPI 3.1`);
  const info = object(document.info, `${location}.info`);
  const version = string(info.version, `${location}.info.version`, 64);
  const paths = object(document.paths, `${location}.paths`);
  const schemes = object(document.components?.securitySchemes ?? {}, `${location}.components.securitySchemes`);
  for (const [name, raw] of Object.entries(schemes)) {
    const scheme = object(raw, `${location}.components.securitySchemes.${name}`);
    const supported = (scheme.type === "http" && String(scheme.scheme).toLowerCase() === "bearer") ||
      (scheme.type === "apiKey" && ["header", "query"].includes(scheme.in) && typeof scheme.name === "string");
    if (!supported) fail(`Unsupported OpenAPI security scheme ${name} in ${location}`);
  }
  const operations = new Map();
  const stack = [document];
  while (stack.length) {
    const current = stack.pop();
    if (Array.isArray(current)) stack.push(...current);
    else if (current && typeof current === "object") {
      for (const [key, child] of Object.entries(current)) {
        if (key === "$ref") {
          if (typeof child !== "string") fail(`OpenAPI $ref must be a string in ${location}`);
          resolvePointer(document, child, location);
        } else stack.push(child);
      }
    }
  }
  for (const [endpoint, rawPathItem] of Object.entries(paths)) {
    if (!endpoint.startsWith("/") || endpoint.startsWith("//") || endpoint.includes("://")) fail(`Invalid provider-relative OpenAPI path: ${endpoint}`);
    const pathItem = object(rawPathItem, `${location}.paths.${endpoint}`);
    for (const [method, rawOperation] of Object.entries(pathItem)) {
      if (!HTTP_METHODS.has(method.toLowerCase())) continue;
      const operation = object(rawOperation, `${location}.${method}.${endpoint}`);
      const operationId = string(operation.operationId, `${location}.${method}.${endpoint}.operationId`, 240);
      if (operations.has(operationId)) fail(`Duplicate OpenAPI operationId in ${location}: ${operationId}`);
      const security = operation.security ?? document.security ?? [];
      for (const requirement of Array.isArray(security) ? security : []) {
        for (const schemeName of Object.keys(object(requirement, `${location}.${operationId}.security`))) {
          if (!Object.hasOwn(schemes, schemeName)) fail(`Operation ${operationId} references missing security scheme ${schemeName}`);
        }
      }
      const body = operation.requestBody?.content?.["application/json"]?.schema;
      operations.set(operationId, { method: method.toUpperCase(), endpoint, requestSchema: body?.$ref ? resolvePointer(document, body.$ref, location) : body });
    }
  }
  if (!operations.size) fail(`${location} does not define a supported operation`);
  const credentialIssue = credentialBodyFieldIssue(document);
  if (credentialIssue) fail(`${location} ${credentialIssue}`);
  return { id, version, document, operations, schemes };
}

function validateProfile(profile, location) {
  exactKeys(profile, ["schemaVersion", "templateLanguageVersion", "id", "version", "kind", "displayName", "description", "notes", "$comment", "annotations", "api", "workflow", "securityScheme", "operations", "map", "states", "advanced"], location);
  if (profile.schemaVersion !== 1) fail(`${location}.schemaVersion must be 1`);
  if (profile.templateLanguageVersion !== undefined && profile.templateLanguageVersion !== 1) fail(`${location}.templateLanguageVersion must be 1`);
  const id = string(profile.id, `${location}.id`, 160);
  if (!PROFILE_ID.test(id)) fail(`${location}.id is invalid`);
  const version = string(profile.version, `${location}.version`, 64);
  if (!SEMVER.test(version)) fail(`${location}.version must be semantic versioning`);
  if (!CAPABILITIES.has(profile.kind)) fail(`${location}.kind is unsupported`);
  if (!WORKFLOWS.has(profile.workflow)) fail(`${location}.workflow is unsupported`);
  const api = string(profile.api, `${location}.api`, 240);
  const separator = api.lastIndexOf("@");
  if (separator <= 0 || !SEMVER.test(api.slice(separator + 1))) fail(`${location}.api must be <id>@<semver>`);
  const operations = object(profile.operations, `${location}.operations`);
  exactKeys(operations, ["prepareAsset", "pollAsset", "submit", "submitWithImages", "poll"], `${location}.operations`);
  string(operations.submit, `${location}.operations.submit`, 240);
  for (const [key, value] of Object.entries(operations)) string(value, `${location}.operations.${key}`, 240);
  if (profile.workflow === "sync" && operations.poll) fail(`${location}: sync workflow must not define poll`);
  if (profile.workflow !== "sync" && !operations.poll) fail(`${location}: ${profile.workflow} workflow requires poll`);
  if (profile.workflow === "asset-async" && !operations.prepareAsset) fail(`${location}: asset-async workflow requires prepareAsset`);
  if (profile.workflow !== "sync") {
    const states = object(profile.states, `${location}.states`);
    for (const state of ["running", "succeeded", "failed"]) array(states[state], `${location}.states.${state}`, 1).forEach((item, index) => string(item, `${location}.states.${state}[${index}]`, 120));
    const responseMap = object(profile.map?.response, `${location}.map.response`);
    if (!responseMap.taskId || !responseMap.status) fail(`${location}.map.response requires taskId and status`);
  }
  const statesIssue = profileStatesIssue(profile.states);
  if (statesIssue) fail(`${location}.${statesIssue}`);
  if (profile.advanced !== undefined) exactKeys(object(profile.advanced, `${location}.advanced`), ["request", "media", "status", "response"], `${location}.advanced`);
  if (profile.advanced?.request !== undefined) validateRequestOptions(profile, object(profile.advanced.request, `${location}.advanced.request`), `${location}.advanced.request`);
  const codeIssue = profile.advanced?.response === undefined ? undefined : businessCodeIssue(object(profile.advanced.response, `${location}.advanced.response`), `${location}.advanced.response`);
  if (codeIssue) fail(codeIssue);
  const pathsIssue = profile.advanced?.response === undefined ? undefined : responsePathsIssue(profile.advanced.response, `${location}.advanced.response`);
  if (pathsIssue) fail(pathsIssue);
  const companions = profile.advanced?.response?.companionOutputPaths;
  const ownKind = String(profile.kind).split(".")[0];
  if (companions && Object.hasOwn(companions, ownKind)) fail(`${location}.advanced.response.companionOutputPaths.${ownKind} is the result's own kind; companions are media of another kind`);
  const pollIntervalMs = profile.advanced?.status === undefined ? undefined : object(profile.advanced.status, `${location}.advanced.status`).pollIntervalMs;
  // The Cloud Executor applies the same range when it imports the Bundle and when it runs a frozen Profile.
  if (pollIntervalMs !== undefined && (!Number.isSafeInteger(pollIntervalMs) || pollIntervalMs < 1000 || pollIntervalMs > 3600000)) {
    fail(`${location}.advanced.status.pollIntervalMs must be an integer from 1000 to 3600000`);
  }
  return { ...profile, id, version, apiId: api.slice(0, separator), apiVersion: api.slice(separator + 1) };
}

// The rules are shared with the Cloud import and Executor and the App compiler through the request validator package.
function validateRequestOptions(profile, request, location) {
  if (Object.hasOwn(request, "promptTextPolicy")) fail(`${location}.promptTextPolicy is no longer supported; use promptReferenceFormat`);
  if (Object.hasOwn(request, "promptReferenceFormat")) {
    if (!isPromptReferenceFormat(request.promptReferenceFormat)) fail(`${location}.promptReferenceFormat must declare image, video and audio templates of 1-32 characters with exactly one {n} and no other braces or control characters`);
  }
  // Independent of the reference format: the Cloud Executor collapses image and video prompt whitespace unless this is false.
  const whitespaceIssue = Object.hasOwn(request, "collapsePromptWhitespace") ? collapsePromptWhitespaceIssue(request.collapsePromptWhitespace, profile.kind) : undefined;
  if (whitespaceIssue) fail(`${location}.${whitespaceIssue}`);
  const frameIssue = Object.hasOwn(request, "rewriteFramePromptReferences") ? rewriteFramePromptReferencesIssue(request.rewriteFramePromptReferences, profile.kind) : undefined;
  if (frameIssue) fail(`${location}.${frameIssue}`);
  const pollBodyProblem = pollBodyIssue(request.pollBody, `${location}.pollBody`);
  if (pollBodyProblem) fail(pollBodyProblem);
  const retryProblem = submitRetryIssue(request.submitRetry, profile.advanced?.response, `${location}.submitRetry`);
  if (retryProblem) fail(retryProblem);
  // The credential header is checked once the Profile's OpenAPI security schemes are known.
  const issue = Object.hasOwn(request, "idempotencyHeader") ? idempotencyHeaderIssue(request.idempotencyHeader, profile.workflow) : undefined;
  if (issue) fail(`${location}.${issue}`);
  if (Object.hasOwn(request, "conversationProtocol")) fail(`${location}.conversationProtocol is no longer supported; a streamed sync chat Profile speaks the conversation of its usageProtocol`);
  if (Object.hasOwn(request, "reasoningLevels")) {
    // The upstream fields of each reasoning level, merged into the conversation body Cloud builds. A level may send nothing:
    // the upstream then uses its own default, as a model that thinks by default does for its "thinking" level.
    if (!conversationProtocolOf(profile)) fail(`${location}.reasoningLevels requires a Profile that speaks a conversation: sync chat.generate, streamed, usageProtocol ${CONVERSATION_PROTOCOL_NAMES}`);
    const levels = object(request.reasoningLevels, `${location}.reasoningLevels`);
    if (!Object.keys(levels).length) fail(`${location}.reasoningLevels must map at least one level`);
    for (const [level, fields] of Object.entries(levels)) {
      if (!REASONING_LEVEL.test(level)) fail(`${location}.reasoningLevels.${level} must be 1-32 lowercase letters, digits, - or _`);
      const body = object(fields, `${location}.reasoningLevels.${level}`);
      const built = Object.keys(body).filter((field) => CONVERSATION_BODY_FIELDS.includes(field));
      if (built.length) fail(`${location}.reasoningLevels.${level} must not set ${built.join(", ")}, which Cloud builds`);
    }
  }
}

const MEDIA_KINDS = new Set(["image", "video", "audio"]);
const MEDIA_CONSTRAINT_FIELDS = [
  "formats", "minDurationMs", "maxDurationMs", "maxTotalDurationMs", "totalDurationWithinOutput", "maxTotalDurationWithOutputMs", "maxFileSizeBytes", "maxTotalFileSizeBytes",
  "minShortEdgePx", "maxShortEdgePx", "minWidthPx", "maxWidthPx", "minHeightPx", "maxHeightPx", "minPixels", "maxPixels",
  "minAspectRatio", "maxAspectRatio", "minFrameRate", "maxFrameRate",
];
if (JSON.stringify(MEDIA_CONSTRAINT_FIELDS) !== JSON.stringify([...REQUEST_VALIDATOR_MEDIA_CONSTRAINT_FIELDS])) throw new Error("Catalog media schema and request validator fields drifted");
const REFERENCE_LIMIT_INTEGER_FIELDS = [
  "minImageReferences", "maxImageReferences", "maxVideoReferences", "minAudioReferences", "maxAudioReferences", "maxTotalReferences",
  "minPromptCharacters",
];
// 0 would refuse every prompt, every image with results or every video and audio reference, so these are positive.
const REFERENCE_LIMIT_POSITIVE_INTEGER_FIELDS = ["maxPromptCharacters", "maxImagesWithResults", "maxTotalAudioVideoDurationMs"];
const REFERENCE_LIMIT_BOOLEAN_FIELDS = [
  "supportsTextToVideo", "supportsImageToVideo", "supportsStartEndFrames", "supportsImageReference",
  "supportsVideoReference", "supportsAudioReference", "requiresImageInputWithVideo",
  "requiresVisualInputWithAudio", "rejectsImageWithVideoOrAudio",
];
const REFERENCE_LIMIT_FIELDS = [
  ...REFERENCE_LIMIT_INTEGER_FIELDS,
  ...REFERENCE_LIMIT_POSITIVE_INTEGER_FIELDS,
  ...REFERENCE_LIMIT_BOOLEAN_FIELDS,
  "imageOperations",
  "videoOperations",
  "audioOperations",
  "audioSlots",
];
const NON_VALIDATION_REFERENCE_FIELDS = ["imageOperations"];
if (REQUEST_VALIDATOR_REFERENCE_LIMIT_FIELDS.some((field) => !REFERENCE_LIMIT_FIELDS.includes(field))) throw new Error("Catalog reference schema is missing a shared validator field");
if (REFERENCE_LIMIT_FIELDS.some((field) => !REQUEST_VALIDATOR_REFERENCE_LIMIT_FIELDS.includes(field) && !NON_VALIDATION_REFERENCE_FIELDS.includes(field))) throw new Error("Catalog reference schema added an unsupported request validator field");
const IMAGE_OPERATION_FIELDS = ["camera-angle", "relight", "region-edit"];
// The compiler decides how the boxes reach the model, so an unknown one could not be compiled on the canvas.
const REGION_EDIT_COMPILERS = ["canvas.semantic.region-edit.bbox.v1", "canvas.semantic.region-edit.marked-image.v1"];
const IMAGE_OPERATION_MODES = new Set(["prompt", "native"]);
// What each toolbar operation declares: an upscale whether it also rebuilds at the source's resolution; a separation the
// tracks its hold assumes and the most tracks it lands (SEED-AUDIO-002).
const TOOL_OPERATION_SETTING_FIELDS = { upscale: ["sameResolution"], depth: [], dub: [], separate: ["estimatedTracks", "maxTracks"] };

function finiteNumber(value, location, integer = false) {
  if (typeof value !== "number" || !Number.isFinite(value) || (integer && !Number.isSafeInteger(value)) || value < 0) {
    fail(`${location} must be a non-negative ${integer ? "safe integer" : "number"}`);
  }
}

function positiveNumber(value, location, integer = false) {
  if (typeof value !== "number" || !Number.isFinite(value) || (integer && !Number.isSafeInteger(value)) || value <= 0) {
    fail(`${location} must be a positive ${integer ? "safe integer" : "number"}`);
  }
}

// Text models declare their Token limits and billed categories; Cloud computes each request's output limit from them.
// They are not request parameters, so the shared request validator does not read them. minOutputTokens, which it does
// read, is listed with its fields and allowed for text models only. toolCalling marks a model checked by real calls to
// answer multi-turn messages with tool calls, so the canvas assistant may use it; its Profile must speak a conversation.
// reasoning lists the reasoning levels the model offers in a conversation, with their names and the default; its Profile
// maps each level to the upstream's own fields (advanced.request.reasoningLevels). inputTiers lists, in ascending order,
// the input length each price tier but the last goes up to, when the upstream prices a call by its input length.
const TEXT_PARAM_SCHEMA_FIELDS = ["maxTokens", "contextTokens", "tokenUsageCategories", "toolCalling", "reasoning", "inputTiers", "imageInputTokens"];
const REASONING_LEVEL = /^[a-z0-9_-]{1,32}$/;
// Body fields Cloud builds for a conversation itself; a reasoning level must not change them.
// Anthropic sends the system prompt apart from the messages.
const CONVERSATION_BODY_FIELDS = ["model", "system", "messages", "tools", "tool_choice", "stream", "stream_options", "max_tokens"];
const CONVERSATION_PROTOCOL_NAMES = CONVERSATION_PROTOCOLS.join(" or ");
// Text input is text only in the current scope, so text models cannot declare image input. The total is for an upstream
// that reports one count only, which is a video task so far (VIDEO-TOKEN-BILLING-001).
const VIDEO_TOKEN_USAGE_CATEGORIES = ["total", "totalWithVideoInput"];
const TEXT_TOKEN_USAGE_CATEGORIES = TOKEN_USAGE_CATEGORIES.filter((category) => category !== "imageInput" && !VIDEO_TOKEN_USAGE_CATEGORIES.includes(category));
// Only text upstreams report the one-hour cache write apart so far.
const IMAGE_TOKEN_USAGE_CATEGORIES = TOKEN_USAGE_CATEGORIES.filter((category) => category !== "cacheWrite1h" && !VIDEO_TOKEN_USAGE_CATEGORIES.includes(category));
// An image model billed by Token declares its categories and how the shared estimator predicts its usage; both or
// neither, since Cloud offers MILLION_TOKENS only when it can hold and settle the request.
const IMAGE_TOKEN_PARAM_SCHEMA_FIELDS = ["tokenUsageCategories", "usageEstimate"];
const VIDEO_TOKEN_PARAM_SCHEMA_FIELDS = ["tokenUsageCategories", "usageEstimate"];
// What the canvas calls an audio model's prompt, such as 要朗读的台词 or 音乐描述 (AUDIO-EMOTION-001), and the prompt it
// fills in for the customer to change, such as a separation's 分轨要求 (SEED-AUDIO-002); display only. heldSeconds: the
// seconds a model whose upstream decides the length holds before it settles by the billed seconds (SEED-AUDIO-003).
// holdBasis: what such a model holds by on default instead of those seconds (SEED-AUDIO-005, catalogHoldRule).
const AUDIO_PARAM_SCHEMA_FIELDS = ["promptLabel", "defaultPrompt", "heldSeconds", "holdBasis"];
// The usage formats Cloud reads; Token-billed models need their Profile to declare one.
const USAGE_PROTOCOLS = ["OPENAI_CHAT", "OPENAI_RESPONSES", "OPENAI_IMAGES", "ANTHROPIC", "GEMINI", "ARK_VIDEO_TASK"];

function validateTokenUsageCategories(raw, location, allowed) {
  const categories = array(raw, location, 1);
  categories.forEach((category, index) => {
    if (!allowed.includes(category)) fail(`${location}[${index}] must be one of ${allowed.join(", ")}`);
  });
  unique(categories, (category) => category, location);
  if (allowed.includes("input") && (!categories.includes("input") || !categories.includes("output"))) fail(`${location} must include input and output`);
  if (allowed.includes("total") && !categories.includes("total")) fail(`${location} must include total`);
  return categories;
}

function positiveIntegerMap(raw, location) {
  const values = object(raw, location);
  if (!Object.keys(values).length) fail(`${location} must not be empty`);
  for (const [key, value] of Object.entries(values)) if (!Number.isSafeInteger(value) || value < 1) fail(`${location}.${key} must be a positive integer`);
  return values;
}

function validateImageUsageEstimate(raw, location, categories) {
  const estimate = object(raw, location);
  exactKeys(estimate, ["prompt", "output", "referenceImage"], location);
  const prompt = object(estimate.prompt, `${location}.prompt`);
  exactKeys(prompt, ["tokenizer"], `${location}.prompt`);
  if (!PROMPT_TOKENIZERS.includes(prompt.tokenizer)) fail(`${location}.prompt.tokenizer must be one of ${PROMPT_TOKENIZERS.join(", ")}`);
  const output = object(estimate.output, `${location}.output`);
  if (!IMAGE_OUTPUT_ESTIMATE_METHODS.includes(output.method)) fail(`${location}.output.method must be one of ${IMAGE_OUTPUT_ESTIMATE_METHODS.join(", ")}`);
  if (output.method === "openai-image-grid") {
    exactKeys(output, ["method", "qualityBases"], `${location}.output`);
    positiveIntegerMap(output.qualityBases, `${location}.output.qualityBases`);
  } else {
    exactKeys(output, ["method", "tokens", "marginTokens"], `${location}.output`);
    positiveIntegerMap(output.tokens, `${location}.output.tokens`);
    if (output.marginTokens !== undefined && (!Number.isSafeInteger(output.marginTokens) || output.marginTokens < 0)) fail(`${location}.output.marginTokens must be a non-negative integer`);
  }
  if (estimate.referenceImage === undefined) return;
  const reference = object(estimate.referenceImage, `${location}.referenceImage`);
  exactKeys(reference, ["method", "category", "tokens"], `${location}.referenceImage`);
  if (!IMAGE_REFERENCE_ESTIMATE_METHODS.includes(reference.method)) fail(`${location}.referenceImage.method must be one of ${IMAGE_REFERENCE_ESTIMATE_METHODS.join(", ")}`);
  if (!["input", "imageInput"].includes(reference.category) || !categories.includes(reference.category)) fail(`${location}.referenceImage.category must be input or imageInput and declared in tokenUsageCategories`);
  if (!Number.isSafeInteger(reference.tokens) || reference.tokens < 1) fail(`${location}.referenceImage.tokens must be a positive integer`);
}

function validateVideoUsageEstimate(raw, location, schema) {
  const estimate = object(raw, location);
  exactKeys(estimate, ["method", "framesPerSecond", "extraFrames", "pixelsPerToken", "minInputVideoRatio", "pixels"], location);
  if (!VIDEO_ESTIMATE_METHODS.includes(estimate.method)) fail(`${location}.method must be one of ${VIDEO_ESTIMATE_METHODS.join(", ")}`);
  for (const field of ["framesPerSecond", "pixelsPerToken"]) if (!Number.isSafeInteger(estimate[field]) || estimate[field] < 1) fail(`${location}.${field} must be a positive integer`);
  if (!Number.isSafeInteger(estimate.extraFrames) || estimate.extraFrames < 0) fail(`${location}.extraFrames must be a non-negative integer`);
  if (estimate.minInputVideoRatio !== undefined && !/^[1-9]\d*\/[1-9]\d*$/.test(estimate.minInputVideoRatio)) fail(`${location}.minInputVideoRatio must be a fraction such as 2/3`);
  // Every resolution × aspect ratio is entered on its own (areas differ within one resolution), only for offered choices.
  const pixels = object(estimate.pixels, `${location}.pixels`);
  const qualities = Array.isArray(schema.qualities) ? schema.qualities : [];
  const ratios = offeredAspectRatios(schema);
  exactKeys(pixels, qualities, `${location}.pixels`);
  for (const [quality, sizes] of Object.entries(pixels)) {
    exactKeys(object(sizes, `${location}.pixels.${quality}`), ratios, `${location}.pixels.${quality}`);
    for (const [ratio, size] of Object.entries(sizes)) if (!/^[1-9]\d*x[1-9]\d*$/.test(size)) fail(`${location}.pixels.${quality}.${ratio} must be WIDTHxHEIGHT`);
  }
}

function validateTextParamSchema(schema, location) {
  if (!Number.isSafeInteger(schema.maxTokens) || schema.maxTokens < 1) fail(`${location}.maxTokens must be a positive integer`);
  if (!Number.isSafeInteger(schema.contextTokens) || schema.contextTokens < 1) fail(`${location}.contextTokens must be a positive integer`);
  if (schema.maxTokens > schema.contextTokens) fail(`${location}.maxTokens must not exceed contextTokens`);
  if (schema.minOutputTokens !== undefined) {
    if (!Number.isSafeInteger(schema.minOutputTokens) || schema.minOutputTokens < 1) fail(`${location}.minOutputTokens must be a positive integer`);
    if (schema.minOutputTokens > schema.maxTokens) fail(`${location}.minOutputTokens must not exceed maxTokens`);
  }
  const textCategories = validateTokenUsageCategories(schema.tokenUsageCategories, `${location}.tokenUsageCategories`, TEXT_TOKEN_USAGE_CATEGORIES);
  if (textCategories.includes("cacheWrite1h") && !textCategories.includes("cacheWrite")) fail(`${location}.tokenUsageCategories must list cacheWrite with cacheWrite1h, the 5-minute write`);
  if (schema.toolCalling !== undefined && schema.toolCalling !== true) fail(`${location}.toolCalling must be true when declared`);
  // The most input Tokens one image counts, of any size, as the provider resizes it: Cloud holds it per image of a text
  // request or an assistant call (design 9.33). Billed as input. It comes with supportsImageReference: true.
  if (schema.imageInputTokens !== undefined && (!Number.isSafeInteger(schema.imageInputTokens) || schema.imageInputTokens < 1)) fail(`${location}.imageInputTokens must be a positive integer`);
  if (schema.reasoning !== undefined) validateReasoning(object(schema.reasoning, `${location}.reasoning`), `${location}.reasoning`);
  if (schema.inputTiers !== undefined) {
    const tiers = array(schema.inputTiers, `${location}.inputTiers`, 1);
    if (tiers.some((bound) => !Number.isSafeInteger(bound) || bound < 1)) fail(`${location}.inputTiers must list positive integers`);
    if (tiers.some((bound, index) => index > 0 && bound <= tiers[index - 1])) fail(`${location}.inputTiers must ascend`);
    if (tiers.at(-1) >= schema.contextTokens) fail(`${location}.inputTiers must stay below contextTokens`);
    if (tiers.length + 1 > MAX_INPUT_TIERS) fail(`${location}.inputTiers must make at most ${MAX_INPUT_TIERS} tiers`);
  }
}

// The levels a panel offers for the model: a value it sends, a short name, an optional one-line description, and
// thinking: false on a level that does not think (used when the context leaves too little room for reasoning).
function validateReasoning(reasoning, location) {
  exactKeys(reasoning, ["default", "levels"], location);
  const levels = array(reasoning.levels, `${location}.levels`, 1);
  if (levels.length > 8) fail(`${location}.levels must list at most 8 levels`);
  levels.forEach((level, index) => {
    const at = `${location}.levels[${index}]`;
    exactKeys(object(level, at), ["value", "label", "description", "thinking"], at);
    if (typeof level.value !== "string" || !REASONING_LEVEL.test(level.value)) fail(`${at}.value must be 1-32 lowercase letters, digits, - or _`);
    if (typeof level.label !== "string" || level.label.trim().length < 1 || level.label.length > 8) fail(`${at}.label must be 1-8 characters`);
    if (level.description !== undefined && (typeof level.description !== "string" || level.description.length > 40)) fail(`${at}.description must be at most 40 characters`);
    if (level.thinking !== undefined && level.thinking !== false) fail(`${at}.thinking must be false when declared`);
  });
  unique(levels, (level) => level.value, `${location}.levels value`);
  if (!levels.some((level) => level.value === reasoning.default)) fail(`${location}.default must be one of its levels`);
}

// A Token-billed image or video model must be settleable and estimable for every choice it offers: its Profile reads a
// usage format and the shared estimate covers every choice (imageTokenEstimateIssue, videoTokenEstimateIssue).
function validateTokenBilledModel(productKey, capability, interaction, profile) {
  const protocol = profile.advanced?.response?.usageProtocol;
  if (!USAGE_PROTOCOLS.includes(protocol)) fail(`Model ${productKey} declares Token billing but Profile ${profile.id} declares no usageProtocol of ${USAGE_PROTOCOLS.join(", ")}`);
  const issue = capability === "video.generate" ? videoTokenEstimateIssue(interaction) : imageTokenEstimateIssue(interaction);
  if (issue) fail(`Model ${productKey} ${issue}`);
}

function capabilityParamSchemaFields(capability) {
  if (capability === "chat.generate") return TEXT_PARAM_SCHEMA_FIELDS;
  if (capability === "image.generate") return IMAGE_TOKEN_PARAM_SCHEMA_FIELDS;
  if (capability === "video.generate") return VIDEO_TOKEN_PARAM_SCHEMA_FIELDS;
  if (capability === "audio.generate") return AUDIO_PARAM_SCHEMA_FIELDS;
  return [];
}

function validateParamSchema(raw, location, capability) {
  const schema = object(raw, location);
  const text = capability === "chat.generate";
  const image = capability === "image.generate";
  const video = capability === "video.generate";
  exactKeys(schema, [...REQUEST_VALIDATOR_PARAM_SCHEMA_FIELDS, ...capabilityParamSchemaFields(capability)], location);
  if (schema.promptLabel !== undefined && !optionLabelAccepts(schema.promptLabel)) fail(`${location}.promptLabel must be a non-empty string of at most ${OPTION_LABEL_MAX_LENGTH} characters`);
  if (schema.defaultPrompt !== undefined && (typeof schema.defaultPrompt !== "string" || !schema.defaultPrompt.trim())) fail(`${location}.defaultPrompt must be a non-empty string`);
  if (schema.heldSeconds !== undefined) positiveNumber(schema.heldSeconds, `${location}.heldSeconds`, true);
  if (schema.holdBasis !== undefined) validateHoldBasis(schema, `${location}.holdBasis`);
  if (text) validateTextParamSchema(schema, location);
  if ((image || video) && (schema.tokenUsageCategories !== undefined || schema.usageEstimate !== undefined)) {
    if (schema.tokenUsageCategories === undefined || schema.usageEstimate === undefined) fail(`${location} must declare tokenUsageCategories and usageEstimate together`);
    const categories = validateTokenUsageCategories(schema.tokenUsageCategories, `${location}.tokenUsageCategories`, image ? IMAGE_TOKEN_USAGE_CATEGORIES : VIDEO_TOKEN_USAGE_CATEGORIES);
    if (image) validateImageUsageEstimate(schema.usageEstimate, `${location}.usageEstimate`, categories);
    else validateVideoUsageEstimate(schema.usageEstimate, `${location}.usageEstimate`, schema);
  }

  else if (schema.minOutputTokens !== undefined) fail(`${location}.minOutputTokens is only valid for chat.generate`);
  for (const field of ["aspectRatios", "qualities", "apiQualities", "backgroundModes"]) {
    if (schema[field] === undefined) continue;
    const values = array(schema[field], `${location}.${field}`, 1);
    values.forEach((value, index) => string(value, `${location}.${field}[${index}]`, 128));
    unique(values, (value) => value, field === "backgroundModes" ? `background mode for ${location}` : `${location}.${field}`);
    if (field === "aspectRatios") validateAspectRatios(values, `${location}.aspectRatios`, video);
    if (field === "qualities") {
      values.forEach((value, index) => { if (value !== value.toUpperCase()) fail(`${location}.qualities[${index}] must not contain lowercase letters`); });
    }
  }
  if (schema.backgroundModes !== undefined && schema.backgroundModes.some((mode) => mode !== "transparent")) {
    fail(`${location}.backgroundModes supports only transparent`);
  }
  if (schema.backgroundInput !== undefined) {
    if (schema.backgroundInput !== "singleAlphaImage") fail(`${location}.backgroundInput supports only singleAlphaImage`);
    if (!schema.backgroundModes?.includes("transparent")) fail(`${location}.backgroundInput requires backgroundModes to include transparent`);
  }
  // A model offers at least one result; 0 would refuse every request while the canvas still offers one (review round 2).
  if (schema.maxBatchSize !== undefined) positiveNumber(schema.maxBatchSize, `${location}.maxBatchSize`, true);
  if (schema.minBatchSize !== undefined) {
    if (!Number.isSafeInteger(schema.minBatchSize) || schema.minBatchSize < 1) fail(`${location}.minBatchSize must be a positive integer`);
    if (schema.maxBatchSize !== undefined && schema.minBatchSize > schema.maxBatchSize) fail(`${location}.minBatchSize must not exceed maxBatchSize`);
  }
  if (schema.supportsAudioGeneration !== undefined && typeof schema.supportsAudioGeneration !== "boolean") {
    fail(`${location}.supportsAudioGeneration must be a boolean`);
  }
  if (schema.durationRange !== undefined) {
    const range = validateDurationRange(schema.durationRange, `${location}.durationRange`);
    // A range without bounds offers no length (declaresDuration), so it must not look like one; rules may then name only
    // the bounds they change.
    if (range.min === undefined && range.max === undefined) fail(`${location}.durationRange must set min or max; a model that leaves the length to the upstream declares no range`);
  }
  if (schema.durations !== undefined) {
    if (!video) fail(`${location}.durations is only for video models`);
    validateDurations(schema.durations, `${location}.durations`);
    if (schema.durationRange !== undefined) fail(`${location}.durations must not be combined with durationRange`);
  }
  if (schema.rules !== undefined) {
    if (!video) fail(`${location}.rules is only for video models`);
    validateParamRules(schema, `${location}.rules`);
  }
  return schema;
}

function validateAspectRatios(values, location, video) {
  values.forEach((value, index) => {
    if (value === ADAPTIVE_ASPECT_RATIO && !video) fail(`${location}[${index}] ${ADAPTIVE_ASPECT_RATIO} is only for video models`);
    if (value !== ADAPTIVE_ASPECT_RATIO && !isAspectRatio(value)) fail(`${location}[${index}] must be WIDTH:HEIGHT with positive numbers, or ${ADAPTIVE_ASPECT_RATIO}`);
  });
}

function validateDurations(raw, location) {
  const durations = array(raw, location, 1);
  durations.forEach((value, index) => positiveNumber(value, `${location}[${index}]`, true));
  if (durations.some((value, index) => index > 0 && value <= durations[index - 1])) fail(`${location} must be ascending without repeats`);
}

// Each rule names the modes or qualities it is for and the choices it changes for them (effectiveParamSchema); every
// request it can meet must still offer a valid choice.
function validateParamRules(schema, location) {
  const rules = array(schema.rules, location, 1);
  const qualities = Array.isArray(schema.qualities) ? schema.qualities : [];
  rules.forEach((rawRule, index) => {
    const ruleLocation = `${location}[${index}]`;
    const rule = object(rawRule, ruleLocation);
    exactKeys(rule, ["when", "set"], ruleLocation);
    const when = object(rule.when, `${ruleLocation}.when`);
    exactKeys(when, ["mode", "quality"], `${ruleLocation}.when`);
    if (Object.keys(when).length === 0) fail(`${ruleLocation}.when must name a mode or a quality`);
    for (const [field, allowed] of [["mode", PARAM_RULE_MODES], ["quality", qualities]]) {
      if (when[field] === undefined) continue;
      const values = array(when[field], `${ruleLocation}.when.${field}`, 1);
      unique(values, (value) => value, `${ruleLocation}.when.${field}`);
      values.forEach((value, valueIndex) => { if (!allowed.includes(value)) fail(`${ruleLocation}.when.${field}[${valueIndex}] must be one of ${field === "mode" ? "the request modes" : "qualities"}: ${allowed.join(", ")}`); });
    }
    const set = object(rule.set, `${ruleLocation}.set`);
    exactKeys(set, PARAM_RULE_SET_FIELDS, `${ruleLocation}.set`);
    if (Object.keys(set).length === 0) fail(`${ruleLocation}.set must change ${PARAM_RULE_SET_FIELDS.join(", ")}`);
    if (set.aspectRatios !== undefined) {
      const values = array(set.aspectRatios, `${ruleLocation}.set.aspectRatios`, 1);
      unique(values, (value) => value, `${ruleLocation}.set.aspectRatios`);
      validateAspectRatios(values, `${ruleLocation}.set.aspectRatios`, true);
    }
    if (set.durationRange !== undefined && Object.keys(validateDurationRange(set.durationRange, `${ruleLocation}.set.durationRange`)).length === 0) fail(`${ruleLocation}.set.durationRange must change min, max or step`);
    if (set.durations !== undefined) validateDurations(set.durations, `${ruleLocation}.set.durations`);
    if (set.durationRange !== undefined && set.durations !== undefined) fail(`${ruleLocation}.set must not set both durationRange and durations`);
    // Pricing and request assembly read the model's own lengths, so a rule only changes lengths the model already offers.
    if ((set.durationRange !== undefined || set.durations !== undefined) && !declaresDuration(schema)) fail(`${ruleLocation}.set changes lengths, but the model offers none: give it durationRange or durations first`);
  });
  for (const { mode, quality, schema: effective } of paramSchemaVariants(schema)) {
    const range = effective.durationRange;
    if (range === undefined) continue;
    const at = [mode, quality].filter(Boolean).join(" / ");
    if (range.min === undefined && range.max === undefined) fail(`${location} leave the durationRange for ${at} without min or max`);
    if (range.min !== undefined && range.max !== undefined && range.min > range.max) fail(`${location} leave the durationRange for ${at} with min above max`);
  }
}

// Option keys are sent to the Provider through rawParams, so they must not shadow the fixed
// generation parameters or the keys Cloud reserves for execution (its image path drops the
// internal ones from rawParams, which would silently lose the option).
const RESERVED_OPTION_KEYS = new Set([
  "prompt", "negativePrompt", "seed", "aspectRatio", "quality", "apiQuality", "durationSeconds", "batchSize", "generateAudio", "background",
  "multiResultMode", "fanoutConcurrency", "sizeMap", "size", "watermark", "camera_fixed", "maxTokens", "max_tokens", "max_output_tokens",
  "systemInstruction", "generationConfig", "executionMode", "adapterProfile", "rawParams",
  "requestMode", "referenceRequestMode", "generationPath", "submitPath", "editPath", "statusPath", "taskIdJsonPath", "statusJsonPath",
  "resultJsonPath", "requestPath", "imageFieldName", "imageInputFormat", "imageFieldShape", "includeN", "countParam", "includeSize",
  "sizeParam", "includeQuality", "qualityParam", "qualityMap", "aspectRatioParam", "upstreamDefaultQuality", "upstreamModelByQuality",
  "useBaseUrlOrigin", "maxImageReferences",
]);

// Cloud looks the size up by aspect ratio and quality, and a miss would send the provider a made-up value instead of failing.
function validateSizeMapShape(raw, location) {
  const sizeMap = object(raw, location);
  for (const [ratio, rawSizes] of Object.entries(sizeMap)) {
    for (const [quality, size] of Object.entries(object(rawSizes, `${location}.${ratio}`))) {
      if (typeof size !== "string") fail(`${location}.${ratio}.${quality} must be a string`);
    }
  }
}

function validateSizeMap(raw, qualities, aspectRatios, location) {
  const sizeMap = object(raw, location);
  for (const ratio of Object.keys(sizeMap)) {
    if (!aspectRatios.includes(ratio)) fail(`${location}.${ratio} is not one of aspectRatios`);
  }
  for (const ratio of aspectRatios) {
    const sizes = object(sizeMap[ratio], `${location}.${ratio}`);
    for (const quality of Object.keys(sizes)) {
      if (!qualities.includes(quality)) fail(`${location}.${ratio}.${quality} is not one of qualities`);
    }
    for (const quality of qualities) {
      if (typeof sizes[quality] !== "string" || !sizes[quality]) fail(`${location}.${ratio}.${quality} must be a non-empty string`);
    }
  }
}

function validateOptionShapes(raw, location) {
  const options = array(raw, location, 1);
  unique(options, (option) => option?.key, `${location} key`);
  options.forEach((rawOption, index) => {
    const optionLocation = `${location}[${index}]`;
    const option = object(rawOption, optionLocation);
    exactKeys(option, REQUEST_VALIDATOR_OPTION_FIELDS, optionLocation);
    const key = string(option.key, `${optionLocation}.key`, 40);
    if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(key) || RESERVED_OPTION_KEYS.has(key)) fail(`${optionLocation}.key must be a plain identifier that is not a reserved parameter`);
    if (!optionLabelAccepts(option.label)) fail(`${optionLocation}.label must be a non-empty string of at most ${OPTION_LABEL_MAX_LENGTH} characters`);
    if (!REQUEST_VALIDATOR_OPTION_TYPES.includes(option.type)) fail(`${optionLocation}.type must be one of ${REQUEST_VALIDATOR_OPTION_TYPES.join(", ")}`);
    if (option.hint !== undefined && !hintAccepts(option.hint)) fail(`${optionLocation}.hint must be a non-empty string of at most ${HINT_MAX_LENGTH} characters`);
    if (option.type !== "text" && option.maxLength !== undefined) fail(`${optionLocation}.maxLength is only allowed for text options`);
    if (option.type !== "number" && ["min", "max", "step"].some((field) => option[field] !== undefined)) fail(`${optionLocation}.min, max and step are only allowed for number options`);
    if (option.type === "number") {
      if (option.values !== undefined) fail(`${optionLocation}.values is only allowed for enum and text options`);
      const rangeIssue = numberOptionRangeIssue(option.min, option.max, option.step);
      if (rangeIssue) fail(`${optionLocation}: ${rangeIssue}`);
      return;
    }
    if (option.type === "boolean") {
      if (option.values !== undefined) fail(`${optionLocation}.values is only allowed for enum and text options`);
      return;
    }
    // A text option takes any wording up to maxLength; its values are suggestions, so one is enough and none is allowed.
    if (option.type === "text") {
      if (!textOptionMaxLengthAccepts(option.maxLength)) fail(`${optionLocation}.maxLength must be an integer from 1 to ${TEXT_OPTION_MAX_LENGTH}`);
      if (option.values === undefined) return;
    }
    const values = array(option.values, `${optionLocation}.values`, option.type === "text" ? 1 : 2);
    values.forEach((rawValue, valueIndex) => {
      const valueLocation = `${optionLocation}.values[${valueIndex}]`;
      const entry = object(rawValue, valueLocation);
      exactKeys(entry, REQUEST_VALIDATOR_OPTION_VALUE_FIELDS, valueLocation);
      if (option.type !== "text") string(entry.value, `${valueLocation}.value`, 128);
      else if (!textOptionAccepts(entry.value, option.maxLength)) fail(`${valueLocation}.value must be non-empty text of at most maxLength characters`);
      if (!optionLabelAccepts(entry.label)) fail(`${valueLocation}.label must be a non-empty string of at most ${OPTION_LABEL_MAX_LENGTH} characters`);
    });
    unique(values, (entry) => entry.value, `${optionLocation}.values`);
  });
  return options;
}

function validateOptionDefaults(options, defaultParams, location) {
  options.forEach((option, index) => {
    const optionLocation = `${location}[${index}]`;
    if (!Object.hasOwn(defaultParams, option.key)) fail(`${optionLocation} requires defaultParams.${option.key}`);
    if (option.type === "boolean") {
      if (typeof defaultParams[option.key] !== "boolean") fail(`${optionLocation} default must be a boolean`);
      return;
    }
    if (option.type === "text") {
      if (!textOptionAccepts(defaultParams[option.key], option.maxLength)) fail(`${optionLocation} default must be non-empty text of at most maxLength characters`);
      return;
    }
    if (option.type === "number") {
      if (!numberOptionAccepts(defaultParams[option.key], option.min, option.max)) fail(`${optionLocation} default must be a number from min to max`);
      return;
    }
    if (!option.values.some((entry) => entry.value === defaultParams[option.key])) fail(`${optionLocation} default must be one of its values`);
  });
}

function validateDurationRange(raw, location) {
  const durationRange = object(raw, location);
  exactKeys(durationRange, REQUEST_VALIDATOR_DURATION_FIELDS, location);
  for (const field of ["min", "max", "step"]) {
    if (durationRange[field] !== undefined) positiveNumber(durationRange[field], `${location}.${field}`, true);
  }
  if (durationRange.min !== undefined && durationRange.max !== undefined && durationRange.min > durationRange.max) {
    fail(`${location}.min must not exceed max`);
  }
  return durationRange;
}

function validateMediaConstraints(raw, location) {
  const constraints = object(raw, location);
  for (const [kind, rawConstraint] of Object.entries(constraints)) {
    if (!MEDIA_KINDS.has(kind)) fail(`${location} contains unknown media kind: ${kind}`);
    const constraint = object(rawConstraint, `${location}.${kind}`);
    exactKeys(constraint, MEDIA_CONSTRAINT_FIELDS, `${location}.${kind}`);
    if (constraint.formats !== undefined) {
      const formats = array(constraint.formats, `${location}.${kind}.formats`, 1);
      formats.forEach((format, index) => {
        string(format, `${location}.${kind}.formats[${index}]`, 128);
        // A format the platform cannot recognize in a file would be listed but never accepted.
        if (!MEDIA_FORMATS[kind].includes(canonicalMediaFormat(format))) fail(`${location}.${kind}.formats[${index}] must be one of ${MEDIA_FORMATS[kind].join(", ")}`);
      });
      unique(formats, (format) => format, `${location}.${kind}.formats`);
    }
    if (constraint.totalDurationWithinOutput !== undefined) {
      if (kind !== "video") fail(`${location}.${kind}.totalDurationWithinOutput is only for video`);
      if (constraint.totalDurationWithinOutput !== true) fail(`${location}.${kind}.totalDurationWithinOutput must be true; omit it to turn the check off`);
    }
    if (constraint.maxTotalDurationWithOutputMs !== undefined && kind !== "video") fail(`${location}.${kind}.maxTotalDurationWithOutputMs is only for video`);
    for (const field of ["minDurationMs", "maxDurationMs", "maxTotalDurationMs", "maxTotalDurationWithOutputMs", "maxFileSizeBytes", "maxTotalFileSizeBytes", "minWidthPx", "maxWidthPx", "minHeightPx", "maxHeightPx"]) {
      if (constraint[field] !== undefined) positiveNumber(constraint[field], `${location}.${kind}.${field}`, true);
    }
    for (const field of ["minShortEdgePx", "maxShortEdgePx", "minPixels", "maxPixels"]) {
      if (constraint[field] !== undefined) positiveNumber(constraint[field], `${location}.${kind}.${field}`, true);
    }
    if (kind === "audio" && (constraint.minPixels !== undefined || constraint.maxPixels !== undefined)) fail(`${location}.audio has no pixels; minPixels and maxPixels are for image and video`);
    for (const field of ["minAspectRatio", "maxAspectRatio", "minFrameRate", "maxFrameRate"]) {
      if (constraint[field] !== undefined) positiveNumber(constraint[field], `${location}.${kind}.${field}`);
    }
    for (const [minimum, maximum] of [["minDurationMs", "maxDurationMs"], ["minWidthPx", "maxWidthPx"], ["minHeightPx", "maxHeightPx"], ["minShortEdgePx", "maxShortEdgePx"], ["minPixels", "maxPixels"], ["minAspectRatio", "maxAspectRatio"], ["minFrameRate", "maxFrameRate"]]) {
      if (constraint[minimum] !== undefined && constraint[maximum] !== undefined && constraint[minimum] > constraint[maximum]) {
        fail(`${location}.${kind}.${minimum} must not exceed ${maximum}`);
      }
    }
  }
  return constraints;
}

// A toolbar model does only its operation: one source of its kind in, one result position at the Quote, billed for the
// source's own seconds. An upscale also lists target resolutions it can compare with the source's short edge; a depth
// video and a dub keep the source's size, so they list none. A separation alone takes a prompt, its 分轨要求, which it
// fills in by default, and its Profile reads the seconds the upstream billed, since it settles by them (SEED-AUDIO-002).
function validateToolModel(productKey, capability, interaction, tool, profile) {
  const limits = interaction.referenceLimits;
  const schema = interaction.paramSchema;
  const location = `Model ${productKey} declares ${tool.sourceKind}Operations.${tool.name}`;
  if (capability !== `${tool.sourceKind}.generate`) fail(`${location} but its capability is not ${tool.sourceKind}.generate`);
  const [sourceFlag, sourceMaximum] = { video: ["supportsVideoReference", "maxVideoReferences"], audio: ["supportsAudioReference", "maxAudioReferences"] }[tool.sourceKind];
  if (limits[sourceFlag] !== true || limits[sourceMaximum] !== 1) fail(`${location}; it must accept exactly one reference ${tool.sourceKind}`);
  const otherFlags = ["supportsImageReference", "supportsVideoReference", "supportsAudioReference"].filter((field) => field !== sourceFlag);
  // It takes one source, so no rule combining sources applies; one requiring another source would refuse every request.
  for (const field of ["supportsTextToVideo", "supportsImageToVideo", "supportsStartEndFrames", "requiresImageInputWithVideo", "requiresVisualInputWithAudio", "rejectsImageWithVideoOrAudio", ...otherFlags]) {
    if (limits[field] === true) fail(`${location}; it must not set ${field}`);
  }
  const otherMaximums = ["maxImageReferences", "maxVideoReferences", "maxAudioReferences"].filter((field) => field !== sourceMaximum);
  for (const field of tool.name === "separate" ? otherMaximums : [...otherMaximums, "minPromptCharacters"]) {
    if (limits[field] !== undefined && limits[field] !== 0) fail(`${location}; ${field} must be 0`);
  }
  if (limits.audioSlots !== undefined) fail(`${location}; it must not set audioSlots, since it takes one source`);
  if (tool.name === "separate") {
    if (!(limits.minPromptCharacters >= 1)) fail(`${location}; it must set minPromptCharacters to at least 1, since the upstream refuses a separation without one`);
    if (schema.defaultPrompt === undefined) fail(`${location}; it must set paramSchema.defaultPrompt`);
    const paths = profile.advanced?.response?.billedSecondsPaths;
    // Each path is one the Executor reads: the Profile's own check (responsePathsIssue) runs first.
    if (!Array.isArray(paths) || paths.length === 0) fail(`${location} but Profile ${profile.id} declares no advanced.response.billedSecondsPaths`);
    // Its results are tracks split from the source, with no speech of their own to subtitle.
    if (profile.advanced.response.subtitlePaths !== undefined) fail(`${location} but Profile ${profile.id} declares advanced.response.subtitlePaths; a separation returns no subtitles`);
    if (profile.advanced.response.companionOutputPaths !== undefined) fail(`${location} but Profile ${profile.id} declares advanced.response.companionOutputPaths; a separation's results are its tracks`);
  }
  // The panel offers a dub's one option as its target languages, one run each.
  if (tool.name === "dub" && !(Array.isArray(schema.options) && schema.options.length === 1 && schema.options[0]?.type === "enum")) {
    fail(`${location}; it must declare exactly one option, an enum of its target languages`);
  }
  if (schema.maxBatchSize !== 1) fail(`${location}; paramSchema.maxBatchSize must be 1`);
  if (tool.name === "upscale") {
    const qualities = array(schema.qualities, `${location}: paramSchema.qualities`, 1);
    const unknown = qualities.filter((quality) => videoQualityShortEdge(quality) === undefined);
    if (unknown.length) fail(`${location}; qualities ${unknown.join(", ")} have no resolution to compare with the source`);
  } else if (schema.qualities !== undefined) {
    fail(`${location}; it must not set paramSchema.qualities, since the result's size follows the source`);
  }
  // The range's maximum is the longest source the model takes; administrators change it as model configuration.
  const range = object(schema.durationRange, `${location}: paramSchema.durationRange`);
  if (range.step !== undefined && range.step !== 1) fail(`${location}; durationRange.step must be 1, since it bills the source's own seconds`);
  // The seconds are the source's whatever the tier, so one range covers every tier.
  if (schema.rules !== undefined) fail(`${location}; it must not set paramSchema.rules`);
  // The source's length is the billed duration, so durationRange is its only limit; any length limit the request validator
  // checks on the exact length of the one source (single or total) would refuse sources the panel offers.
  const source = interaction.mediaConstraints?.[tool.sourceKind] ?? {};
  for (const field of SOURCE_LENGTH_MEDIA_FIELDS) {
    if (source[field] !== undefined) fail(`${location}; it must not set mediaConstraints.${tool.sourceKind}.${field}, since durationRange limits the source's length`);
  }
  if (limits.maxTotalAudioVideoDurationMs !== undefined) fail(`${location}; it must not set referenceLimits.maxTotalAudioVideoDurationMs, since durationRange limits the source's length`);
}

// The Catalog's default hold basis of a model that holds seconds (SEED-AUDIO-005): `referenceVideo: true` holds the
// reference videos' length on its specification with one, `charactersPerSecond` the prompt's characters over it on the
// others; each at least once, and only beside heldSeconds, which a rule holds when its basis cannot be read.
function validateHoldBasis(schema, location) {
  const basis = object(schema.holdBasis, location);
  exactKeys(basis, ["referenceVideo", "charactersPerSecond"], location);
  if (Object.keys(basis).length === 0) fail(`${location} must set referenceVideo or charactersPerSecond`);
  if (basis.referenceVideo !== undefined && basis.referenceVideo !== true) fail(`${location}.referenceVideo must be true when set`);
  if (basis.charactersPerSecond !== undefined && !charactersPerSecondAccepts(basis.charactersPerSecond)) fail(`${location}.charactersPerSecond must be above 0 and at most ${HOLD_RULE_MAX_CHARACTERS_PER_SECOND}, with one decimal at most`);
  if (schema.heldSeconds === undefined) fail(`${location} needs paramSchema.heldSeconds, which a hold rule holds when its basis cannot be read`);
}

// A generation model whose upstream decides the length and bills the seconds it made holds heldSeconds at the Quote and
// settles by the seconds its Profile reads (SEED-AUDIO-003): it names no length, makes one result a request, and its
// Profile reads the billed seconds. A Profile that reads them serves only models settled by them: a separation or this.
function validateBilledSecondsSettlement(productKey, interaction, tool, profile) {
  const held = heldSeconds(interaction.paramSchema) !== undefined;
  const reads = Array.isArray(profile.advanced?.response?.billedSecondsPaths) && profile.advanced.response.billedSecondsPaths.length > 0;
  if (!held) {
    if (reads && tool?.name !== "separate") fail(`Model ${productKey} uses Profile ${profile.id}, which reads billed seconds, so it must declare paramSchema.heldSeconds`);
    return;
  }
  const location = `Model ${productKey} declares paramSchema.heldSeconds`;
  if (tool) fail(`${location} but is a toolbar model (${tool.sourceKind}Operations.${tool.name}), which holds its source's seconds`);
  if (declaresDuration(interaction.paramSchema)) fail(`${location} but offers a length; it holds seconds only when the upstream decides the length`);
  if (interaction.paramSchema.maxBatchSize !== 1) fail(`${location}; paramSchema.maxBatchSize must be 1, since each request settles by the seconds of its one result`);
  if (!reads) fail(`${location} but Profile ${profile.id} declares no advanced.response.billedSecondsPaths`);
  // Cloud prices it by whether a request carries a reference video (pricedByReferenceVideo), not by quality.
  if (pricedByReferenceVideo(interaction) && interaction.paramSchema.qualities !== undefined) fail(`${location} and takes a video, so it is priced by reference video and must not declare qualities`);
  if (interaction.paramSchema.holdBasis?.referenceVideo === true && !pricedByReferenceVideo(interaction)) fail(`${location} and holdBasis.referenceVideo, but takes no reference video`);
}

const SOURCE_LENGTH_MEDIA_FIELDS = ["minDurationMs", "maxDurationMs", "maxTotalDurationMs", "totalDurationWithinOutput", "maxTotalDurationWithOutputMs"];

function validateReferenceLimits(raw, location) {
  const limits = object(raw, location);
  exactKeys(limits, REFERENCE_LIMIT_FIELDS, location);
  for (const field of REFERENCE_LIMIT_INTEGER_FIELDS) {
    if (limits[field] !== undefined) finiteNumber(limits[field], `${location}.${field}`, true);
  }
  for (const field of REFERENCE_LIMIT_POSITIVE_INTEGER_FIELDS) {
    if (limits[field] !== undefined) positiveNumber(limits[field], `${location}.${field}`, true);
  }
  for (const field of REFERENCE_LIMIT_BOOLEAN_FIELDS) {
    if (limits[field] !== undefined && typeof limits[field] !== "boolean") fail(`${location}.${field} must be a boolean`);
  }
  if (limits.imageOperations !== undefined) {
    const operations = object(limits.imageOperations, `${location}.imageOperations`);
    exactKeys(operations, IMAGE_OPERATION_FIELDS, `${location}.imageOperations`);
    for (const [operation, rawConfiguration] of Object.entries(operations)) {
      const configuration = object(rawConfiguration, `${location}.imageOperations.${operation}`);
      exactKeys(configuration, ["mode", "compiler"], `${location}.imageOperations.${operation}`);
      if (!IMAGE_OPERATION_MODES.has(configuration.mode)) fail(`${location}.imageOperations.${operation}.mode must be prompt or native`);
      if (configuration.mode === "prompt" || configuration.compiler !== undefined) {
        identifier(configuration.compiler, `${location}.imageOperations.${operation}.compiler`, 160);
      }
      if (operation === "region-edit" && (configuration.mode !== "prompt" || !REGION_EDIT_COMPILERS.includes(configuration.compiler))) {
        fail(`${location}.imageOperations.region-edit must use mode prompt and a compiler of ${REGION_EDIT_COMPILERS.join(", ")}`);
      }
    }
  }
  const declaredTools = [];
  for (const [sourceKind, names] of Object.entries(TOOL_OPERATIONS)) {
    const field = `${sourceKind}Operations`;
    if (limits[field] === undefined) continue;
    const operations = object(limits[field], `${location}.${field}`);
    exactKeys(operations, names, `${location}.${field}`);
    for (const [name, raw] of Object.entries(operations)) {
      const settings = object(raw, `${location}.${field}.${name}`);
      exactKeys(settings, TOOL_OPERATION_SETTING_FIELDS[name], `${location}.${field}.${name}`);
      if (name === "upscale" && typeof settings.sameResolution !== "boolean") fail(`${location}.${field}.upscale.sameResolution must be a boolean`);
      if (name === "separate") {
        positiveNumber(settings.estimatedTracks, `${location}.${field}.separate.estimatedTracks`, true);
        positiveNumber(settings.maxTracks, `${location}.${field}.separate.maxTracks`, true);
        if (settings.estimatedTracks > settings.maxTracks) fail(`${location}.${field}.separate.estimatedTracks must not exceed maxTracks`);
      }
      declaredTools.push(`${field}.${name}`);
    }
  }
  // The toolbar offers a model for one operation, and its result node shows which one ran.
  if (declaredTools.length > 1) fail(`${location} must declare only one toolbar operation, not ${declaredTools.join(" and ")}`);
  if (limits.minPromptCharacters !== undefined && limits.maxPromptCharacters !== undefined && limits.minPromptCharacters > limits.maxPromptCharacters) {
    fail(`${location}.minPromptCharacters must not exceed maxPromptCharacters`);
  }
  // Audio slots name what each reference audio is for, in order (AUDIO-EMOTION-001).
  const slotsIssue = audioSlotsIssue(limits);
  if (slotsIssue) fail(`${location}.${slotsIssue.message}`);
  // A model that refuses audio cannot ask for some: every request would fail its count or its combination. Images differ:
  // an image-to-video or first-last-frame model needs images without supportsImageReference.
  if ((limits.minAudioReferences ?? 0) > 0 && limits.supportsAudioReference === false) {
    fail(`${location}.minAudioReferences needs supportsAudioReference`);
  }
  for (const kind of ["Image", "Audio"]) {
    if (limits[`min${kind}References`] !== undefined && limits[`max${kind}References`] !== undefined && limits[`min${kind}References`] > limits[`max${kind}References`]) {
      fail(`${location}.min${kind}References must not exceed max${kind}References`);
    }
  }
  return limits;
}

/**
 * Cloud fills `{model}` with the upstream model ID. A query operation (poll, pollAsset) has exactly one other placeholder,
 * whatever its name, which takes the ID the Provider returned; submit and prepare operations have none. A poll path may
 * instead have none when the Profile sends the task ID in the query string (`advanced.request.pollQuery`, such as `?id=`)
 * or in the query body (`advanced.request.pollBody`, such as RunningHub's `{ "taskId": … }`, DEPTH-VIDEO-001).
 * Mirrors Cloud's bundle import check, so a path Cloud cannot fill is rejected here instead of after a customer submits.
 */
/** Why an operation's path cannot serve its role, or null; the Catalog check, the Cloud import and the Executor share it. */
export function operationPathIssue(endpoint, role, taskIdOutsidePath = false) {
  const names = [...endpoint.matchAll(/\{([^}]+)\}/g)].map((match) => match[1]).filter((name) => name !== "model");
  if (role === "poll" || role === "pollAsset") {
    if (names.length === 1 || (role === "poll" && taskIdOutsidePath && names.length === 0)) return null;
    return role === "poll"
      ? `poll path must have exactly one placeholder besides {model}, or none when the Profile sends the task ID in advanced.request.pollQuery or pollBody; found ${names.length}: ${endpoint}`
      : `${role} path must have exactly one placeholder besides {model}, found ${names.length}: ${endpoint}`;
  }
  return names.length === 0 ? null : `${role} path must have no placeholder besides {model}, found {${names.join("}, {")}}: ${endpoint}`;
}

const MODEL_FIELDS = ["productKey", "displayName", "description", "capability", "release", "sourceKind"];

/**
 * The structure of one model definition: every field holds the kind of value the Catalog defines and every limit is
 * well formed. It leaves out what only a finished model needs (a valid product key and name, a Channel that exists, a
 * size for every aspect ratio and quality, defaults within the limits), so an admin form can take a model that is still
 * being written and mark what is missing. validateCatalogDefinitions runs it on every model first.
 */
/**
 * The longest note on how to write a model's prompt. An Agent reads it before writing one for the model (design 9.17
 * 1a): the model's own rules, such as which parameters the canvas adds to the prompt, so a skill never repeats them.
 */
export const PROMPT_GUIDE_MAX_CHARACTERS = 500;

function validateModelShape(raw, location) {
  const value = object(raw, location);
  exactKeys(value, MODEL_FIELDS, location);
  const name = typeof value.productKey === "string" && value.productKey.trim() ? `Model ${value.productKey}` : location;
  for (const field of ["productKey", "displayName", "description"]) {
    if (value[field] !== undefined && typeof value[field] !== "string") fail(`${name}.${field} must be a string`);
  }
  if (!CAPABILITIES.has(value.capability)) fail(`${name} has unsupported capability`);
  if (value.sourceKind !== undefined && !SOURCE_KINDS.has(value.sourceKind)) fail(`${name} has invalid sourceKind`);
  const release = object(value.release, `${name}.release`);
  exactKeys(release, ["channelId", "execution", "publicInteraction"], `${name}.release`);
  if (typeof release.channelId !== "string") fail(`${name}.release.channelId must be a string`);
  const execution = object(release.execution, `${name}.release.execution`);
  exactKeys(execution, ["providerModel", "inputStorage"], `${name}.release.execution`);
  // The task-media storage that holds this model's inputs, by its name in each environment's runtime management; omitted means
  // the default storage. Whether the storage exists is checked by Cloud, which knows the environment.
  if (execution.inputStorage !== undefined && (typeof execution.inputStorage !== "string" || !/^[a-z][a-z0-9-]{0,63}$/.test(execution.inputStorage))) fail(`${name}.release.execution.inputStorage must be a storage name of lowercase letters, digits and hyphens`);
  const providerModel = object(execution.providerModel, `${name}.release.execution.providerModel`);
  if (Object.hasOwn(providerModel, "modelId")) {
    exactKeys(providerModel, ["modelId"], `${name}.release.execution.providerModel`);
    if (typeof providerModel.modelId !== "string") fail(`${name}.release.execution.providerModel.modelId must be a string`);
  } else {
    exactKeys(providerModel, ["defaultQuality", "modelIdByQuality"], `${name}.release.execution.providerModel`);
    if (providerModel.defaultQuality !== undefined && typeof providerModel.defaultQuality !== "string") fail(`${name}.release.execution.providerModel.defaultQuality must be a string`);
    for (const [quality, id] of Object.entries(object(providerModel.modelIdByQuality, `${name}.modelIdByQuality`))) {
      if (typeof id !== "string") fail(`${name}.modelIdByQuality.${quality} must be a string`);
    }
  }
  const interaction = object(release.publicInteraction, `${name}.release.publicInteraction`);
  exactKeys(interaction, ["defaultParams", "paramSchema", "referenceLimits", "mediaConstraints", "promptGuide"], `${name}.release.publicInteraction`);
  if (interaction.promptGuide !== undefined && (typeof interaction.promptGuide !== "string" || !interaction.promptGuide.trim() || interaction.promptGuide !== interaction.promptGuide.trim() || interaction.promptGuide.length > PROMPT_GUIDE_MAX_CHARACTERS)) {
    fail(`${name}.release.publicInteraction.promptGuide must be text of 1 to ${PROMPT_GUIDE_MAX_CHARACTERS} characters without surrounding spaces`);
  }
  const defaultParams = object(interaction.defaultParams, `${name}.publicInteraction.defaultParams`);
  const paramSchema = validateParamSchema(interaction.paramSchema, `${name}.publicInteraction.paramSchema`, value.capability);
  if (defaultParams.sizeMap !== undefined) validateSizeMapShape(defaultParams.sizeMap, `${name}.publicInteraction.defaultParams.sizeMap`);
  validateReferenceLimits(interaction.referenceLimits, `${name}.publicInteraction.referenceLimits`);
  const slotsIssue = audioSlotsIssue(interaction.referenceLimits, value.capability);
  if (slotsIssue) fail(`${name}.publicInteraction.referenceLimits.${slotsIssue.message}`);
  const promptMinimum = promptMinimumIssue(interaction.referenceLimits, `${name}.publicInteraction.referenceLimits`);
  if (promptMinimum) fail(promptMinimum);
  if (paramSchema.options !== undefined) validateOptionShapes(paramSchema.options, `${name}.publicInteraction.paramSchema.options`);
  if (interaction.mediaConstraints !== undefined) validateMediaConstraints(interaction.mediaConstraints, `${name}.publicInteraction.mediaConstraints`);
  for (const [section, sectionValue] of Object.entries(interaction)) {
    if (section === "promptGuide") continue;
    const data = object(sectionValue, `${name}.publicInteraction.${section}`);
    for (const forbidden of ["billingUnit", "billing_unit", "tokenRates", "token_rates"]) if (Object.hasOwn(data, forbidden)) fail(`${name} contains commercial pricing field ${forbidden}`);
  }
  return value;
}

/**
 * The first problem of a model's `mediaConstraints`, or undefined. Cloud checks imported and stored models with it, so the
 * media rules live only here (GENERATION-FEEDBACK-001).
 */
export function mediaConstraintsIssue(value, location = "mediaConstraints") {
  try {
    validateMediaConstraints(value, location);
    return undefined;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

/**
 * Why a model's reference limits leave the prompt minimum unstated, or undefined. Every model declares it: 1 or more when
 * the upstream needs a prompt, 0 when it takes none. A contract no longer carries it, so an unstated minimum would let an
 * empty prompt reach the upstream (CATALOG-MODEL-LIMITS-001); the canvas reads it through promptRequired.
 */
export function promptMinimumIssue(referenceLimits, location = "referenceLimits") {
  if (referenceLimits && typeof referenceLimits === "object" && referenceLimits.minPromptCharacters !== undefined) return undefined;
  return `${location}.minPromptCharacters is required: 1 or more when the upstream needs a prompt, 0 when it takes none`;
}

/**
 * The first problem of a model's `referenceLimits`, or undefined. Cloud checks imported models with it, so the reference
 * limit rules live only here (MEDIA-PIXEL-AV-LIMITS-001).
 */
export function referenceLimitsIssue(value, location = "referenceLimits") {
  try {
    validateReferenceLimits(value, location);
    return undefined;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

/**
 * Why the query operation cannot carry a Profile's pollBody, or undefined: it needs a method with a body and a JSON
 * request body in its contract, or every query of an accepted task would fail before it is sent.
 */
export function pollBodyOperationIssue(document, operationId) {
  const found = operationById(document, operationId);
  if (!found) return undefined;
  const where = `query operation ${operationId} (${found.method.toUpperCase()} ${found.endpoint})`;
  if (found.method.toLowerCase() === "get") return `${where} cannot send pollBody; use a method with a body`;
  return found.requestBody?.content?.["application/json"] ? undefined : `${where} declares no application/json request body for pollBody`;
}

/** An operation of an OpenAPI document by its operationId, with its request body's local $ref followed. */
function operationById(document, operationId) {
  for (const [endpoint, pathItem] of Object.entries(document?.paths ?? {})) {
    for (const [method, operation] of Object.entries(pathItem ?? {})) {
      if (!HTTP_METHODS.has(method.toLowerCase()) || operation?.operationId !== operationId) continue;
      return { endpoint, method, operation, pathParameters: pathItem.parameters, requestBody: resolveLocal(document, operation.requestBody) };
    }
  }
  return undefined;
}

/**
 * Every template of a Profile, with the operation role whose request it builds and whether it is that request's body. The
 * Cloud template checks and profileCredentialIssue read this one list.
 */
export function profileTemplateLocations(profile) {
  const request = profile?.advanced?.request ?? {};
  const media = profile?.advanced?.media ?? {};
  return [
    { template: request.body, path: "/advanced/request/body", role: "submit", body: true },
    { template: request.bodyWithImages, path: "/advanced/request/bodyWithImages", role: "submitWithImages", body: true },
    { template: request.query, path: "/advanced/request/query", role: "submit", body: false },
    { template: request.pollQuery, path: "/advanced/request/pollQuery", role: "poll", body: false },
    { template: request.pollBody, path: "/advanced/request/pollBody", role: "poll", body: true },
    ...["image", "video", "audio"].map((kind) => ({ template: media[kind]?.prepare?.body, path: `/advanced/media/${kind}/prepare/body`, role: "prepareAsset", body: true })),
  ].filter((location) => location.template !== undefined);
}

/**
 * Why a Profile cannot send the key its contract takes in a request body field, or undefined. The Executor fills the field
 * from the Profile's security scheme, so the Profile needs one, and a body template that writes the field would fail every
 * task after its Quote. A body built by a template expression names no fields here; the Executor refuses it before
 * sending, as the request preview does.
 */
export function profileCredentialIssue(document, profile) {
  const resolve = (value) => resolveLocal(document, value);
  const fieldOf = (role) => {
    const operationId = profile?.operations?.[role];
    return operationId === undefined ? undefined : credentialBodyField(operationById(document, operationId)?.requestBody?.content?.["application/json"]?.schema, resolve).field;
  };
  for (const role of Object.keys(profile?.operations ?? {})) {
    const field = fieldOf(role);
    if (field !== undefined && !profile.securityScheme) return `operation ${profile.operations[role]} takes the key in body field ${field}, so the Profile needs a securityScheme`;
  }
  for (const { template, path, role, body } of profileTemplateLocations(profile)) {
    const field = body && template && typeof template === "object" ? fieldOf(role) : undefined;
    if (field !== undefined && Object.hasOwn(template, field)) return `${path.slice(1).replaceAll("/", ".")} writes the credential field ${field} of operation ${profile.operations[role]}; the Executor fills it`;
  }
  return undefined;
}

const MEDIA_REFS = ["media.images", "media.videos", "media.audios"];

function templateRefs(template, found = new Set()) {
  if (Array.isArray(template)) for (const item of template) templateRefs(item, found);
  else if (template && typeof template === "object") {
    if (typeof template.$ref === "string") found.add(template.$ref);
    for (const value of Object.values(template)) templateRefs(value, found);
  }
  return found;
}

/**
 * The reference materials a field's template lists, by their template names: the field is the materials themselves, a
 * $map over them, a function of such lists (omitEmpty, concat …) or a choice between them ($if, $default). A literal
 * array is a fixed structure, such as one message whose parts list the materials, so its own length is not a count.
 */
function listedMedia(template, found = new Set()) {
  if (!template || typeof template !== "object" || Array.isArray(template)) return found;
  if (MEDIA_REFS.includes(template.$ref)) found.add(template.$ref);
  if (template.$map && typeof template.$map === "object") for (const ref of templateRefs(template.$map.from)) if (MEDIA_REFS.includes(ref)) found.add(ref);
  if (typeof template.$call === "string") for (const argument of Array.isArray(template.args) ? template.args : []) listedMedia(argument, found);
  if ("$if" in template) for (const branch of [template.then, template.else]) listedMedia(branch, found);
  for (const member of Array.isArray(template.$default) ? template.$default : []) listedMedia(member, found);
  return found;
}

const MEDIA_ROLE_READERS = ["mediaUrlByRole", "mediaUrlsByRole", "mediaItemsByRole"];

// How a template reads its audios: by the literal roles it names, or as a whole (the list itself, a position in it, or a
// role it computes), which may send any audio.
function audioReads(template, reads = { roles: new Set(), whole: false }) {
  if (Array.isArray(template)) {
    for (const item of template) audioReads(item, reads);
    return reads;
  }
  if (!template || typeof template !== "object") return reads;
  if (MEDIA_ROLE_READERS.includes(template.$call) && Array.isArray(template.args) && template.args[0]?.$ref === "media.audios") {
    if (typeof template.args[1] === "string") reads.roles.add(template.args[1]);
    else reads.whole = true;
    for (const argument of template.args.slice(1)) audioReads(argument, reads);
    return reads;
  }
  if (template.$ref === "media.audios" || (typeof template.$ref === "string" && template.$ref.startsWith("media.audios."))) reads.whole = true;
  for (const value of Object.values(template)) audioReads(value, reads);
  return reads;
}

/**
 * Why a model's Profile cannot send a material kind the model declares it takes, or undefined. The Quote passes such a
 * request; without a delivery the Executor fails it after the Quote (MEDIA_DELIVERY_UNCONFIGURED, as a text model with
 * eleven images did in PROD 2026-12-07), and a submit request that names no such materials drops them while the prompt
 * still refers to them (TEXT-IMAGE-INPUT-001). Catalog check, Cloud import and admin publish share it.
 */
export function modelMediaDeliveryIssue(capability, referenceLimits, profile) {
  const request = profile?.advanced?.request ?? {};
  const sent = [...templateRefs([request.body, request.bodyWithImages, request.query])];
  for (const kind of ["image", "video", "audio"].filter((entry) => modelTakesMedia(capability, referenceLimits, entry))) {
    if (!profile?.advanced?.media?.[kind]?.delivery) return `takes ${kind} references, but its Profile ${profile?.id}@${profile?.version} declares no advanced.media.${kind}.delivery`;
    if (!sent.some((ref) => ref === `media.${kind}s` || ref.startsWith(`media.${kind}s.`))) return `takes ${kind} references, but the submit request of its Profile ${profile?.id}@${profile?.version} sends no media.${kind}s`;
  }
  // Each audio carries its slot's role (AUDIO-EMOTION-001). A Profile that reads audios only by literal roles and misses
  // one drops that audio after the Quote; one that also reads them as a whole may send every audio.
  const reads = audioReads([request.body, request.bodyWithImages, request.query]);
  const roleMap = profile?.advanced?.media?.roleMap;
  const unread = reads.whole || reads.roles.size === 0 ? undefined : audioSlotsOf(referenceLimits).find((slot) => !reads.roles.has(mappedMediaRole(roleMap, slot.role)));
  if (unread) return `declares the audio slot ${unread.role}, but the submit request of its Profile ${profile?.id}@${profile?.version} reads no audio with that role`;
  return undefined;
}

// The items concat always writes from its literal arrays, such as the text part beside the images: a minItems these meet
// bounds the structure, not the number of materials.
function concatLiteralItems(template) {
  if (template?.$call !== "concat" || !Array.isArray(template.args)) return 0;
  return template.args.reduce((count, argument) => count + (Array.isArray(argument) ? argument.length : 0), 0);
}

// Whether a field sends a choice, as it is or through a function that keeps it, such as lowercase. The condition of an $if
// only reads it, and orientationForRatio turns every ratio into one of the two words of its own, so a contract may list
// what those build.
function sendsChoice(template, ref) {
  if (!template || typeof template !== "object" || template.$call === "orientationForRatio") return false;
  return template.$ref === ref || Object.entries(template).some(([key, value]) => key !== "$if" && sendsChoice(value, ref));
}
const sentChoices = (template, ref) => (sendsChoice(template, ref) ? [ref] : []);

// Stands for the size an image model's sizeMap gives, which the Executor writes and no template names.
const IMAGE_SIZE = "image size";

// A request value whose limits each model declares, the contract keywords that would limit it again, and the model
// field that holds the limit. Models sharing a contract take different lengths, counts and prompt sizes, so a limit in
// the contract refuses a model that declares more before sending (PROD 2026-12-10: 45 s against a shared 30 s maximum).
const MODEL_LIMITED_VALUES = [
  { values: (template) => [...templateRefs(template)].filter((ref) => ref === "request.durationSeconds"), keywords: ["minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "multipleOf", "enum", "const"], modelField: "paramSchema.durationRange or paramSchema.durations" },
  { values: (template) => [...listedMedia(template)], keywords: ["minItems", "maxItems", "minContains", "maxContains"], modelField: "referenceLimits", fixedItems: concatLiteralItems },
  { values: (template) => [...templateRefs(template)].filter((ref) => ref === "request.prompt"), keywords: ["minLength", "maxLength"], modelField: "referenceLimits.minPromptCharacters and maxPromptCharacters" },
  { values: (template) => [...templateRefs(template)].filter((ref) => ref === "model.upstreamId"), keywords: ["enum", "const"], modelField: "release.execution.providerModel" },
  { values: (template) => sentChoices(template, "request.quality"), keywords: ["enum", "const"], modelField: "paramSchema.qualities" },
  { values: (template) => sentChoices(template, "request.aspectRatio"), keywords: ["enum", "const"], modelField: "paramSchema.aspectRatios" },
  { values: (template) => sentChoices(template, IMAGE_SIZE), keywords: ["enum", "const"], modelField: "defaultParams.sizeMap" },
];

const isTemplateExpression = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value) && Object.keys(value).some((key) => key.startsWith("$"));

/**
 * The schemas that may apply to a value at one place of a contract: the schema itself with the keywords beside its $ref
 * (OpenAPI 3.1 applies both), the $ref chain, the members of allOf, oneOf and anyOf, and the conditional then, else and
 * dependentSchemas. A limit in any of them is refused, even in a branch another value would take: a contract does not
 * describe these values at all. A cycle is read once.
 */
function schemaParts(document, schema, parts = [], seen = new Set()) {
  if (!schema || typeof schema !== "object" || seen.has(schema)) return parts;
  seen.add(schema);
  const { $ref, ...siblings } = schema;
  if (typeof $ref === "string") {
    if (Object.keys(siblings).length) parts.push(siblings);
    schemaParts(document, localReference(document, $ref), parts, seen);
  } else parts.push(schema);
  const conditional = [schema.then, schema.else, ...Object.values(schema.dependentSchemas ?? {})];
  for (const member of [...["allOf", "oneOf", "anyOf"].flatMap((key) => (Array.isArray(schema[key]) ? schema[key] : [])), ...conditional]) schemaParts(document, member, parts, seen);
  return parts;
}

// A pattern the contract cannot compile is read as matching, so its schema is still checked.
const patternMatches = (pattern, name) => {
  try {
    return new RegExp(pattern, "u").test(name);
  } catch {
    return true;
  }
};

// A closed tuple (prefixItems with items: false) bounds the number of items as maxItems does.
const closedTupleKeyword = (part) => (Array.isArray(part.prefixItems) && part.items === false ? "prefixItems with items: false" : undefined);

// A value at one place must satisfy every part that describes it, so the schemas of all parts are read together.
const allSchemas = (schemas) => (schemas.length > 1 ? { allOf: schemas } : schemas[0]);

// A named property, the patternProperties it matches, or else additionalProperties: the schemas Ajv applies to it.
function propertySchema(document, parts, name) {
  return allSchemas(parts.flatMap((part) => {
    const named = [resolveLocal(document, part.properties)?.[name], ...Object.entries(part.patternProperties ?? {}).filter(([pattern]) => patternMatches(pattern, name)).map(([, entry]) => entry)].filter((entry) => entry && typeof entry === "object");
    return named.length ? named : [part.additionalProperties];
  }).filter((entry) => entry && typeof entry === "object"));
}

const itemSchema = (parts, index) => allSchemas(parts.map((part) => (index !== undefined && Array.isArray(part.prefixItems) ? part.prefixItems[index] : undefined) ?? part.items).filter((entry) => entry && typeof entry === "object"));

// The submit and image submit templates of a Profile with the operation each builds: a body for its own operation, the
// query for both, as the Executor sends it with the image operation too.
function submitTemplates(document, profile) {
  const found = [];
  for (const { template, role, body } of profileTemplateLocations(profile)) {
    if (!["submit", "submitWithImages"].includes(role) || !template || typeof template !== "object") continue;
    for (const operationRole of body ? [role] : ["submit", "submitWithImages"]) {
      const operationId = profile.operations?.[operationRole];
      const operation = operationId === undefined ? undefined : operationById(document, operationId);
      if (operation) found.push({ template, body, operation, where: `operation ${operationId} (${operation.method.toUpperCase()} ${operation.endpoint})` });
    }
  }
  return found;
}

// The query parameters of an operation: its own replace a path-level one of the same name.
const queryParameters = (document, operation) => [...(operation.operation.parameters ?? []), ...(operation.pathParameters ?? [])].map((parameter) => resolveLocal(document, parameter)).filter((parameter) => parameter?.in === "query");

/**
 * Why a submit request field limits a value each model declares, or undefined: its contract schema must not bound the
 * duration, the number of reference materials or the prompt length, nor list upstream model IDs, qualities or aspect
 * ratios, because the model's own declaration is the one limit and the request validator applies it before the Quote.
 * Follows the submit body and query templates by the shape of the value they build: object fields, literal array items,
 * every $merge and $default member, both $if branches, $map items and the literal arrays concat joins. Of a member that
 * only reads a value, $ref request.rawParams alone has fields known here: those the Profile's parameterPolicy names.
 */
export function modelLimitedFieldIssue(document, profile) {
  // The Executor writes an image model's size and aspect ratio into rawParams under the names the policy gives. The
  // quality it writes may be a render tier (low, medium, high) and is not read here.
  const { sizeParam, aspectRatioParam } = profile.advanced?.request?.parameterPolicy ?? {};
  const rawParams = { ...(sizeParam ? { [sizeParam]: { $ref: IMAGE_SIZE } } : {}), ...(aspectRatioParam ? { [aspectRatioParam]: { $ref: "request.aspectRatio" } } : {}) };
  // A field may read one of them by name, inside a function too: it is read as what the Executor writes there.
  const withRawParamSources = (template) => {
    if (!template || typeof template !== "object") return template;
    if (Array.isArray(template)) return template.map(withRawParamSources);
    const source = typeof template.$ref === "string" && template.$ref.startsWith("request.rawParams.") ? rawParams[template.$ref.slice("request.rawParams.".length)] : undefined;
    return source ?? Object.fromEntries(Object.entries(template).map(([key, value]) => [key, withRawParamSources(value)]));
  };
  const fieldIssue = (template, parts, where) => {
    for (const { values, keywords, modelField, fixedItems } of MODEL_LIMITED_VALUES) {
      const limited = values(template);
      if (!limited.length) continue;
      const fixed = fixedItems?.(template) ?? 0;
      const limits = (part, name) => Object.hasOwn(part, name) && !(name === "minItems" && Number(part.minItems) <= fixed);
      const keyword = keywords.find((name) => parts.some((part) => limits(part, name))) ?? (keywords.includes("maxItems") ? parts.map(closedTupleKeyword).find(Boolean) : undefined);
      if (keyword) return `${where} limits ${limited.join(", ")} with ${keyword}; remove it, the model's ${modelField} sets the limit`;
    }
    return undefined;
  };
  const walk = (template, schema, where) => {
    if (!template || typeof template !== "object" || schema === undefined) return undefined;
    const parts = schemaParts(document, schema);
    if (Array.isArray(template)) {
      for (const [index, child] of template.entries()) {
        const issue = walk(child, itemSchema(parts, index), `${where}[${index}]`);
        if (issue) return issue;
      }
      return undefined;
    }
    if (!isTemplateExpression(template)) {
      for (const [name, child] of Object.entries(template)) {
        const issue = walk(child, propertySchema(document, parts, name), `${where}.${name}`);
        if (issue) return issue;
      }
      return undefined;
    }
    if (template.$ref === "request.rawParams") return walk(rawParams, schema, where);
    // Each member of $merge and $default, and each $if branch, builds the value at this same place.
    const alternatives = [...(Array.isArray(template.$merge) ? template.$merge : []), ...(Array.isArray(template.$default) ? template.$default : []), ...("$if" in template ? [template.then, template.else] : [])];
    for (const alternative of alternatives) {
      const issue = walk(alternative, schema, where);
      if (issue) return issue;
    }
    if (alternatives.length || "$omit" in template) return undefined;
    const issue = fieldIssue(template, parts, where);
    if (issue) return issue;
    if (template.$map && typeof template.$map === "object") return walk(template.$map.template, itemSchema(parts), `${where}[]`);
    // omitEmpty and coalesce return their arguments as they are, so each argument builds the value at this place.
    if (template.$call === "omitEmpty" || template.$call === "coalesce") {
      for (const argument of Array.isArray(template.args) ? template.args : []) {
        const argumentIssue = walk(argument, schema, where);
        if (argumentIssue) return argumentIssue;
      }
      return undefined;
    }
    if (template.$call !== "concat") return undefined;
    // Each argument is a part of the list, so the list's own count was read above; only the items it adds are read.
    for (const argument of Array.isArray(template.args) ? template.args : []) {
      const issue = walkItems(argument, itemSchema(parts), `${where}[]`);
      if (issue) return issue;
    }
    return undefined;
  };
  // The items a list template contributes: literal elements, $map items, and those of every list that passes through.
  const walkItems = (list, schema, where) => {
    if (Array.isArray(list)) {
      for (const child of list) {
        const issue = walk(child, schema, where);
        if (issue) return issue;
      }
      return undefined;
    }
    if (!list || typeof list !== "object") return undefined;
    if (list.$map && typeof list.$map === "object") return walk(list.$map.template, schema, where);
    const passed = [...(["concat", "omitEmpty", "coalesce"].includes(list.$call) && Array.isArray(list.args) ? list.args : []), ...(Array.isArray(list.$default) ? list.$default : []), ...("$if" in list ? [list.then, list.else] : [])];
    for (const member of passed) {
      const issue = walkItems(member, schema, where);
      if (issue) return issue;
    }
    return undefined;
  };
  for (const { template: written, body, operation, where } of submitTemplates(document, profile)) {
    const template = withRawParamSources(written);
    if (body) {
      for (const media of Object.values(operation.requestBody?.content ?? {})) {
        const issue = walk(template, media?.schema, `${where} body`);
        if (issue) return issue;
      }
      continue;
    }
    // A parameter may describe its value by content instead of schema.
    const parameters = queryParameters(document, operation);
    for (const [name, value] of Object.entries(template)) {
      const parameter = parameters.find((entry) => entry.name === name);
      const issue = walk(value, parameter?.schema ?? Object.values(parameter?.content ?? {})[0]?.schema, `${where} query parameter ${name}`);
      if (issue) return issue;
    }
  }
  return undefined;
}

// Functions that build nothing from an absent argument (the template language): lowercase, uppercase and trim return it
// as it is, omitEmpty leaves the field out.
const ABSENT_PRESERVING_FUNCTIONS = new Set(["lowercase", "uppercase", "trim", "omitEmpty"]);

// $default and coalesce skip an empty member, so a literal "" or null fallback builds nothing either.
const absentMember = (member) => member === "" || member === null || absentWithoutAspectRatio(member);

/**
 * Whether a field template surely builds nothing when the request carries no aspect ratio: the reference itself, a
 * function that builds nothing from an absent argument, a $default or coalesce every member of which is absent or an
 * empty literal, or a $if whose taken branch is: its else when the condition itself is absent without the ratio, else both
 * branches. Any other expression is read as present: this check cannot tell.
 */
function absentWithoutAspectRatio(template) {
  if (!template || typeof template !== "object" || Array.isArray(template)) return false;
  if (template.$ref === "request.aspectRatio") return true;
  if (ABSENT_PRESERVING_FUNCTIONS.has(template.$call)) return absentWithoutAspectRatio(template.args?.[0]);
  if (template.$call === "coalesce") return Array.isArray(template.args) && template.args.every(absentMember);
  if (Array.isArray(template.$default)) return template.$default.every(absentMember);
  if ("$if" in template) return absentWithoutAspectRatio(template.$if) ? absentWithoutAspectRatio(template.else) : absentWithoutAspectRatio(template.then) && absentWithoutAspectRatio(template.else);
  return false;
}

/**
 * Whether a schema surely requires a property: it, its $ref chain or an allOf member lists it, or every oneOf or anyOf
 * member does. A conditional (then, else, dependentSchemas) may not apply, so it does not count. This holds for the
 * schema given: a nested object's schema is built from every part that may describe it (schemaParts), conditional ones
 * included, so a requirement inside one of those counts there.
 */
function requiresProperty(document, schema, name, known = new Map()) {
  if (!schema || typeof schema !== "object") return false;
  if (known.has(schema)) return known.get(schema);
  // Each schema is answered once per call, so oneOf members sharing a $ref chain stay linear; a schema still being
  // answered counts as not requiring, so a cycle never makes a property required.
  known.set(schema, false);
  const required =
    (Array.isArray(schema.required) && schema.required.includes(name)) ||
    (typeof schema.$ref === "string" && requiresProperty(document, localReference(document, schema.$ref), name, known)) ||
    (Array.isArray(schema.allOf) && schema.allOf.some((member) => requiresProperty(document, member, name, known))) ||
    ["oneOf", "anyOf"].some((key) => Array.isArray(schema[key]) && schema[key].length > 0 && schema[key].every((member) => requiresProperty(document, member, name, known)));
  known.set(schema, required);
  return required;
}

/**
 * Why a model offering the adaptive aspect ratio cannot be sent, or undefined. With adaptive the Executor sends no aspect
 * ratio, so a submit field built only from it is left out; a contract that requires that field refuses every such
 * request before sending (PROD 2026-12-19: 987XM Kling 4.5 preview, body.ratio required). Reads the body templates by
 * their object fields, literal array items and $merge members, and the query parameters marked required (an operation's
 * own replacing a path-level one). Both submit operations are read whichever mode offers adaptive: which mode sends
 * images is the request's, not the Catalog's. Catalog check, Cloud import and admin publish share it.
 */
export function adaptiveAspectRatioIssue(document, profile, paramSchema) {
  if (!offeredAspectRatios(paramSchema).includes(ADAPTIVE_ASPECT_RATIO)) return undefined;
  const leftOut = (template) => templateRefs(template).has("request.aspectRatio") && absentWithoutAspectRatio(template);
  const message = (field) => `offers the adaptive aspect ratio, which sends no aspect ratio, but ${field} is required; make it optional in the contract`;
  const walk = (template, schema, where) => {
    if (!template || typeof template !== "object" || schema === undefined) return undefined;
    const parts = schemaParts(document, schema);
    if (Array.isArray(template)) {
      for (const [index, child] of template.entries()) {
        const issue = walk(child, itemSchema(parts, index), `${where}[${index}]`);
        if (issue) return issue;
      }
      return undefined;
    }
    if (isTemplateExpression(template)) {
      // Each $merge member builds fields of this same object.
      for (const member of Array.isArray(template.$merge) ? template.$merge : []) {
        const issue = walk(member, schema, where);
        if (issue) return issue;
      }
      return undefined;
    }
    for (const [name, child] of Object.entries(template)) {
      if (leftOut(child) && requiresProperty(document, schema, name)) return message(`${where}.${name}`);
      const issue = walk(child, propertySchema(document, parts, name), `${where}.${name}`);
      if (issue) return issue;
    }
    return undefined;
  };
  for (const { template, body, operation, where } of submitTemplates(document, profile)) {
    if (body) {
      for (const media of Object.values(operation.requestBody?.content ?? {})) {
        const issue = walk(template, media?.schema, `${where} body`);
        if (issue) return issue;
      }
      continue;
    }
    const parameters = queryParameters(document, operation);
    for (const [name, value] of Object.entries(template)) {
      if (leftOut(value) && parameters.find((entry) => entry.name === name)?.required === true) return message(`${where} query parameter ${name}`);
    }
  }
  return undefined;
}

/**
 * The first problem of a Profile's `advanced.request.pollBody` (DEPTH-VIDEO-001), or undefined (also when absent). The
 * query body is a JSON object of body fields whose values are templates; a template expression at its top level ($ref,
 * $call, $map …) could build something other than an object, so every top-level key names a field.
 */
export function pollBodyIssue(value, location = "advanced.request.pollBody") {
  if (value === undefined) return undefined;
  if (!value || typeof value !== "object" || Array.isArray(value)) return `${location} must be a JSON object of body fields`;
  const expression = Object.keys(value).find((key) => key.startsWith("$"));
  return expression ? `${location} must name body fields at its top level, not the template expression ${expression}` : undefined;
}

const MAX_BUSINESS_SUCCESS_CODES = 20;

/**
 * The first problem of the `businessCode` of a Profile's `advanced.response` (named `location`), or undefined (also when it
 * is absent). Some upstreams answer a refused request with HTTP 200 and a code in the body, such as RunningHub's
 * `{"code":301,"data":null}` (DEPTH-VIDEO-001): `path` is the JSON Pointer of that code and `success` lists the codes of
 * an accepted request.
 */
export function businessCodeIssue(response, responseLocation = "advanced.response") {
  const value = response?.businessCode;
  const location = `${responseLocation}.businessCode`;
  if (value === undefined) return undefined;
  // A streamed answer is read event by event, never as one JSON answer, so a business code could not refuse it.
  if (response.streaming === true) return `${location} does not apply to a streamed answer`;
  if (!value || typeof value !== "object" || Array.isArray(value)) return `${location} must be an object with path and success`;
  const extra = Object.keys(value).filter((key) => key !== "path" && key !== "success");
  if (extra.length) return `${location} has unsupported fields: ${extra.join(", ")}`;
  if (typeof value.path !== "string" || !/^\/\S{1,240}$/.test(value.path)) return `${location}.path must be a JSON Pointer such as /code`;
  return businessCodeListIssue(value.success, `${location}.success`);
}

/**
 * The first problem of the response paths of a Profile's `advanced.response` (named `responseLocation`), or undefined:
 * each of `outputPaths`, `errorPaths` and `billedSecondsPaths` lists at most RESPONSE_PATHS_MAX paths the Executor reads
 * (responsePathSegments), and `subtitlePaths` names such paths (subtitlePathsIssue). A path it refuses reads nothing, so a
 * task would lose its results, its failure reason, the seconds it settles by or its subtitles without a word.
 */
export function responsePathsIssue(response, responseLocation = "advanced.response") {
  for (const field of ["outputPaths", "errorPaths", "billedSecondsPaths"]) {
    const paths = response?.[field];
    if (paths === undefined) continue;
    const location = `${responseLocation}.${field}`;
    if (!Array.isArray(paths) || paths.length > RESPONSE_PATHS_MAX) return `${location} must list at most ${RESPONSE_PATHS_MAX} paths`;
    const refused = paths.find((path) => !responsePathSegments(path));
    if (refused !== undefined) return `${location} has a path the Executor cannot read: ${String(refused).slice(0, 80)}`;
  }
  return subtitlePathsIssue(response?.subtitlePaths, `${responseLocation}.subtitlePaths`) ?? companionOutputPathsIssue(response?.companionOutputPaths, `${responseLocation}.companionOutputPaths`);
}

/** The media kinds a result may carry beside its own (SEED-AUDIO-005). */
const COMPANION_OUTPUT_KINDS = Object.freeze(["video", "audio"]);

/**
 * The problem of a Profile's `companionOutputPaths` (named `location`), or undefined (also when absent): where the
 * response holds media of another kind that comes with the result, one path per kind (`video`, `audio`), such as the
 * video a Seed Audio generation with a reference video returns with its sound laid on it. The Executor stores each beside
 * the result and retrieves it like the result: one that cannot be stored fails the position as the result would. It
 * never changes the billing.
 */
function companionOutputPathsIssue(value, location) {
  if (value === undefined) return undefined;
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length === 0) return `${location} must be an object with video or audio`;
  const extra = Object.keys(value).filter((key) => !COMPANION_OUTPUT_KINDS.includes(key));
  if (extra.length) return `${location} has unsupported fields: ${extra.join(", ")}`;
  const refused = COMPANION_OUTPUT_KINDS.find((key) => value[key] !== undefined && !responsePathSegments(value[key]));
  if (refused !== undefined) return `${location}.${refused} is a path the Executor cannot read: ${String(value[refused]).slice(0, 80)}`;
  return undefined;
}

/**
 * The problem of a Profile's `subtitlePaths` (named `location`), or undefined (also when absent): where the response
 * holds SRT subtitles the Executor downloads with the result and returns with it, one path each. `output` is the
 * subtitles of the speech in the result itself (a dub's translated ones), `source` those of the source media's original
 * speech (a dub only). Subtitles never change billing.
 */
function subtitlePathsIssue(value, location) {
  if (value === undefined) return undefined;
  if (!value || typeof value !== "object" || Array.isArray(value)) return `${location} must be an object with output and optional source`;
  const extra = Object.keys(value).filter((key) => key !== "output" && key !== "source");
  if (extra.length) return `${location} has unsupported fields: ${extra.join(", ")}`;
  if (value.output === undefined) return `${location}.output is required`;
  const refused = ["output", "source"].find((key) => value[key] !== undefined && !responsePathSegments(value[key]));
  if (refused !== undefined) return `${location}.${refused} is a path the Executor cannot read: ${String(value[refused]).slice(0, 80)}`;
  return undefined;
}

/** The first problem of a list of business codes, as `businessCode.success` and `submitRetry.when.businessCodes` hold. */
function businessCodeListIssue(codes, location) {
  if (!Array.isArray(codes) || codes.length < 1 || codes.length > MAX_BUSINESS_SUCCESS_CODES) return `${location} must list 1-${MAX_BUSINESS_SUCCESS_CODES} codes`;
  // Commas separate codes where people edit the list, so a code cannot contain one.
  if (codes.some((code) => !(Number.isSafeInteger(code) || (typeof code === "string" && /^[^\s,，]{1,64}$/.test(code))))) return `${location} codes must be integers or strings of 1-64 characters without spaces or commas`;
  if (new Set(codes.map(String)).size !== codes.length) return `${location} lists a code twice`;
  return undefined;
}

export const SUBMIT_RETRY_LIMITS = Object.freeze({ maxRetries: [1, 3], delayMs: [1000, 60000] });

/**
 * The first problem of a Profile's `advanced.request.submitRetry` (named `location`), or undefined (also when absent).
 * A submission the upstream refuses outright, by a business code or an HTTP status, created nothing upstream, so the
 * Executor may send it again: `maxRetries` times, `delayMs` apart, when `when` names the refusal. `anyBusinessCode`
 * retries every refusing business code; `businessCodes` lists some; both need the Profile's `businessCode` (`response`).
 */
export function submitRetryIssue(value, response, location = "advanced.request.submitRetry") {
  if (value === undefined) return undefined;
  if (!value || typeof value !== "object" || Array.isArray(value)) return `${location} must be an object with maxRetries, delayMs and when`;
  const extra = Object.keys(value).filter((key) => !["maxRetries", "delayMs", "when"].includes(key));
  if (extra.length) return `${location} has unsupported fields: ${extra.join(", ")}`;
  for (const [field, [minimum, maximum]] of Object.entries(SUBMIT_RETRY_LIMITS)) {
    if (!Number.isSafeInteger(value[field]) || value[field] < minimum || value[field] > maximum) return `${location}.${field} must be an integer from ${minimum} to ${maximum}`;
  }
  const when = value.when;
  if (!when || typeof when !== "object" || Array.isArray(when)) return `${location}.when must be an object`;
  const unknown = Object.keys(when).filter((key) => !["anyBusinessCode", "businessCodes", "httpStatuses"].includes(key));
  if (unknown.length) return `${location}.when has unsupported fields: ${unknown.join(", ")}`;
  if (when.anyBusinessCode !== undefined && when.anyBusinessCode !== true) return `${location}.when.anyBusinessCode must be true when present`;
  if (when.anyBusinessCode && when.businessCodes !== undefined) return `${location}.when lists businessCodes beside anyBusinessCode`;
  if (when.businessCodes !== undefined) {
    const codesIssue = businessCodeListIssue(when.businessCodes, `${location}.when.businessCodes`);
    if (codesIssue) return codesIssue;
  }
  if ((when.anyBusinessCode || when.businessCodes !== undefined) && response?.businessCode === undefined) return `${location}.when names business codes, but advanced.response declares no businessCode`;
  if (when.httpStatuses !== undefined) {
    const statuses = when.httpStatuses;
    if (!Array.isArray(statuses) || statuses.length < 1 || statuses.length > 20 || statuses.some((status) => !Number.isSafeInteger(status) || status < 400 || status > 599)) return `${location}.when.httpStatuses must list 1-20 statuses from 400 to 599`;
    if (new Set(statuses).size !== statuses.length) return `${location}.when.httpStatuses lists a status twice`;
  }
  if (!when.anyBusinessCode && when.businessCodes === undefined && when.httpStatuses === undefined) return `${location}.when must name business codes or HTTP statuses`;
  return undefined;
}

/**
 * Whether `submitRetry` sends a refused submission again: `when` names it by the code that refused it (`refusedCode`,
 * compared as text) or by its HTTP status, and it names no upstream task (`upstreamTaskId`), since a refusal that does
 * may have created one. The Executor asks only for a submission it judged confirmed failed.
 */
export function submitRetryNamesRefusal(submitRetry, { httpStatus, refusedCode, upstreamTaskId }) {
  const when = submitRetry?.when;
  if (!when || upstreamTaskId) return false;
  if (refusedCode !== undefined && (when.anyBusinessCode === true || (when.businessCodes ?? []).map(String).includes(String(refusedCode)))) return true;
  return httpStatus !== undefined && (when.httpStatuses ?? []).includes(httpStatus);
}

/**
 * The code by which an upstream answer refuses the request, or undefined when it has no code at `businessCode.path` or the
 * code is a success code. Codes compare as text, so 0 and "0" are the same code.
 */
export function refusedBusinessCode(answer, businessCode) {
  if (!businessCode || typeof businessCode !== "object") return undefined;
  const value = String(businessCode.path).slice(1).split("/").reduce((current, part) => (current && typeof current === "object" ? current[part.replace(/~1/g, "/").replace(/~0/g, "~")] : undefined), answer);
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string" && typeof value !== "number") return undefined;
  return businessCode.success.map(String).includes(String(value)) ? undefined : String(value);
}

/** The first structural problem of one model definition of models.json, or undefined; see validateModelShape. */
export function modelDefinitionIssue(model) {
  try {
    validateModelShape(model, "model");
    return undefined;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

/**
 * The Catalog definition rules, on documents instead of a directory, so Cloud checks an admin draft and an export with
 * the same rules as `npm run validate`. `read` returns the parsed JSON document at a manifest path. `partial` allows a
 * Channel without models, which an admin draft may publish.
 */
export function validateCatalogDefinitions(read, options = {}) {
  const readDocument = (file) => {
    const safe = safeRelative(file, `path ${file}`);
    const parsed = read(safe);
    scanForSecrets(parsed, safe);
    return object(parsed, safe);
  };
  const manifest = readDocument("manifest.json");
  exactKeys(manifest, ["schemaVersion", "bundleId", "bundleVersion", "providers", "channels", "models", "openapiContracts", "adapterProfiles"], "manifest.json");
  if (manifest.schemaVersion !== 2) fail("manifest.json.schemaVersion must be 2");
  identifier(manifest.bundleId, "manifest.json.bundleId");
  string(manifest.bundleVersion, "manifest.json.bundleVersion", 64);
  if (options.tag && options.tag !== `catalog-v${manifest.bundleVersion}`) fail(`Release tag ${options.tag} must equal catalog-v${manifest.bundleVersion}`);
  const providerPath = safeRelative(manifest.providers, "manifest.json.providers");
  const channelPath = safeRelative(manifest.channels, "manifest.json.channels");
  const modelPath = safeRelative(manifest.models, "manifest.json.models");
  const openApiPaths = array(manifest.openapiContracts, "manifest.json.openapiContracts", 1).map((value, index) => safeRelative(value, `manifest.json.openapiContracts[${index}]`));
  const profilePaths = array(manifest.adapterProfiles, "manifest.json.adapterProfiles", 1).map((value, index) => safeRelative(value, `manifest.json.adapterProfiles[${index}]`));
  unique(openApiPaths, (value) => value, "OpenAPI source path");
  unique(profilePaths, (value) => value, "Profile source path");

  const providerDocument = readDocument(providerPath);
  exactKeys(providerDocument, ["schemaVersion", "providers"], providerPath);
  if (providerDocument.schemaVersion !== 2) fail(`${providerPath}.schemaVersion must be 2`);
  const providers = array(providerDocument.providers, `${providerPath}.providers`, 1).map((raw, index) => {
    const value = object(raw, `${providerPath}.providers[${index}]`);
    exactKeys(value, ["id", "internalName", "sourceKind", "baseUrl", "internalOnly", "trustPolicy", "credentialSchemes"], `${providerPath}.providers[${index}]`);
    const id = identifier(value.id, `${providerPath}.providers[${index}].id`, 64);
    string(value.internalName, `${providerPath}.providers[${index}].internalName`, 191);
    if (!SOURCE_KINDS.has(value.sourceKind)) fail(`Provider ${id} has invalid sourceKind`);
    let baseUrl;
    try { baseUrl = new URL(value.baseUrl); } catch { fail(`Provider ${id} has invalid baseUrl`); }
    if (baseUrl.protocol !== "https:" || baseUrl.username || baseUrl.password) fail(`Provider ${id} baseUrl must be HTTPS without embedded credentials`);
    if (value.internalOnly !== true) fail(`Provider ${id} must be internalOnly`);
    if (!["public-only", "allow-private-network"].includes(value.trustPolicy)) fail(`Provider ${id} has invalid trustPolicy`);
    const credentialSchemes = array(value.credentialSchemes, `Provider ${id}.credentialSchemes`, 1).map((item, itemIndex) => identifier(item, `Provider ${id}.credentialSchemes[${itemIndex}]`));
    unique(credentialSchemes, (item) => item, `credential scheme for Provider ${id}`);
    return { ...value, id, credentialSchemes };
  });
  unique(providers, (value) => value.id, "Provider id");
  const providerById = new Map(providers.map((value) => [value.id, value]));

  const profileEntries = profilePaths.map((file) => ({ file, profile: validateProfile(readDocument(file), file) }));
  unique(profileEntries, ({ profile }) => `${profile.id}@${profile.version}`, "Profile identity");
  const profileByKey = new Map(profileEntries.map(({ profile }) => [`${profile.id}@${profile.version}`, profile]));

  const openApis = openApiPaths.map((file) => {
    const match = /^(.+)\.openapi\.json$/.exec(file.split("/").at(-1));
    if (!match) fail(`OpenAPI file must use <id>.openapi.json: ${file}`);
    return validateOpenApi(readDocument(file), match[1], file);
  });
  unique(openApis, (value) => `${value.id}@${value.version}`, "OpenAPI identity");
  const openApiByKey = new Map(openApis.map((value) => [`${value.id}@${value.version}`, value]));
  for (const { file, profile } of profileEntries) {
    const api = openApiByKey.get(`${profile.apiId}@${profile.apiVersion}`);
    if (!api) fail(`${file} references missing OpenAPI ${profile.apiId}@${profile.apiVersion}`);
    for (const [role, operationId] of Object.entries(profile.operations)) {
      if (!api.operations.has(operationId)) fail(`${file} operation ${role} references missing operationId ${operationId}`);
      const pathIssue = operationPathIssue(api.operations.get(operationId).endpoint, role, profile.advanced?.request?.pollQuery !== undefined || profile.advanced?.request?.pollBody !== undefined);
      if (pathIssue) fail(`${file} operation ${role} (${operationId}): ${pathIssue}`);
    }
    const pollBodyOperation = profile.advanced?.request?.pollBody === undefined || profile.operations.poll === undefined ? undefined : pollBodyOperationIssue(api.document, profile.operations.poll);
    if (pollBodyOperation) fail(`${file}: ${pollBodyOperation}`);
    const credentialProblem = profileCredentialIssue(api.document, profile);
    if (credentialProblem) fail(`${file}: ${credentialProblem}`);
    const limitProblem = modelLimitedFieldIssue(api.document, profile);
    if (limitProblem) fail(`${file}: ${limitProblem}`);
    if (profile.securityScheme && !Object.hasOwn(api.schemes, profile.securityScheme)) fail(`${file} references missing security scheme ${profile.securityScheme}`);
    const request = profile.advanced?.request ?? {};
    const idempotencyIssue = Object.hasOwn(request, "idempotencyHeader") ? idempotencyHeaderIssue(request.idempotencyHeader, profile.workflow, credentialHeaderName(api.schemes, profile.securityScheme)) : undefined;
    if (idempotencyIssue) fail(`${file}.advanced.request.${idempotencyIssue}`);
  }

  const channelDocument = readDocument(channelPath);
  exactKeys(channelDocument, ["schemaVersion", "channels"], channelPath);
  if (channelDocument.schemaVersion !== 2) fail(`${channelPath}.schemaVersion must be 2`);
  const channels = array(channelDocument.channels, `${channelPath}.channels`, 1).map((raw, index) => {
    const value = object(raw, `${channelPath}.channels[${index}]`);
    exactKeys(value, ["id", "providerId", "adapterProfile", "internalOnly"], `${channelPath}.channels[${index}]`);
    const id = identifier(value.id, `${channelPath}.channels[${index}].id`, 64);
    const providerId = identifier(value.providerId, `Channel ${id}.providerId`, 64);
    if (!providerById.has(providerId)) fail(`Channel ${id} references missing Provider ${providerId}`);
    if (value.internalOnly !== true) fail(`Channel ${id} must be internalOnly`);
    const reference = object(value.adapterProfile, `Channel ${id}.adapterProfile`);
    exactKeys(reference, ["id", "version"], `Channel ${id}.adapterProfile`);
    const profileKey = `${string(reference.id, `Channel ${id}.adapterProfile.id`, 160)}@${string(reference.version, `Channel ${id}.adapterProfile.version`, 64)}`;
    const profile = profileByKey.get(profileKey);
    if (!profile) fail(`Channel ${id} references missing Profile ${profileKey}`);
    if (profile.securityScheme && !providerById.get(providerId).credentialSchemes.includes(profile.securityScheme)) fail(`Channel ${id} Profile security scheme ${profile.securityScheme} is not declared by Provider ${providerId}`);
    return { ...value, id, providerId, profile };
  });
  unique(channels, (value) => value.id, "Channel id");
  const channelById = new Map(channels.map((value) => [value.id, value]));

  const modelDocument = readDocument(modelPath);
  exactKeys(modelDocument, ["schemaVersion", "models"], modelPath);
  if (modelDocument.schemaVersion !== 2) fail(`${modelPath}.schemaVersion must be 2`);
  const models = array(modelDocument.models, `${modelPath}.models`, options.partial ? 0 : 1).map((raw, index) => {
    const value = validateModelShape(raw, `${modelPath}.models[${index}]`);
    const productKey = identifier(value.productKey, `${modelPath}.models[${index}].productKey`);
    string(value.displayName, `Model ${productKey}.displayName`, 191);
    if (!SOURCE_KINDS.has(value.sourceKind)) fail(`Model ${productKey} has invalid sourceKind`);
    const release = value.release;
    const channel = channelById.get(identifier(release.channelId, `Model ${productKey}.release.channelId`, 64));
    if (!channel) fail(`Model ${productKey} references missing Channel ${release.channelId}`);
    if (providerById.get(channel.providerId).sourceKind !== value.sourceKind) fail(`Model ${productKey} crosses the official/relay source boundary`);
    if (channel.profile.kind !== value.capability) fail(`Model ${productKey} capability does not match Profile ${channel.profile.id}`);
    const providerModel = release.execution.providerModel;
    const direct = typeof providerModel.modelId === "string" && providerModel.modelId.trim();
    const quality = typeof providerModel.defaultQuality === "string" && providerModel.modelIdByQuality[providerModel.defaultQuality];
    if (!direct && !quality) fail(`Model ${productKey} providerModel must define modelId or a valid defaultQuality/modelIdByQuality`);
    const interaction = release.publicInteraction;
    const paramSchema = interaction.paramSchema;
    if (channel.profile.advanced?.request?.parameterPolicy?.sizeParam && interaction.defaultParams.sizeMap === undefined) fail(`Model ${productKey} requires defaultParams.sizeMap: its Profile sends a size`);
    if (interaction.defaultParams.sizeMap !== undefined) validateSizeMap(interaction.defaultParams.sizeMap, array(paramSchema.qualities, `Model ${productKey}.publicInteraction.paramSchema.qualities`, 1), array(paramSchema.aspectRatios, `Model ${productKey}.publicInteraction.paramSchema.aspectRatios`, 1), `Model ${productKey}.publicInteraction.defaultParams.sizeMap`);
    const referenceLimits = interaction.referenceLimits;
    if (paramSchema.options !== undefined) validateOptionDefaults(paramSchema.options, interaction.defaultParams, `Model ${productKey}.publicInteraction.paramSchema.options`);
    const defaultIssues = defaultParamsIssues(interaction);
    if (defaultIssues.length) fail(`Model ${productKey} default parameters are refused by its own limits: ${defaultIssues.map((issue) => issue.field).join(", ")}`);
    // Image models that accept an image must state their camera angle and relight support. Both are
    // expected by default; a model whose references cannot drive them (e.g. a style reference) opts
    // out by declaring imageOperations without that operation, which keeps the choice explicit.
    if (value.capability === "image.generate" && Number(referenceLimits.maxImageReferences ?? 0) >= 1 && referenceLimits.imageOperations === undefined) {
      fail(`Model ${productKey} must declare imageOperations; image models support camera-angle and relight by default and opt out with an explicit declaration`);
    }
    const deliveryIssue = modelMediaDeliveryIssue(value.capability, referenceLimits, channel.profile);
    if (deliveryIssue) fail(`Model ${productKey} ${deliveryIssue}`);
    const adaptiveIssue = adaptiveAspectRatioIssue(openApiByKey.get(`${channel.profile.apiId}@${channel.profile.apiVersion}`).document, channel.profile, paramSchema);
    if (adaptiveIssue) fail(`Model ${productKey} ${adaptiveIssue}`);
    const tool = toolOperation(referenceLimits);
    if (tool) validateToolModel(productKey, value.capability, interaction, tool, channel.profile);
    // Only the separation panel fills a prompt in; anywhere else a default prompt would show nowhere.
    if (paramSchema.defaultPrompt !== undefined && tool?.name !== "separate") fail(`Model ${productKey} sets paramSchema.defaultPrompt, which only a separation (audioOperations.separate) uses`);
    const defaultPromptIssue = promptIssues(referenceLimits, paramSchema.defaultPrompt)[0];
    if (defaultPromptIssue) fail(`Model ${productKey} paramSchema.defaultPrompt is refused by its own prompt limits: ${defaultPromptIssue.code}`);
    validateBilledSecondsSettlement(productKey, interaction, tool, channel.profile);
    if (paramSchema.usageEstimate !== undefined) validateTokenBilledModel(productKey, value.capability, interaction, channel.profile);
    // A text model takes images only when it says so, with how many and what one counts, so every image can be held.
    if (value.capability === "chat.generate" && (referenceLimits.supportsImageReference === true) !== (paramSchema.imageInputTokens !== undefined)) fail(`Model ${productKey} must declare supportsImageReference: true and imageInputTokens together`);
    if (value.capability === "chat.generate" && referenceLimits.supportsImageReference === true && !(Number.isSafeInteger(referenceLimits.maxImageReferences) && referenceLimits.maxImageReferences >= 1)) fail(`Model ${productKey} takes images and must declare maxImageReferences`);
    if (paramSchema.toolCalling && !conversationProtocolOf(channel.profile)) fail(`Model ${productKey} declares toolCalling but Profile ${channel.profile.id} does not speak a conversation: sync chat.generate, streamed, usageProtocol ${CONVERSATION_PROTOCOL_NAMES}`);
    const unmapped = (paramSchema.reasoning?.levels ?? []).map((level) => level.value).filter((level) => !Object.hasOwn(channel.profile.advanced?.request?.reasoningLevels ?? {}, level));
    if (unmapped.length) fail(`Model ${productKey} offers reasoning levels ${unmapped.join(", ")} that Profile ${channel.profile.id} does not map in reasoningLevels`);
    if (paramSchema.tokenUsageCategories?.includes("totalWithVideoInput") && !(Number(referenceLimits.maxVideoReferences ?? 0) >= 1)) fail(`Model ${productKey} prices a video input but accepts no reference video`);
    return value;
  });
  unique(models, (value) => value.productKey, "Model productKey");

  const referencedFiles = ["manifest.json", providerPath, channelPath, modelPath, ...openApiPaths, ...profilePaths];
  return {
    status: "VALID",
    referencedFiles,
    bundleId: manifest.bundleId,
    bundleVersion: manifest.bundleVersion,
    providers: providers.length,
    channels: channels.length,
    models: models.length,
    openapiContracts: openApis.length,
    adapterProfiles: profileEntries.length,
  };
}
