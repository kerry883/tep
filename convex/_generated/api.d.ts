/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as events from "../events.js";
import type * as internal_ingest from "../internal/ingest.js";
import type * as internal_normalizer from "../internal/normalizer.js";
import type * as internal_vectorSync from "../internal/vectorSync.js";
import type * as scrapers_confsTech from "../scrapers/confsTech.js";
import type * as scrapers_devpost from "../scrapers/devpost.js";
import type * as scrapers_luma from "../scrapers/luma.js";
import type * as scrapers_meetup from "../scrapers/meetup.js";
import type * as scrapers_mlh from "../scrapers/mlh.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  events: typeof events;
  "internal/ingest": typeof internal_ingest;
  "internal/normalizer": typeof internal_normalizer;
  "internal/vectorSync": typeof internal_vectorSync;
  "scrapers/confsTech": typeof scrapers_confsTech;
  "scrapers/devpost": typeof scrapers_devpost;
  "scrapers/luma": typeof scrapers_luma;
  "scrapers/meetup": typeof scrapers_meetup;
  "scrapers/mlh": typeof scrapers_mlh;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
