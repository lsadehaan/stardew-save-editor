/**
 * ID Generation utilities for creating unique identifiers for farmhands and cabins
 */

/**
 * Generate a unique multiplayer ID for a farmhand
 * Mimics the C# implementation which generates a random 64-bit integer
 * JavaScript's Number.MAX_SAFE_INTEGER is 2^53-1, which is sufficient for uniqueness
 */
export function generateUniqueMultiplayerID(): number {
	return Math.floor(Math.random() * Number.MAX_SAFE_INTEGER);
}

/**
 * Generate a GUID-like string for cabin unique name
 * Format: "Cabin{GUID}" to match the C# implementation
 */
export function generateCabinGuid(): string {
	return `Cabin${crypto.randomUUID()}`;
}
