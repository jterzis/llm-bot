import TTLCache from "@isaacs/ttlcache";

// Context storage configuration
// JavaScript's setTimeout max value is ~2.147 billion ms (24.8 days / 596 hours)
const MAX_SAFE_TIMEOUT_MS = 2147483647; // 2^31 - 1
const MAX_SAFE_TIMEOUT_HOURS = Math.floor(
  MAX_SAFE_TIMEOUT_MS / (60 * 60 * 1000)
); // ~596 hours
const CONTEXT_TTL_HOURS = parseInt(
  process.env.CONTEXT_TTL_HOURS || String(MAX_SAFE_TIMEOUT_HOURS),
  10
);
const REQUESTED_TTL_MS = CONTEXT_TTL_HOURS * 60 * 60 * 1000;
// Cap TTL to maximum safe timeout value to prevent overflow
export const CONTEXT_TTL_MS = Math.min(REQUESTED_TTL_MS, MAX_SAFE_TIMEOUT_MS);
export const MAX_CONTEXT_ENTRIES = 50000;

// TTL-based cache for threaded conversations
export const contextMap = new TTLCache<string, string>({
  max: MAX_CONTEXT_ENTRIES,
  ttl: CONTEXT_TTL_MS,
  checkAgeOnGet: true, // Automatically return undefined for expired entries
});

// Helper function to add context (TTLCache handles size limits automatically)
export function addContext(eventId: string, message: string): void {
  contextMap.set(eventId, message);
}
