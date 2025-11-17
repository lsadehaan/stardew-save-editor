/**
 * Cabin Placement Algorithm
 * Ported from C# implementation in stardew-mp-save-editor
 */

import type { Building, GameLocation } from "$types/save";

export interface Rect {
	x: number;
	y: number;
	width: number;
	height: number;
}

export interface Position {
	x: number;
	y: number;
}

/**
 * Find a valid position for placing a cabin on the farm
 * @param farm The farm location
 * @param cabinSize Size of the cabin (width x height in tiles)
 * @returns Valid position or null if no space available
 */
export function findCabinPlacement(
	farm: GameLocation,
	cabinSize: { width: number; height: number },
): Position | null {
	const existingBuildings = farm[Symbol.for("RAW")]?.buildings?.Building || [];

	// Define optimal placement zone (from C# implementation)
	const optimalZone = {
		minX: 33,
		maxX: 57,
		minY: 10,
		maxY: 17,
	};

	// Try optimal zone first
	const optimalPos = findSpaceInZone(
		existingBuildings,
		cabinSize,
		optimalZone,
	);
	if (optimalPos) return optimalPos;

	// Fall back to full farm scan
	// Farm boundaries vary by farm type, use generous bounds
	const fullFarm = {
		minX: 7,
		maxX: 67,
		minY: 10,
		maxY: 54,
	};

	return findSpaceInZone(existingBuildings, cabinSize, fullFarm);
}

/**
 * Find space within a specific zone
 */
function findSpaceInZone(
	buildings: Building[],
	cabinSize: { width: number; height: number},
	zone: { minX: number; maxX: number; minY: number; maxY: number },
): Position | null {
	// Scan through the zone looking for valid placement
	for (let y = zone.minY; y <= zone.maxY - cabinSize.height; y++) {
		for (let x = zone.minX; x <= zone.maxX - cabinSize.width; x++) {
			const testRect: Rect = {
				x,
				y,
				width: cabinSize.width,
				height: cabinSize.height,
			};

			if (!hasCollision(buildings, testRect)) {
				return { x, y };
			}
		}
	}

	return null;
}

/**
 * Check if a rectangle collides with any existing buildings
 */
function hasCollision(buildings: Building[], testRect: Rect): boolean {
	for (const building of buildings) {
		const buildingRect: Rect = {
			x: building.tileX,
			y: building.tileY,
			width: building.tilesWide,
			height: building.tilesHigh,
		};

		if (rectanglesOverlap(testRect, buildingRect)) {
			return true;
		}
	}

	return false;
}

/**
 * Check if two rectangles overlap
 */
function rectanglesOverlap(a: Rect, b: Rect): boolean {
	return !(
		a.x + a.width <= b.x ||
		b.x + b.width <= a.x ||
		a.y + a.height <= b.y ||
		b.y + b.height <= a.y
	);
}
