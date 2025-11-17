<script lang="ts">
	import { getSaveManager } from "$lib/SaveManager.svelte";
	import { getToastManager, Toast } from "$lib/ToastManager.svelte";
	import UiContainer from "$lib/ui/UIContainer.svelte";
	import UiContainerSmall from "$lib/ui/UIContainerSmall.svelte";
	import UiButton from "$lib/ui/UIButton.svelte";
	import Profiles from "./Profiles.svelte";

	const save = getSaveManager().save;
	if (!save) throw new Error("No save data found");

	const toastManager = getToastManager();

	// Dialog state
	let showAddDialog = $state(false);
	let showSwitchDialog = $state(false);
	let showRemoveDialog = $state(false);
	let selectedFarmhandIndex = $state(0);
	let selectedCabinType = $state("Log Cabin");
	let newFarmhandName = $state("New Farmhand");

	const cabinTypes = ["Log Cabin", "Stone Cabin", "Plank Cabin"];

	function handleAddFarmhand() {
		newFarmhandName = "New Farmhand"; // Reset to default
		showAddDialog = true;
	}

	function confirmAddFarmhand() {
		try {
			const newFarmer = save.addFarmhand(selectedCabinType);
			// Set the name after creation
			newFarmer.name = newFarmhandName;
			showAddDialog = false;
			toastManager.add(new Toast(`Farmhand "${newFarmer.name}" added successfully!`, "success"));
		} catch (error) {
			const message = error instanceof Error ? error.message : "Unknown error occurred";
			toastManager.add(new Toast(`Failed to add farmhand: ${message}`, "failure"));
			console.error("Failed to add farmhand:", error);
		}
	}

	function handleSwitchHost(index: number, name: string) {
		selectedFarmhandIndex = index;
		showSwitchDialog = true;
	}

	function confirmSwitchHost() {
		try {
			const newHostName = save.players[selectedFarmhandIndex]?.name || "Unknown";
			save.switchHost(selectedFarmhandIndex);
			showSwitchDialog = false;
			toastManager.add(new Toast(`${newHostName} is now the host!`, "success"));
		} catch (error) {
			const message = error instanceof Error ? error.message : "Unknown error occurred";
			toastManager.add(new Toast(`Failed to switch host: ${message}`, "failure"));
			console.error("Failed to switch host:", error);
		}
	}

	function handleRemoveFarmhand(index: number) {
		selectedFarmhandIndex = index;
		showRemoveDialog = true;
	}

	function confirmRemoveFarmhand() {
		try {
			const farmhandName = save.players[selectedFarmhandIndex]?.name || "Unknown";
			save.removeFarmhand(selectedFarmhandIndex);
			showRemoveDialog = false;
			toastManager.add(new Toast(`Farmhand "${farmhandName}" removed successfully`, "success"));
		} catch (error) {
			const message = error instanceof Error ? error.message : "Unknown error occurred";
			toastManager.add(new Toast(`Failed to remove farmhand: ${message}`, "failure"));
			console.error("Failed to remove farmhand:", error);
		}
	}

	function cancelDialog() {
		showAddDialog = false;
		showSwitchDialog = false;
		showRemoveDialog = false;
	}
</script>

<UiContainer>
	<div class="header">
		<h2>Manage Your Farmhands</h2>
		<UiButton onclick={handleAddFarmhand} alt="Add a new farmhand">
			<span class="button-text">+ Add Farmhand</span>
		</UiButton>
	</div>

	<p class="subtitle">Drag and drop to reorder your farmhands. The first player is always the host.</p>

	<div class="wrapper">
		<UiContainerSmall>
			<Profiles
				bind:farmers={save.players}
				save={save}
				onSwitchHost={handleSwitchHost}
				onRemoveFarmhand={handleRemoveFarmhand}
			/>
		</UiContainerSmall>
	</div>
</UiContainer>

<!-- Add Farmhand Dialog -->
{#if showAddDialog}
	<div class="dialog-overlay" onclick={cancelDialog} role="presentation">
		<div class="dialog" onclick={(e) => e.stopPropagation()} role="dialog" aria-labelledby="add-dialog-title">
			<UiContainer>
				<h3 id="add-dialog-title">Add New Farmhand</h3>

				<label for="farmhand-name">Farmhand Name:</label>
				<input
					id="farmhand-name"
					type="text"
					bind:value={newFarmhandName}
					placeholder="Enter farmhand name"
					class="name-input"
				/>

				<p>Select the type of cabin to create:</p>

				<div class="cabin-selector">
					{#each cabinTypes as cabinType}
						<label class="cabin-option">
							<input
								type="radio"
								name="cabin-type"
								value={cabinType}
								bind:group={selectedCabinType}
							/>
							<span>{cabinType}</span>
						</label>
					{/each}
				</div>

				<p class="warning">
					<strong>Note:</strong> This requires at least one cabin to exist in your save.
					If you haven't added a cabin yet, add one in-game first.
				</p>

				<div class="dialog-actions">
					<UiButton onclick={confirmAddFarmhand} alt="Confirm add farmhand">
						<span class="button-text">Add Farmhand</span>
					</UiButton>
					<UiButton onclick={cancelDialog} alt="Cancel">
						<span class="button-text">Cancel</span>
					</UiButton>
				</div>
			</UiContainer>
		</div>
	</div>
{/if}

<!-- Switch Host Dialog -->
{#if showSwitchDialog}
	<div class="dialog-overlay" onclick={cancelDialog} role="presentation">
		<div class="dialog" onclick={(e) => e.stopPropagation()} role="dialog" aria-labelledby="switch-dialog-title">
			<UiContainer>
				<h3 id="switch-dialog-title">Switch Host Player</h3>
				<p>
					Are you sure you want to make <strong>{save.players[selectedFarmhandIndex]?.name}</strong> the new host?
				</p>
				<p class="warning">
					This will:
				</p>
				<ul>
					<li>Swap the farmhouse and cabin between the current host and this farmhand</li>
					<li>Merge progress data (events, mail, songs) from both players</li>
					<li>Preserve each player's personal data (skills, inventory, relationships)</li>
				</ul>

				<div class="dialog-actions">
					<UiButton onclick={confirmSwitchHost} alt="Confirm switch host">
						<span class="button-text">Switch Host</span>
					</UiButton>
					<UiButton onclick={cancelDialog} alt="Cancel">
						<span class="button-text">Cancel</span>
					</UiButton>
				</div>
			</UiContainer>
		</div>
	</div>
{/if}

<!-- Remove Farmhand Dialog -->
{#if showRemoveDialog}
	<div class="dialog-overlay" onclick={cancelDialog} role="presentation">
		<div class="dialog" onclick={(e) => e.stopPropagation()} role="dialog" aria-labelledby="remove-dialog-title">
			<UiContainer>
				<h3 id="remove-dialog-title">Remove Farmhand</h3>
				<p>
					Are you sure you want to remove <strong>{save.players[selectedFarmhandIndex]?.name}</strong>?
				</p>
				<p class="warning">
					<strong>Warning:</strong> This will permanently delete this farmhand and their cabin.
					This action cannot be undone!
				</p>

				<div class="dialog-actions">
					<UiButton onclick={confirmRemoveFarmhand} alt="Confirm remove farmhand">
						<span class="button-text">Remove Farmhand</span>
					</UiButton>
					<UiButton onclick={cancelDialog} alt="Cancel">
						<span class="button-text">Cancel</span>
					</UiButton>
				</div>
			</UiContainer>
		</div>
	</div>
{/if}

<style>
	.header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 1em;
		gap: 1rem;
		flex-wrap: wrap;
	}

	h2 {
		font-size: large;
		margin: 0;
		padding: 0;
	}

	.subtitle {
		text-align: center;
		margin-bottom: 1em;
		font-style: italic;
		opacity: 0.9;
	}

	.button-text {
		padding: 0 0.5em;
	}

	.wrapper {
		display: flex;
		width: 100%;
		justify-content: center;
	}

	/* Dialog styles */
	.dialog-overlay {
		position: fixed;
		top: 0;
		left: 0;
		right: 0;
		bottom: 0;
		background: rgba(0, 0, 0, 0.7);
		display: flex;
		justify-content: center;
		align-items: center;
		z-index: 1000;
		padding: 1rem;
	}

	.dialog {
		max-width: 600px;
		width: 100%;
		max-height: 90vh;
		overflow-y: auto;
	}

	.dialog h3 {
		margin-top: 0;
		font-size: 1.2em;
	}

	.dialog p {
		margin: 0.5em 0;
	}

	.dialog ul {
		margin: 0.5em 0;
		padding-left: 1.5em;
	}

	.dialog li {
		margin: 0.3em 0;
	}

	.dialog label {
		display: block;
		margin-bottom: 0.5rem;
		font-weight: bold;
	}

	.name-input {
		width: 100%;
		padding: 0.5rem;
		margin-bottom: 1rem;
		border: 2px solid #6f3b31;
		border-radius: 4px;
		background-color: rgba(255, 255, 255, 0.9);
		font-size: 1rem;
		box-sizing: border-box;
	}

	.name-input:focus {
		outline: none;
		border-color: #8b4f3f;
		background-color: rgba(255, 255, 255, 1);
	}

	.cabin-selector {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		margin: 1rem 0;
	}

	.cabin-option {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		cursor: pointer;
		padding: 0.5rem;
		border: 2px solid #6f3b31;
		border-radius: 4px;
		transition: background-color 0.2s;
	}

	.cabin-option:hover {
		background-color: rgba(255, 255, 255, 0.1);
	}

	.cabin-option input[type="radio"] {
		cursor: pointer;
	}

	.warning {
		background-color: rgba(255, 200, 0, 0.2);
		border: 2px solid rgba(255, 200, 0, 0.5);
		border-radius: 4px;
		padding: 0.75rem;
		margin: 1rem 0;
	}

	.dialog-actions {
		display: flex;
		gap: 0.5rem;
		justify-content: flex-end;
		margin-top: 1.5rem;
		flex-wrap: wrap;
	}
</style>
