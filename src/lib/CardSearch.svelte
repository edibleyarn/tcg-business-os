<script lang="ts">
	// Searches TCGdex by card name in one language and lets one result be picked.
	import { untrack } from 'svelte';
	import { localisedPokemonName } from './pokemon-names';
	import { cardImage, searchCards, tcgdexLanguages, type CardBrief, type LanguageCode } from './tcgdex';

	let { onpick, initialName = '' }: { onpick: (card: CardBrief, language: LanguageCode) => void; initialName?: string } =
		$props();

	// Starts from whatever was typed before switching to card search; edited freely after that.
	let name = $state(untrack(() => initialName));
	let language: LanguageCode = $state('en');
	let results: CardBrief[] = $state([]);
	let message = $state('');
	let note = $state('');
	let searching = $state(false);

	const search = async () => {
		if (!name.trim()) {
			return;
		}
		searching = true;
		message = '';
		note = '';
		const languageName = tcgdexLanguages.find((option) => option.code === language)?.label ?? language;
		try {
			// An English name searched in another language is searched by that language's name for the Pokémon.
			let searchFor = name;
			if (language !== 'en') {
				try {
					const localised = await localisedPokemonName(name, language);
					if (localised) {
						searchFor = localised.name;
						note = `Searched ${languageName} cards for ${localised.name}, the ${languageName} name of ${localised.species}.`;
					} else if (/[a-z]/i.test(name)) {
						note = `No Pokémon found in "${name}", so it was searched as typed. Trainer and Energy cards need their ${languageName} name.`;
					}
				} catch (error) {
					note = `Could not look up the ${languageName} name (${error instanceof Error ? error.message : String(error)}), so it was searched as typed.`;
				}
			}
			results = await searchCards(searchFor, language);
			if (results.length === 0) {
				message = `No ${languageName} cards found.`;
			}
		} catch (error) {
			results = [];
			message = `Search failed: ${error instanceof Error ? error.message : String(error)}`;
		} finally {
			searching = false;
		}
	};

	const onKey = (event: KeyboardEvent) => {
		if (event.key === 'Enter') {
			event.preventDefault();
			search();
		}
	};
</script>

<div class="search">
	<div class="bar">
		<label class="field grow">
			Card name
			<input bind:value={name} onkeydown={onKey} autocomplete="off" />
		</label>
		<label class="field">
			Language
			<select bind:value={language}>
				{#each tcgdexLanguages as option (option.code)}
					<option value={option.code}>{option.label}</option>
				{/each}
			</select>
		</label>
		<button type="button" onclick={search} disabled={searching}>{searching ? 'Searching' : 'Search'}</button>
	</div>
	{#if note}<p class="message small">{note}</p>{/if}
	{#if message}<p class="message small">{message}</p>{/if}
	{#if results.length}
		<ul class="results">
			{#each results as card (card.id)}
				{@const image = cardImage(card)}
				<li>
					<button type="button" class="pick" onclick={() => onpick(card, language)}>
						{#if image}
							<img src={image} alt="" loading="lazy" decoding="async" width="120" height="167" />
						{:else}
							<span class="no-image"></span>
						{/if}
						<span class="name">{card.name}</span>
						<span class="small muted">{card.id}</span>
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.search {
		display: grid;
		gap: 12px;
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		align-items: end;
	}
	.grow {
		flex: 1 1 180px;
	}
	.results {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
		gap: 10px;
		max-height: 420px;
		overflow: auto;
	}
	.pick {
		display: grid;
		gap: 4px;
		justify-items: start;
		width: 100%;
		height: 100%;
		padding: 6px;
		text-align: left;
		background: var(--field);
		color: var(--ink);
		font-weight: 500;
		font-size: 14px;
		align-content: start;
	}
	img,
	.no-image {
		width: 100%;
		height: auto;
		aspect-ratio: 120 / 167;
		border-radius: 6px;
		background: var(--blue);
	}
	.name,
	.pick .small {
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.name {
		font-weight: 600;
	}
</style>
