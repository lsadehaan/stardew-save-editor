/**
 * Host Switching Logic
 * Ported from C# implementation in stardew-mp-save-editor
 */

import type { Player } from "$types/save";

export interface HostSwitchData {
	// Progress data that stays with the save, not the player
	eventsSeen: string[];
	songsHeard: string[];
	mailReceived: string[];
	secretNotesSeen: number[];
	caveChoice: number;

	// Location data
	homeLocation: string;
	mostRecentBed: { x: number; y: number };

	// House data
	houseUpgradeLevel: number;
}

/**
 * Extract host-specific data from a farmer
 * This is data that should stay with the host role, not the individual player
 */
export function extractHostData(farmer: Player): HostSwitchData {
	return {
		eventsSeen: farmer.eventsSeen?.int || [],
		songsHeard: farmer.songsHeard?.string || [],
		mailReceived: farmer.mailReceived?.string || [],
		secretNotesSeen: farmer.secretNotesSeen?.int || [],
		caveChoice: farmer.caveChoice || 0,
		homeLocation: farmer.homeLocation || "FarmHouse",
		mostRecentBed: {
			x: farmer.mostRecentBed?.X || 0,
			y: farmer.mostRecentBed?.Y || 0,
		},
		houseUpgradeLevel: farmer.houseUpgradeLevel || 0,
	};
}

/**
 * Apply host data to a farmer
 */
export function applyHostData(farmer: Player, data: HostSwitchData): void {
	// Apply progress data
	if (data.eventsSeen.length > 0) {
		farmer.eventsSeen = { int: data.eventsSeen };
	}
	if (data.songsHeard.length > 0) {
		farmer.songsHeard = { string: data.songsHeard };
	}
	if (data.mailReceived.length > 0) {
		farmer.mailReceived = { string: data.mailReceived };
	}
	if (data.secretNotesSeen.length > 0) {
		farmer.secretNotesSeen = { int: data.secretNotesSeen };
	}

	farmer.caveChoice = data.caveChoice;
	farmer.homeLocation = data.homeLocation;
	farmer.mostRecentBed = {
		X: data.mostRecentBed.x,
		Y: data.mostRecentBed.y,
	};
	farmer.houseUpgradeLevel = data.houseUpgradeLevel;
}

/**
 * Merge progress data from two farmers
 * Used when switching host to preserve both players' progress
 */
export function mergeProgressData(
	current: HostSwitchData,
	incoming: HostSwitchData,
): HostSwitchData {
	return {
		// Combine events seen by both players
		eventsSeen: [
			...new Set([...current.eventsSeen, ...incoming.eventsSeen]),
		],
		songsHeard: [
			...new Set([...current.songsHeard, ...incoming.songsHeard]),
		],
		mailReceived: [
			...new Set([...current.mailReceived, ...incoming.mailReceived]),
		],
		secretNotesSeen: [
			...new Set([...current.secretNotesSeen, ...incoming.secretNotesSeen]),
		],
		// Keep current host's choices
		caveChoice: current.caveChoice,
		homeLocation: current.homeLocation,
		mostRecentBed: current.mostRecentBed,
		houseUpgradeLevel: current.houseUpgradeLevel,
	};
}
