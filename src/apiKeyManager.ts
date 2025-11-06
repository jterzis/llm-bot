import OpenAI from "openai";
import TTLCache from "@isaacs/ttlcache";

// Storage for custom API keys per channel
const channelKeys = new Map<string, string>();

// Client pool with TTL to prevent memory leaks
const CLIENT_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const clientPool = new TTLCache<string, OpenAI>({
  max: 100,
  ttl: CLIENT_TTL_MS,
});

// Default client from environment
const defaultClient = new OpenAI();

// Get OpenAI client for a channel (with fallback to default)
export function getOpenAIClient(channelId: string): OpenAI {
  const customKey = channelKeys.get(channelId);

  if (!customKey) {
    return defaultClient;
  }

  let client = clientPool.get(channelId);
  if (!client) {
    client = new OpenAI({ apiKey: customKey });
    clientPool.set(channelId, client);
  }

  return client;
}

// Validate API key format
export function isValidAPIKeyFormat(apiKey: string): boolean {
  // Allow sk- prefix with alphanumeric, hyphens, and underscores
  // Supports all OpenAI key formats: sk-, sk-proj-, sk-svcacct-, etc.
  return /^sk-[a-zA-Z0-9_-]{20,}$/.test(apiKey);
}

// Store API key for a channel
export function setChannelAPIKey(channelId: string, apiKey: string): void {
  channelKeys.set(channelId, apiKey);
  // Clear cached client so new one is created with new key
  clientPool.delete(channelId);
}

// Remove channel-specific API key
export function removeChannelAPIKey(channelId: string): boolean {
  const existed = channelKeys.delete(channelId);
  clientPool.delete(channelId);
  return existed;
}

// Get masked version of key for display
export function getMaskedKey(apiKey: string): string {
  if (apiKey.length <= 8) return "sk-...";
  return `sk-...${apiKey.slice(-4)}`;
}

// Check if channel has custom key
export function hasCustomKey(channelId: string): boolean {
  return channelKeys.has(channelId);
}
