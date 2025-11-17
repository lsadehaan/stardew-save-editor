import { CommunityBundles } from "$lib/proxies/CommunityBundles.svelte";
import { Farmer } from "$lib/proxies/Farmer.svelte";
import { GameLocation } from "$lib/proxies/GameLocation.svelte";
import { type DataProxy, Raw } from ".";
import { findCabinPlacement } from "$lib/utils/cabinPlacement";
import { generateCabinGuid, generateUniqueMultiplayerID } from "$lib/utils/idGenerator";
import { extractHostData, applyHostData, mergeProgressData } from "$lib/utils/hostSwitch";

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

		// Use imported host switching utilities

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

		// Override homeLocation in merged data to be "FarmHouse" (new host gets farmhouse)
		mergedData.homeLocation = "FarmHouse";

		// Override homeLocation in currentHostData to be the cabin (demoted host gets cabin)
		currentHostData.homeLocation = newHostData.homeLocation;

		// Apply merged host data to new host
		applyHostData(newHost[Raw], mergedData);

		// Apply data to demoted player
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

		// Get farmhand reference BEFORE removing from array
		const farmhand = this.players[farmhandIndex];
		const cabinHomeLocation = farmhand?.[Raw].homeLocation;

		// Remove from players array
		this.players.splice(farmhandIndex, 1);

		// Remove associated cabin from farm
		if (cabinHomeLocation && this.farm) {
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

		// Remove from root farmhands array in raw save data
		if (farmhand && this[Raw].SaveGame.farmhands !== "") {
			const farmhandMultiplayerId = farmhand[Raw].UniqueMultiplayerID;
			const farmhandsArray = this[Raw].SaveGame.farmhands.Farmer;

			if (Array.isArray(farmhandsArray)) {
				const farmhandRawIndex = farmhandsArray.findIndex(
					(f) => f.UniqueMultiplayerID === farmhandMultiplayerId
				);

				if (farmhandRawIndex !== -1) {
					farmhandsArray.splice(farmhandRawIndex, 1);
				}
			}
		}

		// Adjust current player index if needed
		if (this.index >= farmhandIndex) {
			this.index = Math.max(0, this.index - 1);
		}
	}

	/**
	 * Add a new farmhand with cabin
	 * Clones an existing cabin structure and creates a new farmhand
	 * @param cabinType Type of cabin ("Log Cabin", "Stone Cabin", "Plank Cabin", or omit to clone existing)
	 * @returns New Farmer proxy or throws error if no space/cabins available
	 */
	public addFarmhand(cabinType?: string): Farmer {
		if (!this.farm) {
			throw new Error("Farm location not found");
		}

		const farmRaw = this.farm[Raw];

		// Find an existing cabin to clone
		const existingCabins = farmRaw.buildings?.Building?.filter(
			(b) => b.buildingType === "Cabin" && b.indoors,
		);

		if (!existingCabins || existingCabins.length === 0) {
			throw new Error(
				"No existing cabins found to clone. Please add at least one cabin in-game first, then use this tool to add more farmhands.",
			);
		}

		// Use the first cabin as template
		const templateCabin = existingCabins[0]!;

		// Find valid placement (using imported utilities)
		const cabinSize = {
			width: templateCabin.tilesWide,
			height: templateCabin.tilesHigh,
		};
		const position = findCabinPlacement(this.farm, cabinSize);

		if (!position) {
			throw new Error(
				"No valid space found on farm for new cabin. Try removing some buildings or objects first.",
			);
		}

		// Generate unique IDs
		const cabinUniqueName = generateCabinGuid();
		const farmhandID = generateUniqueMultiplayerID();

		// Clone the cabin building (deep clone)
		const newCabin = JSON.parse(JSON.stringify(templateCabin));

		// Customize cabin
		newCabin.id = crypto.randomUUID();
		newCabin.tileX = position.x;
		newCabin.tileY = position.y;

		// Set cabin type if specified (skinId determines appearance)
		if (cabinType) {
			newCabin.skinId = { string: cabinType };
		}
		// Ensure buildingType is always "Cabin"
		newCabin.buildingType = "Cabin";

		// Update cabin interior
		if (newCabin.indoors) {
			newCabin.indoors.uniqueName = cabinUniqueName;
			newCabin.indoors.farmhandReference = farmhandID;

			// Clear furniture ownership
			// Furniture can be an object with Furniture property (single or array)
			if (newCabin.indoors.furniture) {
				const furnitureItems = newCabin.indoors.furniture.Furniture;
				if (furnitureItems) {
					// Could be single object or array
					const itemsArray = Array.isArray(furnitureItems) ? furnitureItems : [furnitureItems];
					for (const item of itemsArray) {
						if (item && typeof item === "object") {
							item.owner = 0;
						}
					}
				}
			}

			// Clear fridge contents
			if (newCabin.indoors.fridge?.items?.Item) {
				const items = newCabin.indoors.fridge.items.Item;
				if (Array.isArray(items)) {
					newCabin.indoors.fridge.items.Item = items.map(() => ({
						"@_xsi:nil": "true",
					}));
				}
			}
		}

		// Create new farmhand based on host
		const host = this.players[0];
		if (!host) {
			throw new Error("Host player not found");
		}

		// Clone host data for new farmhand
		const newFarmhandData = JSON.parse(JSON.stringify(host[Raw]));

		// Customize farmhand
		newFarmhandData.name = "New Farmhand";
		newFarmhandData.UniqueMultiplayerID = farmhandID;
		newFarmhandData.homeLocation = cabinUniqueName;
		newFarmhandData.farmName = host[Raw].farmName; // Same farm name as host
		newFarmhandData.money = 500; // Starting money

		// Clear personal data
		newFarmhandData.eventsSeen = { int: [] };
		newFarmhandData.songsHeard = { string: [] };
		newFarmhandData.mailReceived = { string: [] };
		newFarmhandData.secretNotesSeen = { int: [] };
		newFarmhandData.achievements = { int: [] };
		newFarmhandData.specialItems = { int: [] };
		newFarmhandData.specialBigCraftables = { int: [] };
		newFarmhandData.fishCaught = "";
		newFarmhandData.archaeologyFound = "";
		newFarmhandData.mineralsFound = "";
		newFarmhandData.recipesCooked = "";

		// Reset skills (6 skills: farming, fishing, foraging, mining, combat, luck)
		if (newFarmhandData.experiencePoints?.int) {
			for (let i = 0; i < newFarmhandData.experiencePoints.int.length; i++) {
				newFarmhandData.experiencePoints.int[i] = 0;
			}
		}

		// Clear inventory
		if (newFarmhandData.items?.Item) {
			newFarmhandData.items.Item = newFarmhandData.items.Item.map(() => ({
				"@_xsi:nil": "true",
			}));
		}

		// Add cabin to farm
		if (!farmRaw.buildings) {
			farmRaw.buildings = { Building: [] };
		}
		if (!farmRaw.buildings.Building) {
			farmRaw.buildings.Building = [];
		}
		farmRaw.buildings.Building.push(newCabin);

		// Add farmhand to save
		if (this[Raw].SaveGame.farmhands === "") {
			this[Raw].SaveGame.farmhands = { Farmer: [] };
		}
		this[Raw].SaveGame.farmhands.Farmer.push(newFarmhandData);

		// Create Farmer proxy inside an effect root to establish reactive context
		// This is the same pattern used by SaveManager when loading saves
		let newFarmer: Farmer | undefined;
		const cleanup = $effect.root(() => {
			newFarmer = new Farmer(newFarmhandData);
		});

		// Dispose the effect root immediately since we don't need ongoing reactivity
		// The Farmer's own effects are independent
		cleanup();

		if (!newFarmer) {
			throw new Error("Failed to create new farmhand");
		}

		this.players.push(newFarmer);
		return newFarmer;
	}
}
