export type CatalogDefinitionSummary = {
  status: "VALID";
  referencedFiles: string[];
  bundleId: string;
  bundleVersion: string;
  providers: number;
  channels: number;
  models: number;
  openapiContracts: number;
  adapterProfiles: number;
};
export declare function validateCatalogDefinitions(read: (file: string) => unknown, options?: { tag?: string; partial?: boolean }): CatalogDefinitionSummary;
/** The first problem of a model's `mediaConstraints` (named `location` in the message), or undefined when they are valid. */
export declare function mediaConstraintsIssue(value: unknown, location?: string): string | undefined;
export declare function referenceLimitsIssue(value: unknown, location?: string): string | undefined;
/** The request body field a contract marks `x-canvas-credential: true`, or why the marking is invalid; `resolve` follows a local $ref. */
export declare function credentialBodyField(schema: unknown, resolve?: (value: unknown) => unknown): { field?: string; issue?: string };
/** The first invalid credential field marking of an OpenAPI document, or undefined. */
export declare function credentialBodyFieldIssue(document: unknown): string | undefined;
/** Why an operation's path cannot serve its role, or null. */
export declare function operationPathIssue(endpoint: string, role: "submit" | "submitWithImages" | "poll" | "prepareAsset" | "pollAsset", taskIdOutsidePath?: boolean): string | null;
/** Why the query operation cannot carry a Profile's pollBody (GET, or no JSON request body), or undefined. */
export declare function pollBodyOperationIssue(document: unknown, operationId: string): string | undefined;
/** Every template of a Profile, with the operation role whose request it builds and whether it is that request's body. */
export declare function profileTemplateLocations(profile: unknown): Array<{ template: unknown; path: string; role: "submit" | "submitWithImages" | "poll" | "prepareAsset"; body: boolean }>;
/** Why a Profile cannot send the key its contract takes in a request body field (no securityScheme, or a template writing the field), or undefined. */
export declare function profileCredentialIssue(document: unknown, profile: unknown): string | undefined;
export declare function modelLimitedFieldIssue(document: unknown, profile: unknown): string | undefined;
export declare function modelMediaDeliveryIssue(capability: string, referenceLimits: unknown, profile: unknown): string | undefined;
export declare function adaptiveAspectRatioIssue(document: unknown, profile: unknown, paramSchema: unknown): string | undefined;
export declare function promptMinimumIssue(referenceLimits: unknown, location?: string): string | undefined;
/** The first problem of a Profile's `advanced.request.pollBody`, or undefined when it is valid or absent. */
export declare function pollBodyIssue(value: unknown, location?: string): string | undefined;
/** The first problem of the `businessCode` of a Profile's `advanced.response`, streaming included, or undefined when it is valid or absent. */
export declare function businessCodeIssue(response: unknown, responseLocation?: string): string | undefined;
export declare function responsePathsIssue(response: unknown, responseLocation?: string): string | undefined;
export declare const COMPANION_OUTPUT_KINDS: readonly ("video" | "audio")[];
export type SubmitRetry = { maxRetries: number; delayMs: number; when: { anyBusinessCode?: true; businessCodes?: Array<string | number>; httpStatuses?: number[] } };
/** The inclusive ranges of `submitRetry.maxRetries` and `submitRetry.delayMs`. */
export declare const SUBMIT_RETRY_LIMITS: Readonly<{ maxRetries: [number, number]; delayMs: [number, number] }>;
/** The first problem of a Profile's `advanced.request.submitRetry` (`response` is its `advanced.response`), or undefined when it is valid or absent. */
export declare function submitRetryIssue(value: unknown, response: unknown, location?: string): string | undefined;
/** Whether `submitRetry` sends a refused submission again: `when` names its code or HTTP status, and it names no upstream task. */
export declare function submitRetryNamesRefusal(submitRetry: SubmitRetry | undefined, refusal: { httpStatus?: number | undefined; refusedCode?: string | undefined; upstreamTaskId?: string | null | undefined }): boolean;
/** The code by which an upstream answer refuses the request, or undefined when the answer has none or a success code. */
export declare function refusedBusinessCode(answer: unknown, businessCode: { path: string; success: Array<string | number> } | undefined): string | undefined;
/** The first structural problem of one model definition of models.json, or undefined when its structure is valid. */
export declare function modelDefinitionIssue(model: unknown): string | undefined;
/** The longest note on how to write a model's prompt (`release.publicInteraction.promptGuide`). */
export declare const PROMPT_GUIDE_MAX_CHARACTERS: number;
