# Cabin Templates

This directory contains templates for creating new cabins in Stardew Valley 1.6 save files.

## Structure

The cabin template extracted from a real 1.6 save file is located at `/cabin-template-1.6.xml` in the project root.

Key elements that must be customized when creating a new cabin:
1. Building `id` - Generate new GUID
2. `skinId` - "Log Cabin", "Stone Cabin", or "Plank Cabin"
3. `tileX` and `tileY` - Position on farm
4. `indoors/uniqueName` - Unique cabin identifier (e.g., "FarmHouse{GUID}")
5. `indoors/farmhand` - Complete farmhand player data
6. `indoors/farmhandReference` - Must match farmhand's UniqueMultiplayerID

## Notes

- The full cabin XML is ~26KB and includes furniture, fridge, and all cabin interior details
- For the Svelte implementation, we'll use a simplified approach:
  1. Parse the template XML file at build time
  2. Convert to JSON structure matching our TypeScript types
  3. Clone and customize at runtime when adding farmhands

## Alternative Approach

Instead of creating cabins from scratch, we could:
1. Require at least one cabin to exist (added in-game)
2. Clone existing cabins when adding new farmhands
3. This is safer and ensures 100% 1.6 compatibility
