import { CommunityBundles } from "$lib/proxies/CommunityBundles.svelte";
import { Farmer } from "$lib/proxies/Farmer.svelte";
import { GameLocation } from "$lib/proxies/GameLocation.svelte";
import { type DataProxy, Raw } from ".";

export class SaveProxy implements DataProxy<SaveFile> {
	public [Raw]: SaveFile;

	// Reactive index of current player
	private index = $state(0);

	// Cached reactive arrays
	public players: Farmer[];
	public locations: GameLocation[];
	public farm: GameLocation | undefined; // derived
	public player: Farmer; // current player derived

	// Simple scalar reactive fields
	public goldenWalnuts: number;
	public deepestMineLevel: number;

	public communityBundles: CommunityBundles | undefined; // derived

	get raw() {
		return this[Raw];
	}

	constructor(data: SaveFile) {
		const gameVersion = data.SaveGame.gameVersion as string | undefined;
		if (!["1.6"].some((v) => gameVersion?.startsWith(v)))
			throw new Error(`Unsupported game version: ${gameVersion}`);
		this[Raw] = data;

		this.players = $state(this.buildPlayers());
		$effect(() => this.syncPlayers());
		this.player = $derived.by(() => {
			const p = this.players[this.index];
			if (!p) throw new Error("Player not found at current index");
			return p;
		});

		this.locations = $state(
			this[Raw].SaveGame.locations.GameLocation.map((l) => new GameLocation(l)),
		);
		$effect(() => {
			this[Raw].SaveGame.locations.GameLocation = this.locations.map(
				(l) => l[Raw],
			);
		});

		this.farm = $derived.by(() =>
			this.locations.find((l) => l[Raw].name === "Farm"),
		);
		this.communityBundles = new CommunityBundles(this);

		this.goldenWalnuts = $state(this[Raw].SaveGame.goldenWalnuts ?? 0);
		$effect(() => {
			this[Raw].SaveGame.goldenWalnuts = this.goldenWalnuts;
		});

		this.deepestMineLevel = $state(
			this[Raw].SaveGame.player.deepestMineLevel ?? 0,
		);
		$effect(() => {
			this[Raw].SaveGame.player.deepestMineLevel = this.deepestMineLevel;
		});
	}

	// Build initial Farmer proxy list
	private buildPlayers(): Farmer[] {
		const unfiltered =
			this[Raw].SaveGame.farmhands === ""
				? []
				: this[Raw].SaveGame.farmhands.Farmer;
		const farmhands = unfiltered.filter(
			(f): f is typeof f => f !== undefined && f.name?.trim() !== "",
		);
		return [this[Raw].SaveGame.player, ...farmhands].map((p) => new Farmer(p));
	}

	private syncPlayers() {
		const main = this.players[0];
		if (!main) return;
		const orig =
			this[Raw].SaveGame.farmhands === ""
				? []
				: this[Raw].SaveGame.farmhands.Farmer;
		const newFarmhands = orig.map((origRaw, i) => {
			if (!origRaw.name?.trim()) return origRaw; // preserve ghost
			const repl = this.players[i + 1]?.[Raw];
			return repl ?? origRaw;
		});
		// Append any newly added farmhands beyond original length
		for (let i = orig.length + 1; i < this.players.length; i++) {
			const raw = this.players[i]?.[Raw];
			if (raw) newFarmhands.push(raw);
		}
		this[Raw].SaveGame.player = main[Raw];
		this[Raw].SaveGame.farmhands = { Farmer: newFarmhands };
	}

	public nextFarmer() {
		this.index = (this.index + 1) % this.players.length;
	}
	public prevFarmer() {
		this.index = (this.index - 1 + this.players.length) % this.players.length;
	}

	// To mutate farm location externally, provide a helper
	public setFarm(f: GameLocation) {
		if (!f) throw new Error("Farm is required");
		const idx = this.locations.findIndex((l) => l[Raw].name === "Farm");
		if (idx === -1) throw new Error("Farm not found");
		this.locations[idx] = f;
	}

	/**
	 * Switch which player is the host
	 * Swaps player data between the main player (index 0) and a farmhand
	 * @param farmhandIndex Index of farmhand to make the new host (must be > 0)
	 */
	public switchHost(farmhandIndex: number): void {
		if (farmhandIndex <= 0 || farmhandIndex >= this.players.length) {
			throw new Error(`Invalid farmhand index: ${farmhandIndex}`);
		}

		// Import host switching utilities
		const { extractHostData, applyHostData, mergeProgressData } = require(
			"$lib/utils/hostSwitch",
		);

		const currentHost = this.players[0];
		const newHost = this.players[farmhandIndex];

		if (!currentHost || !newHost) {
			throw new Error("Players not found");
		}

		// Extract host-specific data from both players
		const currentHostData = extractHostData(currentHost[Raw]);
		const newHostData = extractHostData(newHost[Raw]);

		// Merge progress data (events, mail, etc.)
		const mergedData = mergeProgressData(currentHostData, newHostData);

		// Swap home locations (farmhouse <-> cabin)
		const tempHomeLocation = currentHost[Raw].homeLocation;
		currentHost[Raw].homeLocation = newHost[Raw].homeLocation;
		newHost[Raw].homeLocation = tempHomeLocation;

		// Apply merged host data to new host
		applyHostData(newHost[Raw], mergedData);

		// Apply old host data to the demoted player (keep their personal progress)
		applyHostData(currentHost[Raw], currentHostData);

		// Swap positions in the players array
		[this.players[0], this.players[farmhandIndex]] = [
			this.players[farmhandIndex]!,
			this.players[0]!,
		];

		// Reset to view the new host
		this.index = 0;

		// Note: NPC location swapping would happen here in full implementation
		// This requires finding all NPCs in farmhouse/cabin and swapping their locations
		// TODO: Implement NPC location swapping (see C# SaveGame.SwitchHost)
	}

	/**
	 * Remove a farmhand from the game
	 * @param farmhandIndex Index of farmhand to remove (must be > 0)
	 */
	public removeFarmhand(farmhandIndex: number): void {
		if (farmhandIndex <= 0 || farmhandIndex >= this.players.length) {
			throw new Error(`Invalid farmhand index: ${farmhandIndex}`);
		}

		// Remove from players array
		this.players.splice(farmhandIndex, 1);

		// Find and remove associated cabin
		const farmhand = this.players[farmhandIndex];
		if (farmhand && this.farm) {
			const cabinHomeLocation = farmhand[Raw].homeLocation;
			const farmRaw = this.farm[Raw];

			if (farmRaw.buildings?.Building) {
				const cabinIndex = farmRaw.buildings.Building.findIndex(
					(b) =>
						b.buildingType === "Cabin" &&
						b.indoors?.uniqueName === cabinHomeLocation,
				);

				if (cabinIndex !== -1) {
					farmRaw.buildings.Building.splice(cabinIndex, 1);
				}
			}
		}

		// Adjust current player index if needed
		if (this.index >= farmhandIndex) {
			this.index = Math.max(0, this.index - 1);
		}
	}

	/**
	 * NOTE: Add farmhand functionality is not fully implemented yet.
	 * Creating cabins from scratch requires a complete 1.6 cabin template.
	 *
	 * For now, this is a placeholder that throws an error with instructions.
	 * To implement this fully:
	 * 1. Parse cabin-template-1.6.xml to JSON
	 * 2. Clone the template
	 * 3. Customize all required fields (IDs, position, farmhand data, etc.)
	 * 4. Add to farm buildings array
	 *
	 * Alternative: Clone an existing cabin instead of creating from scratch
	 */
	public addFarmhand(_cabinType?: string): Farmer {
		throw new Error(
			"Add farmhand is not yet implemented. " +
				"To add farmhands, either: " +
				"1. Use the C# tool (stardew-mp-save-editor) to add cabins, then use this editor to modify farmhand data, OR " +
				"2. Add a cabin in-game first, then this editor can help manage the farmhand data",
		);

		// TODO: Full implementation would:
		// 1. Find valid placement using findCabinPlacement()
		// 2. Generate unique IDs using generateCabinGuid() and generateUniqueMultiplayerID()
		// 3. Clone cabin template
		// 4. Create new farmhand with blank/default data
		// 5. Link farmhand to cabin via homeLocation and farmhandReference
		// 6. Add building to farm.buildings
		// 7. Add farmhand to players array
		// 8. Return new Farmer proxy
	}
}
