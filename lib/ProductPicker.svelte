<script lang="ts" module>
	import type { Product, ProductKind } from './business-data';
	export type ProductChoice = { id: string } | Omit<Product, 'id'>;
</script>

<script lang="ts">
	// Picks a product already in the catalogue, a card from TCGdex, or a new one typed in.
	import CardSearch from './CardSearch.svelte';
	import { productLabel } from './format';
	import { cardDetail, tcgdexLanguages, type CardBrief, type LanguageCode } from './tcgdex';

	let { value = $bindable(null), products }: { value: ProductChoice | null; products: Product[] } = $props();

	let mode: 'find' | 'card' | 'new' = $state('find');
	let query = $state('');
	let draft = $state({ tcg: 'Pokémon', name: '', set: '', number: '', kind: 'sealed' as ProductKind, language: 'English', variant: '', tcgdexId: null as string | null, imageUrl: null as string | null });
	let message = $state('');

	const matches = $derived.by(() => {
		const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
		if (words.length === 0) {
			return [];
		}
		return products.filter((product) => words.every((word) => productLabel(product).toLowerCase().includes(word))).slice(0, 8);
	});

	const chosenLabel = $derived.by(() => {
		const chosen = value;
		if (chosen === null) {
			return '';
		}
		return 'id' in chosen ? productLabel(products.find((product) => product.id === chosen.id)) : productLabel(chosen);
	});

	const fromCard = async (card: CardBrief, language: LanguageCode) => {
		message = '';
		const languageName = tcgdexLanguages.find((option) => option.code === language)?.label ?? language;
		try {
			const detail = await cardDetail(card.id, language);
			draft = { tcg: 'Pokémon', name: detail.name, set: detail.set?.name ?? '', number: detail.localId, kind: 'single', language: languageName, variant: '', tcgdexId: `${language}:${detail.id}`, imageUrl: detail.image ?? card.image ?? null };
		} catch {
			draft = { tcg: 'Pokémon', name: card.name, set: '', number: card.localId, kind: 'single', language: languageName, variant: '', tcgdexId: `${language}:${card.id}`, imageUrl: card.image ?? null };
		}
		mode = 'new';
		message = 'Check the details, add a variant if it has one, then use it.';
	};

	const useDraft = () => {
		if (!draft.name.trim()) {
			message = 'The product needs a name.';
			return;
		}
		value = { ...draft };
	};
</script>

{#if value}
	<div class="chosen">
		<span>{chosenLabel}</span>
		<button type="button" class="quiet small-button" onclick={() => (value = null)}>Change</button>
	</div>
{:else}
	<div class="picker">
		<div class="modes" role="group" aria-label="How to choose the product">
			<button type="button" class="small-button" class:quiet={mode !== 'find'} onclick={() => (mode = 'find')}>Bought before</button>
			<button type="button" class="small-button" class:quiet={mode !== 'card'} onclick={() => (mode = 'card')}>Card search</button>
			<button type="button" class="small-button" class:quiet={mode !== 'new'} onclick={() => (mode = 'new')}>Type it in</button>
		</div>

		{#if mode === 'find'}
			<label class="field">
				Product
				<input bind:value={query} autocomplete="off" placeholder="Name, set or number" />
			</label>
			{#if matches.length}
				<ul class="matches">
					{#each matches as product (product.id)}
						<li><button type="button" class="quiet small-button match" title={productLabel(product)} onclick={() => (value = { id: product.id })}>{productLabel(product)}</button></li>
					{/each}
				</ul>
			{:else if query.trim()}
				<p class="small muted">Nothing bought before matches. Try the card search, or type it in.</p>
			{/if}
		{:else if mode === 'card'}
			<CardSearch onpick={fromCard} initialName={query} />
		{:else}
			<div class="row">
				<label class="field">Name <input bind:value={draft.name} autocomplete="off" /></label>
				<label class="field">Set <input bind:value={draft.set} autocomplete="off" /></label>
				<label class="field">Card number <input bind:value={draft.number} autocomplete="off" /></label>
			</div>
			<div class="row">
				<label class="field">
					Type
					<select bind:value={draft.kind}>
						<option value="sealed">Sealed</option>
						<option value="single">Single card</option>
					</select>
				</label>
				<label class="field">Language <input bind:value={draft.language} autocomplete="off" /></label>
				<label class="field">Variant or edition <input bind:value={draft.variant} autocomplete="off" /></label>
				<label class="field">Game <input bind:value={draft.tcg} autocomplete="off" /></label>
			</div>
			<div class="actions"><button type="button" class="small-button" onclick={useDraft}>Use this product</button></div>
		{/if}
		{#if message}<p class="message small">{message}</p>{/if}
	</div>
{/if}

<style>
	.picker {
		display: grid;
		gap: 12px;
	}
	.modes {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.chosen {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px 12px;
		font-weight: 600;
	}
	.matches {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 6px;
	}
	.match {
		display: block;
		width: 100%;
		text-align: left;
		overflow: hidden;
		text-overflow: ellipsis;
	}
</style>
