<script lang="ts">
	import {
		addAdjustment,
		addListing,
		addReservation,
		addSale,
		endListing,
		releaseReservation,
		updateItem
	} from '#lib/actions.ts';
	import { app } from '#lib/app-state.svelte.ts';
	import type { Channel } from '#lib/business-data.ts';
	import { costOfUnits, type ItemFacts } from '#lib/calc.ts';
	import { showDay, today } from '#lib/dates.ts';
	import { aed, fromHundredths, productLabel, toHundredths, toWhole } from '#lib/format.ts';
	import { cardImage } from '#lib/tcgdex.ts';
	import Gate from '#lib/Gate.svelte';
	import HoloCard from '#lib/HoloCard.svelte';
	import { revealIn, revealOut } from '#lib/motion.ts';
	import Sheet from '#lib/Sheet.svelte';

	let query = $state('');
	let show: 'in-stock' | 'on-the-way' | 'all' = $state('in-stock');

	const shown = $derived.by(() => {
		if (!app.analysis) {
			return [];
		}
		const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
		return [...app.analysis.items.values()]
			.filter((facts) =>
				show === 'in-stock' ? facts.inStock > 0 : show === 'on-the-way' ? !facts.received : true
			)
			.filter((facts) => {
				const text = `${productLabel(facts.product)} ${facts.item.grader} ${facts.item.grade} ${facts.item.location}`.toLowerCase();
				return words.every((word) => text.includes(word));
			})
			.sort((a, b) => (a.product?.name ?? '').localeCompare(b.product?.name ?? ''));
	});

	// --- The item sheet ---

	let open = $state(false);
	let itemId = $state('');
	let action: 'sell' | 'list' | 'reserve' | 'adjust' | 'details' = $state('sell');
	let message = $state('');
	let done = $state('');
	const facts: ItemFacts | undefined = $derived(app.analysis?.items.get(itemId));
	const listings = $derived(
		app.data?.listings.filter(
			(row) => row.itemId === itemId && !row.endedOn && (app.analysis?.listingRemaining.get(row.id) ?? 0) > 0
		) ?? []
	);
	// A listing that has just sold out drops out of the choices.
	$effect(() => {
		if (sell.listingId && !listings.some((row) => row.id === sell.listingId)) {
			sell.listingId = '';
		}
	});
	const reservations = $derived(app.data?.reservations.filter((row) => row.itemId === itemId && !row.releasedOn) ?? []);

	let sell = $state({ listingId: '', channel: 'store' as Channel, quantity: '1', price: '', soldOn: today() });
	let list = $state({ channel: 'store' as Channel, quantity: '1', price: '' });
	let reserve = $state({ quantity: '1', note: '' });
	let adjust = $state({ change: '-1', reason: '', date: today() });
	let details = $state({ condition: '', location: '', market: '', suggested: '', grader: '', grade: '', certNumber: '' });

	const openItem = (facts: ItemFacts) => {
		itemId = facts.item.id;
		message = '';
		done = '';
		const firstListing = app.data?.listings.find((row) => row.itemId === facts.item.id && !row.endedOn);
		action = facts.received ? 'sell' : 'details';
		sell = {
			listingId: firstListing?.id ?? '',
			channel: firstListing?.channel ?? facts.activeChannel ?? 'store',
			quantity: '1',
			price: fromHundredths(firstListing?.priceFils ?? facts.item.suggestedPriceFils),
			soldOn: today()
		};
		list = { channel: facts.activeChannel ?? 'store', quantity: String(Math.max(1, facts.available)), price: fromHundredths(facts.item.suggestedPriceFils) };
		reserve = { quantity: '1', note: '' };
		adjust = { change: '-1', reason: '', date: today() };
		details = {
			condition: facts.item.condition,
			location: facts.item.location,
			market: fromHundredths(facts.item.marketValueFils),
			suggested: fromHundredths(facts.item.suggestedPriceFils),
			grader: facts.item.grader,
			grade: facts.item.grade,
			certNumber: facts.item.certNumber
		};
		open = true;
	};

	const run = async (apply: Parameters<typeof app.change>[0], success: string) => {
		message = '';
		done = '';
		const problem = await app.change(apply);
		if (problem) {
			message = `Not saved: ${problem}`;
		} else {
			done = success;
		}
	};

	const submitSell = (event: SubmitEvent) => {
		event.preventDefault();
		const quantity = toWhole(sell.quantity);
		const price = toHundredths(sell.price);
		if (quantity === null || price === null) {
			message = 'Not saved: enter the quantity and the price each.';
			return;
		}
		run(
			(draft) =>
				addSale(draft, {
					itemId,
					listingId: sell.listingId || null,
					channel: sell.channel,
					quantity,
					unitPriceFils: price,
					soldOn: sell.soldOn
				}),
			'Sale saved. It is on the Sales page with its payout date.'
		);
	};

	const submitList = (event: SubmitEvent) => {
		event.preventDefault();
		const quantity = toWhole(list.quantity);
		const price = toHundredths(list.price);
		if (quantity === null || price === null) {
			message = 'Not saved: enter the quantity and the price.';
			return;
		}
		run((draft) => addListing(draft, { itemId, channel: list.channel, quantity, priceFils: price, listedOn: today() }), 'Listed.');
	};

	const submitReserve = (event: SubmitEvent) => {
		event.preventDefault();
		const quantity = toWhole(reserve.quantity);
		if (quantity === null) {
			message = 'Not saved: enter the quantity.';
			return;
		}
		run((draft) => addReservation(draft, { itemId, quantity, note: reserve.note, reservedOn: today() }), 'Reserved.');
	};

	const submitAdjust = (event: SubmitEvent) => {
		event.preventDefault();
		const change = toWhole(adjust.change);
		if (change === null) {
			message = 'Not saved: enter the change, e.g. -1 for one damaged.';
			return;
		}
		run((draft) => addAdjustment(draft, { itemId, quantityChange: change, reason: adjust.reason, date: adjust.date }), 'Adjusted.');
	};

	const submitDetails = (event: SubmitEvent) => {
		event.preventDefault();
		run(
			(draft) =>
				updateItem(draft, itemId, {
					condition: details.condition.trim(),
					location: details.location.trim(),
					marketValueFils: toHundredths(details.market),
					suggestedPriceFils: toHundredths(details.suggested),
					grader: details.grader.trim(),
					grade: details.grade.trim(),
					certNumber: details.certNumber.trim()
				}),
			'Saved.'
		);
	};

	const actionLabels = { sell: 'Sell', list: 'List', reserve: 'Reserve', adjust: 'Adjust', details: 'Details' } as const;
</script>

<div class="page-head">
	<h1>Stock</h1>
</div>

<Gate>
	<div class="filters">
		<label class="field grow">Search <input bind:value={query} autocomplete="off" placeholder="Name, set, grade or location" /></label>
		<label class="field">
			Show
			<select bind:value={show}>
				<option value="in-stock">In stock</option>
				<option value="on-the-way">Not received yet</option>
				<option value="all">Everything</option>
			</select>
		</label>
	</div>

	{#if shown.length === 0}
		<p class="empty">
			{show === 'in-stock' ? 'Nothing in stock. Items appear here once their purchase is marked received.' : 'Nothing here.'}
		</p>
	{/if}

	<div class="grid">
		{#each shown as facts, index (facts.item.id)}
			<HoloCard {index}>
				<article class="item" class:with-picture={facts.product?.imageUrl}>
					{#if facts.product?.imageUrl}
						<img class="picture" src={cardImage({ image: facts.product.imageUrl })} alt="" loading="lazy" decoding="async" width="120" height="167" />
					{/if}
					<header>
						<h2>{facts.product?.name ?? 'Unknown product'}</h2>
						<p class="small">
							{[facts.product?.set, facts.product?.number && `#${facts.product.number}`, facts.product?.language].filter(Boolean).join(' · ')}
						</p>
						{#if facts.item.grader}<p class="grade">{facts.item.grader} {facts.item.grade}</p>{/if}
					</header>
					<dl>
						{#if facts.received}
							<dt>In stock</dt><dd>{facts.inStock}</dd>
							<dt>Available</dt><dd>{facts.available}</dd>
							{#if facts.listed}<dt>Listed {facts.activeChannel === 'online' ? 'online' : 'in store'}</dt><dd>{facts.listed}</dd>{/if}
							{#if facts.reserved}<dt>Reserved</dt><dd>{facts.reserved}</dd>{/if}
						{:else}
							<dt>On the way</dt><dd>{facts.item.quantity}</dd>
						{/if}
						<dt>Cost each</dt><dd class="money">{aed(costOfUnits(facts.costFils, facts.item.quantity, 1))}</dd>
						<dt>Market each</dt><dd class="money">{aed(facts.item.marketValueFils)}</dd>
					</dl>
					<button class="small-button manage" onclick={() => openItem(facts)}>Manage</button>
				</article>
			</HoloCard>
		{/each}
	</div>
</Gate>

<Sheet title={facts ? (facts.product?.name ?? 'Item') : 'Item'} bind:open>
	{#if facts}
		<p class="small sheet-sub">
			{productLabel(facts.product)}{#if facts.item.grader} · {facts.item.grader} {facts.item.grade}{/if}<br />
			{facts.inStock} in stock · {facts.available} available · bought {facts.purchase ? showDay(facts.purchase.purchasedOn) : ''} from {facts.seller?.name ?? 'unknown'}
		</p>
		<div class="tabs" role="group" aria-label="What to do">
			{#each Object.entries(actionLabels) as [key, label] (key)}
				<button type="button" class="small-button" class:quiet={action !== key} onclick={() => { action = key as typeof action; message = ''; done = ''; }}>{label}</button>
			{/each}
		</div>

		{#if action === 'sell'}
			<form class="fields" onsubmit={submitSell}>
				{#if listings.length}
					<label>
						From listing
						<select bind:value={sell.listingId}>
							<option value="">Not from a listing</option>
							{#each listings as listing (listing.id)}
								<option value={listing.id}>{listing.channel === 'store' ? 'Store' : 'Online'} · {app.analysis?.listingRemaining.get(listing.id)} at {aed(listing.priceFils)}</option>
							{/each}
						</select>
					</label>
				{/if}
				{#if !sell.listingId}
					<label>
						Sold
						<select bind:value={sell.channel}>
							<option value="store">In store</option>
							<option value="online">Online</option>
						</select>
					</label>
				{/if}
				<div class="row">
					<label>Quantity <input inputmode="numeric" bind:value={sell.quantity} autocomplete="off" /></label>
					<label>Price each, AED <input inputmode="decimal" bind:value={sell.price} autocomplete="off" /></label>
					<label>Date <input type="date" required bind:value={sell.soldOn} /></label>
				</div>
				<div class="actions"><button disabled={app.saving}>Save sale</button></div>
			</form>
		{:else if action === 'list'}
			{#if listings.length}
				<ul class="current">
					{#each listings as listing (listing.id)}
						<li>
							<span>{listing.channel === 'store' ? 'In store' : 'Online'}: {app.analysis?.listingRemaining.get(listing.id)} of {listing.quantity} left at {aed(listing.priceFils)}, since {showDay(listing.listedOn)}</span>
							<button class="small-button quiet" disabled={app.saving} onclick={() => run((draft) => endListing(draft, listing.id, today()), 'Listing ended.')}>End listing</button>
						</li>
					{/each}
				</ul>
			{/if}
			<form class="fields" onsubmit={submitList}>
				<div class="row">
					<label>
						Where
						<select bind:value={list.channel}>
							<option value="store">In store</option>
							<option value="online">Online</option>
						</select>
					</label>
					<label>Quantity <input inputmode="numeric" bind:value={list.quantity} autocomplete="off" /></label>
					<label>Price each, AED <input inputmode="decimal" bind:value={list.price} autocomplete="off" /></label>
				</div>
				<p class="small muted">An item is never listed in store and online at the same time; end one listing before starting the other.</p>
				<div class="actions"><button disabled={app.saving}>List</button></div>
			</form>
		{:else if action === 'reserve'}
			{#if reservations.length}
				<ul class="current">
					{#each reservations as reservation (reservation.id)}
						<li>
							<span>{reservation.quantity} held since {showDay(reservation.reservedOn)}{#if reservation.note}: {reservation.note}{/if}</span>
							<button class="small-button quiet" disabled={app.saving} onclick={() => run((draft) => releaseReservation(draft, reservation.id, today()), 'Released.')}>Release</button>
						</li>
					{/each}
				</ul>
			{/if}
			<form class="fields" onsubmit={submitReserve}>
				<div class="row">
					<label>Quantity <input inputmode="numeric" bind:value={reserve.quantity} autocomplete="off" /></label>
					<label>For <input bind:value={reserve.note} autocomplete="off" /></label>
				</div>
				<div class="actions"><button disabled={app.saving}>Reserve</button></div>
			</form>
		{:else if action === 'adjust'}
			<form class="fields" onsubmit={submitAdjust}>
				<div class="row">
					<label>Change <input inputmode="numeric" bind:value={adjust.change} autocomplete="off" /></label>
					<label>Reason <input bind:value={adjust.reason} list="reasons" autocomplete="off" /></label>
					<label>Date <input type="date" required bind:value={adjust.date} /></label>
				</div>
				<datalist id="reasons"><option value="Damaged"></option><option value="Recount"></option><option value="Lost"></option><option value="Opened"></option></datalist>
				<p class="small muted">Negative takes units away, positive adds them. Returns go on the sale instead.</p>
				<div class="actions"><button disabled={app.saving}>Save adjustment</button></div>
			</form>
		{:else}
			<form class="fields" onsubmit={submitDetails}>
				<div class="row">
					<label>Condition <input bind:value={details.condition} autocomplete="off" /></label>
					<label>Kept at <input bind:value={details.location} autocomplete="off" /></label>
				</div>
				<div class="row">
					<label>Market value each, AED <input inputmode="decimal" bind:value={details.market} autocomplete="off" /></label>
					<label>Suggested price, AED <input inputmode="decimal" bind:value={details.suggested} autocomplete="off" /></label>
				</div>
				<div class="row">
					<label>Grader <input bind:value={details.grader} autocomplete="off" /></label>
					<label>Grade <input bind:value={details.grade} autocomplete="off" /></label>
					<label>Cert number <input bind:value={details.certNumber} autocomplete="off" /></label>
				</div>
				<div class="actions"><button disabled={app.saving}>Save details</button></div>
			</form>
		{/if}
		{#if message}<p class="message bad" role="status" in:revealIn out:revealOut>{message}</p>{/if}
		{#if done}<p class="message" role="status" in:revealIn out:revealOut>{done}</p>{/if}
	{/if}
</Sheet>

<style>
	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
		margin-bottom: 22px;
	}
	.grow {
		flex: 1 1 240px;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr));
		gap: 20px;
	}
	.grid > :global(*) {
		content-visibility: auto;
		contain-intrinsic-size: auto 320px;
	}
	.item {
		display: grid;
		gap: 10px;
		padding: 16px;
		min-height: 300px;
		grid-template-rows: auto 1fr auto;
	}
	.item.with-picture {
		grid-template-columns: 84px 1fr;
		grid-template-rows: auto 1fr auto;
		align-items: start;
		column-gap: 14px;
	}
	.with-picture dl {
		grid-column: 1 / -1;
	}
	.with-picture .picture {
		grid-row: 1;
		width: 84px;
		height: auto;
		aspect-ratio: 120 / 167;
		border-radius: 5px;
		background: var(--blue);
		box-shadow: 0 4px 10px rgb(45 58 71 / 0.25);
	}
	.with-picture .manage {
		grid-column: 1 / -1;
	}
	.item h2 {
		font-size: 18px;
		margin: 0 0 2px;
	}
	.item header p {
		margin: 0;
	}
	.grade {
		margin-top: 6px !important;
		font-weight: 700;
		color: var(--rose);
	}
	dl {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 4px 12px;
		margin: 0;
		align-content: start;
		font-size: 15px;
	}
	dd {
		margin: 0;
		font-weight: 700;
		text-align: right;
	}
	.manage {
		justify-self: start;
	}
	.sheet-sub {
		margin: -6px 0 14px;
	}
	.tabs {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-bottom: 16px;
	}
	.current {
		list-style: none;
		margin: 0 0 16px;
		padding: 0;
		display: grid;
		gap: 8px;
	}
	.current li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 6px 12px;
	}
	form + .message,
	.fields + .message {
		margin-top: 14px;
	}
</style>
