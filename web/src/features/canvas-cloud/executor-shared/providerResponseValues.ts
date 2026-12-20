// How the Executor reads an upstream response: task IDs and statuses by JSON Pointer, results by the Profile's mapped
// pointers and then its restricted output paths. The Cloud admin page in Pinned New API checks a pasted response with a
// byte-identical copy, checked by canvas-workspace/scripts/verify-template-language-v1.mjs, so a path it accepts is one
// a task reads.
import { responsePathSegments } from "@pixmiao/model-catalog/request-validator";
import { dotted } from "./providerRequestValues.js";

type JsonObject = Record<string, unknown>;

export function pointer(value: unknown, path: string): unknown {
  if (path === "") return value;
  if (!path.startsWith("/")) return undefined;
  return path.slice(1).split("/").reduce<unknown>((current, part) => current && typeof current === "object" ? (current as JsonObject)[part.replace(/~1/g, "/").replace(/~0/g, "~")] : undefined, value);
}

/** Where an operation's response holds the task ID: a submit answer by its own mapping when it has one, else the poll mapping. */
export function operationTaskIdMapping(profile: JsonObject, role: "prepareAsset" | "pollAsset" | "submit" | "submitWithImages" | "poll"): unknown {
  if (role === "submit" || role === "submitWithImages") return dotted(profile, "map.submitResponse.taskId") ?? dotted(profile, "map.response.taskId");
  return dotted(profile, "map.response.taskId");
}

/** The first configured pointer that finds a value, and the pointer that found it. */
export function pointerMatch(value: unknown, candidate: unknown): { value: unknown; path: string } | undefined {
  const paths = Array.isArray(candidate) ? candidate : [candidate];
  for (const path of paths) if (typeof path === "string") { const found = pointer(value, path); if (found !== undefined && found !== null) return { value: found, path }; }
  return undefined;
}

export function firstPointer(value: unknown, candidate: unknown): unknown {
  return pointerMatch(value, candidate)?.value;
}

/**
 * Values a restricted JSON path reads, by the steps the shared validator parses (responsePathSegments): `a.b`, `a[0]`,
 * `a[]` for every item of a list, and `a[type=audio]` for every item of a list whose `type` is the text `audio`, so a
 * response that lists results of several kinds yields one kind whatever their order (SEED-AUDIO-002). The Catalog check
 * and the Bundle import refuse a path it cannot parse (responsePathsIssue). Null for a path the Executor refuses.
 */
export function restrictedJsonPath(root: unknown, path: string): unknown[] | null {
  const segments = responsePathSegments(path);
  if (!segments) return null;
  let values: unknown[] = [root];
  for (const segment of segments) {
    const next: unknown[] = [];
    for (const value of values) {
      if (segment.type === "property") {
        if (value && typeof value === "object" && !Array.isArray(value) && Object.prototype.hasOwnProperty.call(value, segment.key)) next.push((value as JsonObject)[segment.key]);
      } else if (segment.type === "index") {
        if (Array.isArray(value) && segment.index < value.length) next.push(value[segment.index]);
      } else if (segment.type === "filter") {
        if (Array.isArray(value)) next.push(...value.filter((item) => item && typeof item === "object" && !Array.isArray(item) && (item as JsonObject)[segment.key] === segment.value));
      } else if (Array.isArray(value)) next.push(...value);
    }
    values = next;
    if (!values.length) break;
  }
  return values;
}

/**
 * The results of a response: the first mapped pointer that holds any, else the first output path that reads any. The
 * path that read them is returned; an output path the Executor refuses stops the search as `unsupportedPath`.
 */
export function outputMatch(response: JsonObject, profile: JsonObject): { values: unknown[]; path?: string; unsupportedPath?: string } {
  const mappedPaths = dotted(profile, "map.response.outputs");
  const candidates = Array.isArray(mappedPaths) ? mappedPaths : [mappedPaths];
  const paths = dotted(profile, "advanced.response.outputPaths");
  for (const path of candidates) if (typeof path === "string") {
    const mapped = pointer(response, path);
    if (mapped === undefined || mapped === null || mapped === "" || (Array.isArray(mapped) && !mapped.length)) continue;
    return { values: Array.isArray(mapped) ? mapped : [mapped], path };
  }
  if (Array.isArray(paths)) for (const path of paths) if (typeof path === "string") {
    const read = restrictedJsonPath(response, path);
    if (!read) return { values: [], unsupportedPath: path };
    const values = read.filter((value) => value !== undefined && value !== null && value !== "");
    if (values.length) return { values, path };
  }
  return { values: [] };
}

/**
 * The failure reason a response states at the Profile's error paths: the first path that holds text. A path the
 * Executor refuses reads nothing here, since a failure is still reported without its reason.
 */
export function errorMessageMatch(response: unknown, paths: unknown): { value: string; path: string } | undefined {
  return firstPathMatch(response, paths, (value): value is string => typeof value === "string" && value.trim() !== "");
}

/**
 * The seconds the upstream billed at the Profile's billed-seconds paths (advanced.response.billedSecondsPaths): the first
 * path that holds a non-negative number. A separation (SEED-AUDIO-002) and a model that declares Catalog heldSeconds
 * (SEED-AUDIO-003) settle by them.
 */
export function billedSecondsMatch(response: unknown, paths: unknown): { value: number; path: string } | undefined {
  return firstPathMatch(response, paths, (value): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0);
}

/**
 * The subtitles the response names at the Profile's subtitle paths (advanced.response.subtitlePaths, SEED-AUDIO-004): for
 * `output` (the speech in the result itself, a dub's translated one) and `source` (the source media's original speech),
 * in that order, the first value its path reads. A kind the Profile names no path for, or whose path reads nothing, is
 * left out. The Executor downloads each with the result.
 */
export function subtitleMatches(response: unknown, subtitlePaths: unknown): Array<{ kind: "output" | "source"; value: unknown; path: string }> {
  if (!subtitlePaths || typeof subtitlePaths !== "object" || Array.isArray(subtitlePaths)) return [];
  const matches: Array<{ kind: "output" | "source"; value: unknown; path: string }> = [];
  for (const kind of ["output", "source"] as const) {
    const path = (subtitlePaths as JsonObject)[kind];
    if (typeof path !== "string") continue;
    const value = restrictedJsonPath(response, path)?.find((found) => found !== undefined && found !== null && found !== "");
    if (value !== undefined) matches.push({ kind, value, path });
  }
  return matches;
}

/**
 * The companion files the response names at the Profile's companion paths (advanced.response.companionOutputPaths,
 * SEED-AUDIO-005): for `video` and `audio` (the Catalog's COMPANION_OUTPUT_KINDS), in that order, the first value its path reads. A kind the Profile names no path
 * for, or whose path reads nothing, is left out. The Executor stores each with the result it comes with.
 */
export function companionMatches(response: unknown, companionPaths: unknown): Array<{ kind: "video" | "audio"; value: unknown; path: string }> {
  if (!companionPaths || typeof companionPaths !== "object" || Array.isArray(companionPaths)) return [];
  const matches: Array<{ kind: "video" | "audio"; value: unknown; path: string }> = [];
  for (const kind of ["video", "audio"] as const) {
    const path = (companionPaths as JsonObject)[kind];
    if (typeof path !== "string") continue;
    const value = restrictedJsonPath(response, path)?.find((found) => found !== undefined && found !== null && found !== "");
    if (value !== undefined) matches.push({ kind, value, path });
  }
  return matches;
}

// The first of the paths, in order, that reads a value the test accepts; a path the Executor refuses reads nothing.
function firstPathMatch<T>(response: unknown, paths: unknown, accepts: (value: unknown) => value is T): { value: T; path: string } | undefined {
  if (!Array.isArray(paths)) return undefined;
  for (const path of paths) if (typeof path === "string") {
    const found = restrictedJsonPath(response, path)?.find(accepts);
    if (found !== undefined) return { value: found, path };
  }
  return undefined;
}
