import type { AudioSlot } from "../request-validator/index.js";

/** hint: a line shown under the control (AUDIO-EMOTION-001). */
export type ModelOption =
  | { key: string; label: string; type: "enum"; values: Array<{ value: string; label: string }>; hint?: string }
  | { key: string; label: string; type: "boolean"; hint?: string }
  | { key: string; label: string; type: "text"; maxLength: number; values: Array<{ value: string; label: string }>; hint?: string }
  | { key: string; label: string; type: "number"; min: number; max: number; step: number; hint?: string };
export type VideoReferenceMode = "text-to-video" | "image-to-video" | "first-last-frame" | "image-reference";
export type GenerationPanelInput = { capability: string; paramSchema?: unknown; defaultParams?: unknown; referenceLimits?: unknown; quality?: unknown };
export type GenerationPanelRules = {
  aspectRatios: string[];
  defaultAspectRatio?: string;
  qualities: string[];
  defaultQuality?: string;
  apiQualities: string[];
  defaultApiQuality?: string;
  durations: number[];
  durationDiscrete: boolean;
  defaultDuration?: number;
  supportsAudioGeneration: boolean;
  defaultGenerateAudio: boolean;
  supportsTransparentBackground: boolean;
  transparentNeedsSingleAlphaImage: boolean;
  modelOptions: ModelOption[];
  /** What an audio model calls its prompt, when it names it. */
  promptLabel?: string;
  /** What each reference audio of an audio model is for, in order; [] when it declares none. */
  audioSlots: AudioSlot[];
  optionDefaults: Record<string, unknown>;
  batchOptions: number[];
  defaultBatchSize?: number;
  /** Set for an upscale model, which the video node toolbar offers instead of the generation panel. */
  videoUpscale: { sameResolution: boolean } | null;
  /** True for a depth video model, which the video node toolbar offers instead of the generation panel. */
  videoDepth: boolean;
  videoModes: { textToVideo: boolean; imageToVideo: boolean; firstLastFrame: boolean; fullReference: boolean } | null;
  regionEdit: boolean;
};
export declare function compareQualities(left: string, right: string): number;
export declare function compareAspectRatios(left: string, right: string): number;
export declare const CHOICE_ORDER_FIELDS: readonly ["qualities", "aspectRatios", "apiQualities"];
/** The same object when every list is already in choice order. */
export declare function paramSchemaInChoiceOrder<T extends Record<string, unknown>>(schema: T): T;
export declare function videoModeSupported(mode: VideoReferenceMode, limits: { supportsTextToVideo?: boolean; supportsImageToVideo?: boolean; supportsStartEndFrames?: boolean; supportsImageReference?: boolean; supportsVideoReference?: boolean; supportsAudioReference?: boolean }): boolean;
export declare function modelOptionsFromSchema(schema: unknown): ModelOption[];
export declare function modelBatchOptions(schema: unknown): number[];
export declare function durationOptions(schema: unknown, quality?: unknown): { values: number[]; discrete: boolean };
/** A number option's value with as many decimals as its step, so 0.6 on a 0.1 step reads "0.6" and 1 reads "1.0". */
export declare function numberOptionValueLabel(option: { step: number }, value: number): string;
export declare function generationPanelRules(input: GenerationPanelInput): GenerationPanelRules;
export type VideoUpscaleSource = { width?: number | null; height?: number | null; durationMs?: number | null };
export type VideoUpscaleTier = { quality: string; block?: "BELOW_SOURCE" | "SAME_AS_SOURCE"; outputSize: { width: number; height: number } | null; sameSize: boolean };
export type VideoUpscaleDuration = { seconds: number } | { problem: "unknown" | "too-short" | "too-long"; limitSeconds?: number };
export declare function videoUpscalePanelRules(input: { paramSchema?: unknown; referenceLimits?: unknown }, source: VideoUpscaleSource): { tiers: VideoUpscaleTier[]; duration: VideoUpscaleDuration };
export declare function videoDepthPanelRules(input: { paramSchema?: unknown }, source: VideoUpscaleSource): { duration: VideoUpscaleDuration };
