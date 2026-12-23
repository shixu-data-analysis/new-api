export type CatalogMediaKind = "image" | "video" | "audio";
export type CatalogRequestValidationIssue = {
  code: string;
  field: string;
  mediaKind?: CatalogMediaKind;
  assetId?: string;
  assetIndex?: number;
  actual?: string | number;
  minimum?: string | number;
  maximum?: string | number;
  allowed?: Array<string | number>;
  /** A video upscale tier the source size rules out, with the source's short edge. */
  reason?: VideoUpscaleTierBlock;
  sourceShortEdgePx?: number;
} & DurationCapSource;
/**
 * MEDIA_TOTAL_DURATION_EXCEEDED: where the maximum comes from when it is not a fixed total.
 * OUTPUT_DURATION: the requested output length (mediaConstraints.video.totalDurationWithinOutput).
 * TOTAL_WITH_OUTPUT: what the requested output leaves of a cap on the reference videos and the output together
 * (mediaConstraints.video.maxTotalDurationWithOutputMs); the output length and that cap always come with it.
 */
export type DurationCapSource =
  | { maximumSource?: "OUTPUT_DURATION"; outputDurationMs?: never; combinedMaximumMs?: never }
  | { maximumSource: "TOTAL_WITH_OUTPUT"; outputDurationMs: number; combinedMaximumMs: number };
export type VideoUpscaleTierBlock = "BELOW_SOURCE" | "SAME_AS_SOURCE";
/** The node toolbar operations a model may be for, by the kind of its one source. */
export declare const TOOL_OPERATIONS: Readonly<{ video: readonly ["upscale", "depth", "dub"]; audio: readonly ["separate"] }>;
/**
 * The node toolbar operation a model is for, with its declaration: an upscale's whether it also rebuilds at the source's
 * own resolution; a separation's tracks its hold assumes and the most it lands; a depth video (its size follows the
 * source, at most 540 on the short edge) and a dub declare nothing.
 */
export type ToolOperation =
  | { sourceKind: "video"; name: "upscale"; settings: { sameResolution: boolean } }
  | { sourceKind: "video"; name: "depth" | "dub"; settings: Record<string, never> }
  | { sourceKind: "audio"; name: "separate"; settings: { estimatedTracks: number; maxTracks: number } };
export type CatalogRequestValidationResult = {
  ok: boolean;
  issues: CatalogRequestValidationIssue[];
  validatorVersion: string;
};
export type CatalogRequestMode = "text-to-video" | "image-to-video" | "first-last-frame" | "image-reference";
export type CatalogInputAssetMetadata = {
  inputAssetId: string;
  mediaType: "IMAGE" | "VIDEO" | "AUDIO";
  mimeType?: string;
  fileSizeBytes?: number;
  widthPx?: number;
  heightPx?: number;
  durationMs?: number;
  /** The length the file is billed by, only when it is not durationMs (billedMediaDurationMs). */
  billedDurationMs?: number;
  frameRate?: number;
  hasAlpha?: boolean;
  inputRole?: "first-frame" | "last-frame" | typeof AUDIO_REFERENCE_ROLE | string;
};
export type CatalogInteraction = {
  defaultParams?: Record<string, unknown>;
  paramSchema?: Record<string, unknown>;
  referenceLimits?: Record<string, unknown>;
  mediaConstraints?: Partial<Record<CatalogMediaKind, Record<string, unknown>>>;
};
export declare const REQUEST_VALIDATOR_VERSION: string;
export declare const REQUEST_VALIDATOR_VECTORS_SHA256: string;
export declare const CatalogRequestIssueCode: Readonly<Record<string, string>>;
export declare const REQUEST_VALIDATOR_PARAM_SCHEMA_FIELDS: readonly string[];
export declare const REQUEST_VALIDATOR_DURATION_FIELDS: readonly string[];
export declare const REQUEST_VALIDATOR_OPTION_FIELDS: readonly string[];
export declare const REQUEST_VALIDATOR_OPTION_VALUE_FIELDS: readonly string[];
export declare const REQUEST_VALIDATOR_OPTION_TYPES: readonly string[];
export declare const REQUEST_VALIDATOR_REFERENCE_LIMIT_FIELDS: readonly string[];
export declare const REQUEST_VALIDATOR_MEDIA_CONSTRAINT_FIELDS: readonly string[];
/** The role of a reference audio on a model that declares no audio slots. */
export declare const AUDIO_REFERENCE_ROLE: "audio-reference";
/** One entry of referenceLimits.audioSlots: what a reference audio is for, in order (AUDIO-EMOTION-001). */
export type AudioSlot = { role: string; label: string; required: boolean; hint?: string };
export type AudioSlotsIssue =
  | { kind: "capability" | "shape" | "order" | "optional"; message: string }
  | { kind: "counts"; required: number; count: number; message: string };
/** The role a material carries after a Profile's roleMap: the trimmed mapped name, or the role itself. */
export declare function mappedMediaRole(roleMap: unknown, role: string): string;
export declare function audioSlotsIssue(referenceLimits: unknown, capability?: string): AudioSlotsIssue | undefined;
/** The audio slots a model declares as written, or [] when it declares none, no list or a slot without a string role. */
export declare function audioSlotsOf(referenceLimits: unknown): AudioSlot[];
export declare function resolveCatalogRequest(input?: { interaction?: CatalogInteraction; parameterBindings?: Record<string, unknown>; request?: Record<string, unknown> }): { request: Record<string, unknown>; issues: CatalogRequestValidationIssue[] };
/** Whether a request to this model needs a prompt: only a declared minPromptCharacters of 0 takes none. */
export declare function promptRequired(referenceLimits: unknown): boolean;
/** How many images a text model takes: 0 unless it declares supportsImageReference with a positive maxImageReferences. */
export declare function textModelImageLimit(referenceLimits: unknown): number;
export declare function modelTakesMedia(capability: string, referenceLimits: unknown, kind: "image" | "video" | "audio"): boolean;
export declare function declaredDurations(paramSchema: unknown): number[];
/** The request modes a video model's paramSchema rule may name in when.mode. */
export declare const PARAM_RULE_MODES: readonly CatalogRequestMode[];
/** The paramSchema fields a rule may set; never qualities, which Cloud prices by. */
export declare const PARAM_RULE_SET_FIELDS: readonly ["aspectRatios", "durationRange", "durations"];
/** The aspect ratio that leaves the output's shape to the first frame or the upstream; the Executor sends none for it. */
export declare const ADAPTIVE_ASPECT_RATIO: "adaptive";
export type ParamRuleContext = { mode?: unknown; quality?: unknown };
/** The paramSchema a request meets: the model's own with the rules for its mode and quality applied, without rules. */
export declare function effectiveParamSchema(paramSchema: unknown, context?: ParamRuleContext): Record<string, unknown>;
/** Every paramSchema a model's requests can meet: each mode (and none) by each quality (and none). */
export declare function paramSchemaVariants(paramSchema: unknown): Array<{ mode?: CatalogRequestMode; quality?: string; schema: Record<string, unknown> }>;
/** Every aspect ratio a model offers in some request, its rules' included. */
export declare function offeredAspectRatios(paramSchema: unknown): string[];
/** Whether a model offers the output length as a choice: fixed durations or a duration range. */
export declare function declaresDuration(paramSchema: unknown): boolean;
/** A provided prompt's problems against the model's prompt limits; an omitted prompt has none. */
export declare function promptIssues(referenceLimits: unknown, prompt: unknown): CatalogRequestValidationIssue[];
export declare function defaultParamsIssues(interaction: unknown): CatalogRequestValidationIssue[];
export declare function validateCatalogRequest(input?: { model?: { release?: { publicInteraction?: CatalogInteraction } }; interaction?: CatalogInteraction; request?: Record<string, unknown> }): CatalogRequestValidationResult;
export declare function isAspectRatio(value: unknown): boolean;
export declare function toolOperation(referenceLimits: unknown): ToolOperation | undefined;
/** The tracks a separation's hold assumes: its estimatedTracks; undefined for any other model. */
export declare function heldTracks(referenceLimits: unknown): number | undefined;
/** The seconds a model settled by the upstream's billed seconds holds: its paramSchema.heldSeconds; undefined for any other model. */
export declare function heldSeconds(paramSchema: unknown): number | undefined;
/** The billing parameter that names whether a request carries a reference video. */
export declare const REFERENCE_VIDEO_BILLING_PARAMETER: "referenceVideo";
/** Whether a model is priced apart with and without a reference video: it holds seconds and takes a video. */
export declare function pricedByReferenceVideo(interaction: unknown): boolean;
/** The billing parameters a request adds from its references: { referenceVideo } for a model priced by reference video, else {}. */
export declare function referenceBillingParameters(interaction: unknown, videoReferences: number): { referenceVideo?: boolean };
export type HoldBasis = "FIXED" | "REFERENCE_VIDEO" | "PROMPT_CHARACTERS";
/** What a priced specification of a model that holds seconds holds: fixed seconds, the reference videos' length or the prompt's characters; seconds is also the fallback. */
export interface HoldRule { basis: HoldBasis; seconds: number; charactersPerSecond?: number }
export declare const HOLD_BASES: readonly HoldBasis[];
export declare const HOLD_RULE_MAX_SECONDS: number;
export declare const HOLD_RULE_MAX_CHARACTERS_PER_SECOND: number;
/** The Catalog's hold rule for a specification (referenceVideo: the one with a reference video) of a model that holds seconds; undefined for any other model. */
export declare function catalogHoldRule(interaction: unknown, referenceVideo: boolean): HoldRule | undefined;
/** The hold rule a priced specification holds by: the one published on its price, else the Catalog's; undefined for a model that holds no seconds. */
export declare function specificationHoldRule(interaction: unknown, parameters: unknown, publishedRule?: HoldRule | null): HoldRule | undefined;
/** The problem of an administrator's hold rule for a specification, or undefined. */
export declare function holdRuleIssue(rule: unknown, referenceVideo: boolean): string | undefined;
/** Whether a hold rule's characters per second are above 0, at most HOLD_RULE_MAX_CHARACTERS_PER_SECOND, one decimal at most. */
export declare function charactersPerSecondAccepts(value: unknown): value is number;
/** What a request holds under a hold rule: the seconds and the basis read (FIXED when the rule's basis cannot be read), with the prompt's characters for PROMPT_CHARACTERS. */
export type RequestHold = { seconds: number; basis: "FIXED" | "REFERENCE_VIDEO" } | { seconds: number; basis: "PROMPT_CHARACTERS"; characters: number };
export declare function requestHold(rule: HoldRule, input?: { videoDurationsMs?: ReadonlyArray<number | null | undefined>; prompt?: unknown }): RequestHold;
export declare function videoQualityShortEdge(quality: unknown): number | undefined;
/** The length a source or reference video is billed by: billedDurationMs, or durationMs when the file plays the same. */
export declare function billedMediaDurationMs<T>(entry: { durationMs?: T; billedDurationMs?: T } | null | undefined): T | undefined;
/** The seconds a toolbar operation bills for a source of this billed length. */
export declare function toolSourceBilledSeconds(durationMs: unknown): number | undefined;
/** A toolbar source's length as measured: its duration to a tenth of a second. */
export declare function toolSourceMeasuredSeconds(durationMs: unknown): number | undefined;
/** Why a toolbar source cannot be used for its length (unknown, or its measured length outside the duration range), or undefined. */
export declare function toolSourceLengthProblem(paramSchema: unknown, durationMs: unknown): { problem: "unknown" } | { problem: "too-short" | "too-long"; limitSeconds: number } | undefined;
export declare function videoUpscaleTierBlock(upscale: unknown, quality: unknown, widthPx: unknown, heightPx: unknown): VideoUpscaleTierBlock | undefined;
export declare function profileStatesIssue(states: unknown): string | undefined;
export type PromptReferenceFormat = Readonly<Record<CatalogMediaKind, string>>;
export declare function isPromptReferenceFormat(value: unknown): value is PromptReferenceFormat;
export declare const PROMPT_WHITESPACE_KINDS: readonly string[];
export declare function collapsePromptWhitespaceIssue(value: unknown, kind: unknown): string | undefined;
export declare function rewriteFramePromptReferencesIssue(value: unknown, kind: unknown): string | undefined;
export declare function credentialHeaderName(securitySchemes: unknown, schemeName: unknown): string | undefined;
export declare function idempotencyHeaderIssue(value: unknown, workflow: unknown, credentialHeader?: string): string | undefined;
export type ConversationProtocol = "OPENAI_CHAT" | "ANTHROPIC";
export declare const CONVERSATION_PROTOCOLS: readonly ConversationProtocol[];
export declare function conversationProtocolOf(profile: unknown): ConversationProtocol | null;
export declare function inputLengthOf(usage: Partial<Record<string, string | number>> | null | undefined): bigint;
export declare function inputTierIndex(inputLength: bigint | string | number, bounds: readonly number[] | null | undefined): number;
export declare const MAX_INPUT_TIERS: number;
export declare function tierCategory(category: string, tierIndex: number): string;
export declare function categoryTier(key: string): { category: string; tierIndex: number };
export declare function tieredTokenCategories(categories: readonly string[], bounds: readonly number[] | null | undefined): string[];
export declare function usageAtTier<T extends Record<string, unknown>>(usage: T, tierIndex: number): Record<string, T[keyof T]>;
export type TokenUsageCategory = "input" | "output" | "cacheRead" | "cacheWrite" | "cacheWrite1h" | "imageInput" | "total" | "totalWithVideoInput";
export type PromptTokenizer = "openai" | "claude" | "gemini";
export declare const TOKEN_USAGE_CATEGORIES: readonly TokenUsageCategory[];
export declare const PROMPT_TOKENIZERS: readonly PromptTokenizer[];
export declare const IMAGE_OUTPUT_ESTIMATE_METHODS: readonly string[];
export declare const IMAGE_REFERENCE_ESTIMATE_METHODS: readonly string[];
export declare function estimatePromptTokens(tokenizer: PromptTokenizer, text: unknown): string;
export declare function estimateTokensByModel(model: string, text: string): string;
export declare const TEXT_OUTPUT_CONTEXT_MARGIN_TOKENS: number;
export declare function textContextImageLimit(paramSchema: { contextTokens?: unknown; imageInputTokens?: unknown; minOutputTokens?: unknown } | undefined): number | null;
export declare function openAiImageOutputTokens(width: number, height: number, base: number): string;
export declare function estimateImageTokenUsage(input?: { interaction?: CatalogInteraction; request?: Record<string, unknown>; imageReferenceCount?: number }): Partial<Record<TokenUsageCategory, string>>;
export declare function tokenUsagePoints(usage: Partial<Record<string, string | number | bigint>>, rates: Partial<Record<string, string>>, multiplierHundredths?: bigint | number): string;
export declare function billedCharacters(text: unknown): number;
/** The longest maxLength a text option may declare. */
export declare const TEXT_OPTION_MAX_LENGTH: number;
/** Whether a text option takes this text: written, not only blanks, and at most maxLength code points. */
export declare function textOptionAccepts(value: unknown, maxLength: number): boolean;
/** Whether a number option takes this value: a finite number from min to max. */
export declare function numberOptionAccepts(value: unknown, min: number, max: number): boolean;
/** Why a number option's min, max and step cannot be offered, or undefined. */
export declare function numberOptionRangeIssue(min: unknown, max: unknown, step: unknown): string | undefined;
/** Whether a text option may declare this maxLength: a whole number from 1 to TEXT_OPTION_MAX_LENGTH. */
export declare function textOptionMaxLengthAccepts(maxLength: unknown): boolean;
/** The longest name an option or one of its values may have. */
export declare const OPTION_LABEL_MAX_LENGTH: number;
/** Whether this is a name an option or one of its values may have: written, and at most OPTION_LABEL_MAX_LENGTH characters. */
export declare function optionLabelAccepts(label: unknown): boolean;
export declare const HINT_MAX_LENGTH: number;
/** Whether this is a hint an option or an audio slot may have: written, and at most HINT_MAX_LENGTH characters. */
export declare function hintAccepts(hint: unknown): boolean;
export declare function thousandCharacterPoints(unitPoints: string | number | bigint, characters: number): string;
export declare function splitEvenly(total: string | number | bigint, count: number): string[];
export declare function imageTokenEstimateIssue(interaction: CatalogInteraction): string | undefined;
export declare const VIDEO_ESTIMATE_METHODS: readonly string[];
export declare function estimateVideoTokenUsage(input?: { interaction?: CatalogInteraction; request?: Record<string, unknown>; inputVideoDurationsMs?: Array<number | null> }): Partial<Record<TokenUsageCategory, string>>;
export declare function videoTokenEstimateIssue(interaction: CatalogInteraction): string | undefined;
/** A reference video tier priced by its short edge (INPUT-ASSET-BILLING-001). */
export type ReferenceVideoTier = { name: string; maxShortEdgePx: number };
/** The reference-material surcharge of a published price: video points per second, image points per image. */
export type InputSurcharge = {
  video?: { basis: "OUTPUT_QUALITY"; points: string } | { basis: "INPUT_TIER"; tiers: Array<ReferenceVideoTier & { points: string }> } | { basis: "OUTPUT_SECONDS"; points: string };
  image?: { freeCount: number; points: string };
};
export type InputSurchargeVideoLine = {
  mediaKind: "video";
  assetIndex?: number;
  assetId?: string;
  /** Seconds in tenths, each clip rounded up; by OUTPUT_SECONDS one line of the result's own seconds. */
  tenths: number;
  /** The tier name by INPUT_TIER; null when the clip is above the highest tier. */
  tier?: string | null;
  points: string;
  /** points × tenths: the amount in tenths of a point. */
  amountTenths: string;
  estimated: boolean;
};
export type InputSurchargeQuote = {
  ok: boolean;
  issues: CatalogRequestValidationIssue[];
  estimated: boolean;
  video: InputSurchargeVideoLine[];
  image: { count: number; points: string; amountTenths: string } | null;
  /** Base and surcharges of one result, rounded up once; null when an issue stops the request. */
  points: string | null;
};
export declare function defaultReferenceVideoTiers(qualities: unknown): ReferenceVideoTier[];
export declare function referenceVideoTiersIssue(tiers: unknown): string | undefined;
/** The tightest cap on one kind's total reference length, or undefined when none applies (SEED-AUDIO-001). */
export declare function mediaTotalDurationCap(rules: unknown, outputSeconds: unknown): {
  maximum: number;
  maximumSource?: "OUTPUT_DURATION" | "TOTAL_WITH_OUTPUT";
  outputDurationMs?: number;
  combinedMaximumMs?: number;
} | undefined;
export declare function inputSurchargeQuote(input?: {
  surcharge?: InputSurcharge | null;
  basePoints: string | number | bigint;
  inputAssetMetadata?: Array<Partial<CatalogInputAssetMetadata>>;
  /** The seconds of one result; needed by OUTPUT_SECONDS with a reference video. */
  outputSeconds?: number;
  maxTotalDurationMs?: number;
  estimate?: boolean;
}): InputSurchargeQuote;
/** What ffprobe or `ffmpeg -i` reports about a media file, the input of mediaFormatOf. */
export type MediaProbeFacts = {
  /** The demuxer names, as ffmpeg lists them ("mov,mp4,m4a,3gp,3g2,mj2" gives six). */
  formatNames: readonly string[];
  /**
   * The codec of the file's main stream of the kind: its default stream, else its first; cover art is no video stream.
   * Left out only when the file has no stream of the kind; a stream whose codec the reader does not know is "none" (as
   * ffmpeg names it; ffprobe leaves codec_name out), so both sides name the same format.
   */
  codec?: string;
  /** The MP4 or QuickTime major brand the demuxer reports. */
  majorBrand?: string;
  /** Whether the file holds a video stream that is not cover art. */
  hasVideo?: boolean;
};
export declare const MEDIA_FORMATS: Readonly<Record<CatalogMediaKind, readonly string[]>>;
export declare const MEDIA_DEMUXERS: readonly string[];
export declare function canonicalMediaFormat(mimeType: string): string;
export declare function mediaFormatOf(kind: CatalogMediaKind, facts: MediaProbeFacts): string | null;
export type ResponsePathSegment = { type: "property"; key: string } | { type: "index"; index: number } | { type: "expand" } | { type: "filter"; key: string; value: string };
export declare const RESPONSE_PATHS_MAX: number;
export declare function responsePathSegments(path: unknown): ResponsePathSegment[] | null;
