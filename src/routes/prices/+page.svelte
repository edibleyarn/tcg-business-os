<script lang="ts">
	import { addPriceCheck, findOrAddProduct } from '#lib/actions.ts';
	import { app } from '#lib/app-state.svelte.ts';
	import type { PriceKind } from '#lib/business-data.ts';
	import CardSearch from '#lib/CardSearch.svelte';
	import { showDay, today } from '#lib/dates.ts';
	import { aed, amount, productLabel, toHundredths } from '#lib/format.ts';
	import Gate from '#lib/Gate.svelte';
	import { revealIn, revealOut } from '#lib/motion.ts';
	import ProductPicker, { type ProductChoice } from '#lib/ProductPicker.svelte';
	import { aedRate } from '#lib/rates.ts';
	import {
		cardDetail,
		cardImage,
		priceLines,
		tcgdexLanguages,
		type CardBrief,
		type CardDetail,
		type LanguageCode,
		type PriceLine
	} from '#lib/tcgdex.ts';

	// --- Card lookup ---

	let card: CardDetail | null = $state(null);
	let cardLanguage: LanguageCode = $state('en');
	let lines: (PriceLine & { aedFils: number | null })[] = $state([]);
	let lookupMessage = $state('');
	let picked = $state(-1);
	let setMarket = $state(true);
	let saveMessage = $state('');
	let saveDone = $state('');

	const pick = async (brief: CardBrief, language: LanguageCode) => {
		lookupMessage = '';
		saveMessage = '';
		saveDone = '';
		picked = -1;
		cardLanguage = language;
		try {
			card = await cardDetail(brief.id, language);
		} catch (error) {
			card = null;
			lookupMessage = `Could not load the card: ${error instanceof Error ? error.message : String(error)}`;
			return;
		}
		const raw = priceLines(card);
		lines = await Promise.all(
			raw.map(async (line) => {
				try {
					return { ...line, aedFils: Math.round(line.amount * (await aedRate(line.currency)) * 100) };
				} catch {
					return { ...line, aedFils: null };
				}
			})
		);
		if (raw.length === 0) {
			lookupMessage = 'TCGdex has no prices for this card. Japanese cards often have none; try the English print, or add a price by hand below.';
		}
	};

	const saveFromCard = async () => {
		const line = lines[picked];
		if (!card || !line || line.aedFils === null) {
			return;
		}
		saveMessage = '';
		saveDone = '';
		const detail = card;
		const languageName = tcgdexLanguages.find((option) => option.code === cardLanguage)?.label ?? cardLanguage;
		const problem = await app.change((draft) => {
			const tcgdexId = `${cardLanguage}:${detail.id}`;
			const productId =
				draft.products.find((product) => product.tcgdexId === tcgdexId)?.id ??
				findOrAddProduct(draft, { tcg: 'Pokémon', name: detail.name, set: detail.set?.name ?? '', number: detail.localId, kind: 'single', language: languageName, variant: '', tcgdexId, imageUrl: detail.image ?? null });
			return addPriceCheck(
				draft,
				{
					productId,
					grade: '',
					source: `${line.source} via TCGdex (${line.label})`,
					kind: line.source === 'Cardmarket' && line.label.includes('trend') ? 'sold' : 'not stated',
					currency: line.currency,
					amountMinor: Math.round(line.amount * 100),
					aedFils: line.aedFils!,
					checkedOn: today()
				},
				setMarket
			);
		});
		if (problem) {
			saveMessage = `Not saved: ${problem}`;
		} else {
			saveDone = setMarket ? 'Saved, and set as the market value of this card\'s ungraded items.' : 'Saved.';
		}
	};

	// --- A price found anywhere else (slabs, sealed, a shop) ---

	let manualProduct: ProductChoice | null = $state(null);
	let manual = $state({ grade: '', source: '', kind: 'sold' as PriceKind, currency: 'AED', amount: '' });
	let manualSetMarket = $state(true);
	let manualMessage = $state('');
	let manualDone = $state('');

	const saveManual = async (event: SubmitEvent) => {
		event.preventDefault();
		manualMessage = '';
		manualDone = '';
		const amountMinor = toHundredths(manual.amount);
		if (!manualProduct || amountMinor === null || !manual.source.trim()) {
			manualMessage = 'Not saved: choose the product and enter the source and the price.';
			return;
		}
		let rate: number;
		try {
			rate = await aedRate(manual.currency);
		} catch (error) {
			manualMessage = `Not saved: ${error instanceof Error ? error.message : String(error)}`;
			return;
		}
		const choice = manualProduct;
		const problem = await app.change((draft) =>
			addPriceCheck(
				draft,
				{
					productId: 'id' in choice ? choice.id : findOrAddProduct(draft, choice),
					grade: manual.grade,
					source: manual.source,
					kind: manual.kind,
					currency: manual.currency.toUpperCase(),
					amountMinor,
					aedFils: Math.round(amountMinor * rate),
					checkedOn: today()
				},
				manualSetMarket
			)
		);
		if (problem) {
			manualMessage = `Not saved: ${problem}`;
		} else {
			manualDone = 'Saved.';
			manual.amount = '';
		}
	};

	const recent = $derived(app.data ? [...app.data.priceChecks].sort((a, b) => b.checkedOn.localeCompare(a.checkedOn)).slice(0, 30) : []);
</script>

<div class="page-head"><h1>Prices</h1></div>

<Gate>
	<section class="card">
		<h2>Look up a card</h2>
		<CardSearch onpick={pick} />
		{#if lookupMessage}<p class="message small">{lookupMessage}</p>{/if}
		{#if card}
			<div class="found">
				{#if cardImage(card)}<img src={cardImage(card)} alt={card.name} width="160" height="223" />{/if}
				<div class="found-body">
					<h3>{card.name}</h3>
					<p class="small">{[card.set?.name, card.localId && `#${card.localId}`, card.rarity].filter(Boolean).join(' · ')}</p>
					{#if lines.length}
						<fieldset class="prices">
							<legend class="small">Pick the price to keep</legend>
							{#each lines as line, index (index)}
								<label class="price">
									<input type="radio" name="price" value={index} bind:group={picked} />
									<span>{line.source}, {line.label}</span>
									<span class="money">{amount(Math.round(line.amount * 100), line.currency)}</span>
									<strong class="money">{line.aedFils === null ? 'no rate' : aed(line.aedFils)}</strong>
								</label>
							{/each}
						</fieldset>
						<label class="check"><input type="checkbox" bind:checked={setMarket} /> Also set it as the market value of this card's ungraded items</label>
						<div class="actions">
							<button disabled={picked < 0 || app.saving} onclick={saveFromCard}>Save price</button>
						</div>
						{#if saveMessage}<p class="message bad" role="status" in:revealIn out:revealOut>{saveMessage}</p>{/if}
						{#if saveDone}<p class="message" role="status" in:revealIn out:revealOut>{saveDone}</p>{/if}
					{/if}
				</div>
			</div>
		{/if}
	</section>

	<section class="card spaced">
		<h2>Add a price by hand</h2>
		<p class="small muted">For slabs, sealed products, or a price from a shop or app.</p>
		<form class="fields" onsubmit={saveManual}>
			<ProductPicker bind:value={manualProduct} products={app.data?.products ?? []} />
			<div class="row">
				<label>Grade, if graded <input bind:value={manual.grade} placeholder="e.g. 10" autocomplete="off" /></label>
				<label>Source <input bind:value={manual.source} placeholder="e.g. PriceCharting, eBay sold" autocomplete="off" /></label>
				<label>
					Kind of price
					<select bind:value={manual.kind}>
						<option value="sold">Sold</option>
						<option value="asking">Asking</option>
						<option value="not stated">Not stated</option>
					</select>
				</label>
			</div>
			<div class="row">
				<label>Currency <input bind:value={manual.currency} list="price-currencies" autocomplete="off" /></label>
				<label>Price <input inputmode="decimal" bind:value={manual.amount} autocomplete="off" /></label>
			</div>
			<datalist id="price-currencies"><option value="AED"></option><option value="USD"></option><option value="EUR"></option><option value="GBP"></option><option value="JPY"></option></datalist>
			<label class="check"><input type="checkbox" bind:checked={manualSetMarket} /> Also set it as the market value of this product's items with that grade</label>
			<div class="actions"><button disabled={app.saving}>Save price</button></div>
			{#if manualMessage}<p class="message bad" role="status" in:revealIn out:revealOut>{manualMessage}</p>{/if}
			{#if manualDone}<p class="message" role="status" in:revealIn out:revealOut>{manualDone}</p>{/if}
		</form>
	</section>

	{#if recent.length}
		<h2 class="spaced">Saved prices</h2>
		<div class="list">
			{#each recent as check (check.id)}
				{@const product = app.data?.products.find((row) => row.id === check.productId)}
				<article class="card check-row">
					<div>
						<strong>{productLabel(product)}{#if check.grade} · grade {check.grade}{/if}</strong>
						<span class="small">{showDay(check.checkedOn)} · {check.source} · {check.kind}</span>
					</div>
					<div class="money right">
						<strong>{aed(check.aedFils)}</strong>
						{#if check.currency !== 'AED'}<span class="small">{amount(check.amountMinor, check.currency)}</span>{/if}
					</div>
				</article>
			{/each}
		</div>
	{/if}
</Gate>

<style>
	.spaced {
		margin-top: 24px;
	}
	.found {
		display: flex;
		flex-wrap: wrap;
		gap: 20px;
		margin-top: 18px;
	}
	.found img {
		width: 160px;
		height: auto;
		align-self: flex-start;
		border-radius: 8px;
		box-shadow: var(--shadow);
	}
	.found-body {
		flex: 1 1 260px;
		display: grid;
		gap: 12px;
		align-content: start;
	}
	.found h3 {
		margin: 0;
		font-size: 20px;
	}
	.found p {
		margin: 0;
	}
	.prices {
		border: 0;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 6px;
	}
	legend {
		padding: 0;
		margin-bottom: 6px;
		font-weight: 600;
	}
	.price {
		display: grid;
		grid-template-columns: 22px 1fr auto auto;
		gap: 4px 12px;
		align-items: center;
		padding: 8px 12px;
		border-radius: 10px;
		background: var(--field);
		color: var(--ink);
		font-size: 15px;
	}
	.price input,
	.check input {
		width: 22px;
		min-height: 22px;
	}
	.check {
		display: flex;
		align-items: center;
		gap: 10px;
	}
	.check-row {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 8px 16px;
		padding: 14px 18px;
	}
	.check-row div:first-child {
		display: grid;
		flex: 1 1 240px;
	}
	.right {
		display: grid;
		justify-items: end;
	}
</style>
