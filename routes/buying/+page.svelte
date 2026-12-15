<script lang="ts">
	import {
		addLinesToPurchase,
		addPurchase,
		bidPurchaseSameDay,
		deletePurchase,
		deliverySteps,
		setPurchaseStatus,
		type LineInput
	} from '#lib/actions.ts';
	import { app } from '#lib/app-state.svelte.ts';
	import type { DeliveryStatus, PurchaseKind } from '#lib/business-data.ts';
	import { costOfUnits } from '#lib/calc.ts';
	import { showDay, today } from '#lib/dates.ts';
	import { aed, amount, productLabel, toHundredths, toWhole } from '#lib/format.ts';
	import Gate from '#lib/Gate.svelte';
	import { revealIn, revealOut } from '#lib/motion.ts';
	import ProductPicker, { type ProductChoice } from '#lib/ProductPicker.svelte';
	import { aedRate, knownAedRate } from '#lib/rates.ts';
	import Sheet from '#lib/Sheet.svelte';

	type LineForm = {
		key: number;
		product: ProductChoice | null;
		quantity: string;
		unitPrice: string;
		condition: string;
		location: string;
		suggested: string;
		slab: boolean;
		grader: string;
		grade: string;
		certNumber: string;
	};

	let nextKey = 0;
	const blankLine = (): LineForm => ({
		key: nextKey++,
		product: null,
		quantity: '1',
		unitPrice: '',
		condition: '',
		location: '',
		suggested: '',
		slab: false,
		grader: '',
		grade: '',
		certNumber: ''
	});

	const blankForm = () => ({
		kind: 'bid' as PurchaseKind,
		sellerName: '',
		sellerPlatform: '',
		purchasedOn: today(),
		currency: 'AED',
		rate: '1',
		fee: '',
		feeTouched: false,
		reference: '',
		notes: '',
		lines: [blankLine()]
	});

	let open = $state(false);
	let form = $state(blankForm());
	let message = $state('');
	let rateMessage = $state('');

	const sameDay = $derived(
		app.data && form.kind === 'bid' && form.sellerName.trim()
			? bidPurchaseSameDay(app.data, form.sellerName, form.sellerPlatform, form.purchasedOn)
			: undefined
	);

	// The fee fills itself in: the setting for the first bid purchase from a seller that day, nothing after that.
	$effect(() => {
		if (!form.feeTouched && app.data) {
			form.fee = form.kind === 'bid' && !sameDay ? (app.data.settings.bidDeliveryFeeFils / 100).toFixed(2) : '0.00';
		}
	});

	$effect(() => {
		const known = knownAedRate(form.currency);
		if (known !== null) {
			form.rate = String(known);
		}
	});

	const fetchRate = async () => {
		rateMessage = '';
		try {
			form.rate = String(await aedRate(form.currency, form.purchasedOn));
		} catch (error) {
			rateMessage = error instanceof Error ? error.message : String(error);
		}
	};

	const startNew = () => {
		form = blankForm();
		message = '';
		rateMessage = '';
		open = true;
	};

	const readLines = (): LineInput[] | string => {
		const lines: LineInput[] = [];
		for (const [index, line] of form.lines.entries()) {
			const label = form.lines.length > 1 ? `Item ${index + 1}: ` : '';
			if (!line.product) {
				return `${label}choose the product.`;
			}
			const quantity = line.slab ? 1 : toWhole(line.quantity);
			const unitPriceMinor = toHundredths(line.unitPrice);
			if (quantity === null || quantity < 1) {
				return `${label}quantity must be 1 or more.`;
			}
			if (unitPriceMinor === null) {
				return `${label}enter the price paid per unit.`;
			}
			lines.push({
				product: line.product,
				quantity,
				unitPriceMinor,
				condition: line.condition,
				location: line.location,
				suggestedPriceFils: toHundredths(line.suggested),
				grader: line.slab ? line.grader : '',
				grade: line.slab ? line.grade : '',
				certNumber: line.slab ? line.certNumber : ''
			});
		}
		return lines;
	};

	const save = async (event: SubmitEvent, intoExisting = false) => {
		event.preventDefault();
		message = '';
		const lines = readLines();
		if (typeof lines === 'string') {
			message = `Not saved: ${lines}`;
			return;
		}
		const rate = Number(form.rate.replace(',', '.'));
		const feeFils = toHundredths(form.fee) ?? 0;
		const existing = sameDay;
		const problem = await app.change((draft) =>
			intoExisting && existing
				? addLinesToPurchase(draft, existing.id, lines)
				: addPurchase(draft, {
						kind: form.kind,
						sellerName: form.sellerName,
						sellerPlatform: form.sellerPlatform,
						purchasedOn: form.purchasedOn,
						currency: form.currency,
						aedRate: rate,
						deliveryFeeFils: feeFils,
						reference: form.reference,
						notes: form.notes,
						lines
					})
		);
		if (problem) {
			message = `Not saved: ${problem}`;
		} else {
			open = false;
		}
	};

	const statusWords: Record<DeliveryStatus, string> = {
		paid: 'Paid',
		shipped: 'Shipped',
		delivered: 'Delivered',
		received: 'Received'
	};

	let rowMessages: Record<string, string> = $state({});
	let confirmingDelete = $state('');

	const move = async (purchaseId: string, from: DeliveryStatus, to: DeliveryStatus) => {
		rowMessages[purchaseId] = (await app.change((draft) => setPurchaseStatus(draft, purchaseId, from, to))) ?? '';
	};

	const remove = async (purchaseId: string) => {
		confirmingDelete = '';
		rowMessages[purchaseId] = (await app.change((draft) => deletePurchase(draft, purchaseId))) ?? '';
	};

	const purchases = $derived(
		app.data ? [...app.data.purchases].sort((a, b) => b.purchasedOn.localeCompare(a.purchasedOn)) : []
	);
	const sellerNames = $derived([...new Set(app.data?.sellers.map((seller) => seller.name) ?? [])]);
	const platforms = $derived([...new Set(app.data?.sellers.map((seller) => seller.platform).filter(Boolean) ?? [])]);
</script>

<div class="page-head">
	<h1>Buying</h1>
	{#if app.status === 'ready'}<button onclick={startNew}>New purchase</button>{/if}
</div>

<Gate>
	{@const data = app.data!}
	{@const analysis = app.analysis!}
	{#if purchases.length === 0}
		<p class="empty">No purchases yet.</p>
	{/if}
	<div class="list">
		{#each purchases as purchase (purchase.id)}
			{@const seller = data.sellers.find((row) => row.id === purchase.sellerId)}
			{@const lines = data.items.filter((item) => item.purchaseId === purchase.id)}
			{@const next = deliverySteps[deliverySteps.indexOf(purchase.status) + 1]}
			<article class="card purchase">
				<div class="top">
					<div>
						<h2>{seller?.name ?? 'Unknown seller'}{#if seller?.platform}<span class="muted"> · {seller.platform}</span>{/if}</h2>
						<p class="small">
							{showDay(purchase.purchasedOn)} · {purchase.kind === 'bid' ? 'Bid' : 'Direct'}
							{#if purchase.reference}· {purchase.reference}{/if}
						</p>
					</div>
					<div class="status">
						{#if purchase.status === 'received'}
							<mark>Received</mark>
						{:else}
							<span class="step">{statusWords[purchase.status]}</span>
						{/if}
						<span class="money total">{aed(analysis.purchaseTotals.get(purchase.id)?.totalFils)}</span>
					</div>
				</div>
				<ul class="lines">
					{#each lines as line (line.id)}
						{@const product = data.products.find((row) => row.id === line.productId)}
						{@const facts = analysis.items.get(line.id)}
						<li>
							<span>{line.quantity} × {productLabel(product)}{#if line.grader} · {line.grader} {line.grade}{/if}</span>
							<span class="small muted money">
								{amount(line.unitPriceMinor, purchase.currency)} each · cost {aed(facts ? costOfUnits(facts.costFils, line.quantity, 1) : null)} each
							</span>
						</li>
					{/each}
				</ul>
				{#if purchase.deliveryFeeFils}
					<p class="small muted">Delivery fee {aed(purchase.deliveryFeeFils)}, shared across the items by value.</p>
				{/if}
				{#if purchase.notes}<p class="small">{purchase.notes}</p>{/if}
				<div class="actions">
					{#if next}
						<button class="small-button" disabled={app.saving} onclick={() => move(purchase.id, purchase.status, next)}>
							Mark {statusWords[next].toLowerCase()}
						</button>
						{#if next !== 'received'}
							<button class="small-button quiet" disabled={app.saving} onclick={() => move(purchase.id, purchase.status, 'received')}>
								Mark received
							</button>
						{/if}
					{/if}
					{#if confirmingDelete === purchase.id}
						<button class="small-button" disabled={app.saving} onclick={() => remove(purchase.id)}>Yes, delete it</button>
						<button class="small-button quiet" onclick={() => (confirmingDelete = '')}>Keep it</button>
					{:else}
						<button class="small-button quiet" onclick={() => (confirmingDelete = purchase.id)}>Delete</button>
					{/if}
					{#if rowMessages[purchase.id]}
						<p class="message bad small" role="status" in:revealIn out:revealOut>{rowMessages[purchase.id]}</p>
					{/if}
				</div>
			</article>
		{/each}
	</div>
</Gate>

<Sheet title="New purchase" bind:open>
	<form class="fields" onsubmit={(event) => save(event)}>
		<div class="row">
			<label>
				Kind
				<select bind:value={form.kind}>
					<option value="bid">Bid</option>
					<option value="direct">Direct</option>
				</select>
			</label>
			<label>Date <input type="date" required bind:value={form.purchasedOn} /></label>
		</div>
		<div class="row">
			<label>Seller <input required list="seller-names" bind:value={form.sellerName} autocomplete="off" /></label>
			<label>Platform or shop <input list="platforms" bind:value={form.sellerPlatform} autocomplete="off" /></label>
		</div>
		<datalist id="seller-names">{#each sellerNames as name (name)}<option value={name}></option>{/each}</datalist>
		<datalist id="platforms">{#each platforms as name (name)}<option value={name}></option>{/each}</datalist>

		{#if sameDay}
			<p class="note small">
				There is already a bid purchase from this seller on this day, so no second delivery fee.
				You can add these items to it instead of starting a new purchase.
			</p>
		{/if}

		<div class="row">
			<label>
				Currency
				<input required bind:value={form.currency} list="currencies" autocomplete="off" />
			</label>
			<label>
				AED per 1 {form.currency || 'unit'}
				<input required inputmode="decimal" bind:value={form.rate} autocomplete="off" />
			</label>
			{#if knownAedRate(form.currency) === null}
				<div class="rate-button"><button type="button" class="quiet small-button" onclick={fetchRate}>Get that day's rate</button></div>
			{/if}
		</div>
		<datalist id="currencies"><option value="AED"></option><option value="USD"></option><option value="EUR"></option><option value="GBP"></option><option value="JPY"></option></datalist>
		{#if rateMessage}<p class="message bad small">{rateMessage}</p>{/if}

		{#if form.kind === 'bid'}
			<label>
				Delivery fee, AED
				<input inputmode="decimal" bind:value={form.fee} oninput={() => (form.feeTouched = true)} autocomplete="off" />
			</label>
		{/if}

		{#each form.lines as line, index (line.key)}
			<fieldset class="line">
				<legend>Item {index + 1}</legend>
				<ProductPicker bind:value={line.product} products={app.data?.products ?? []} />
				<div class="row">
					{#if !line.slab}
						<label>Quantity <input inputmode="numeric" bind:value={line.quantity} autocomplete="off" /></label>
					{/if}
					<label>Price paid each, {form.currency || 'currency'} <input inputmode="decimal" bind:value={line.unitPrice} autocomplete="off" /></label>
				</div>
				<div class="row">
					<label>Condition <input bind:value={line.condition} autocomplete="off" /></label>
					<label>Kept at <input bind:value={line.location} autocomplete="off" /></label>
					<label>Suggested price, AED <input inputmode="decimal" bind:value={line.suggested} autocomplete="off" /></label>
				</div>
				<label class="check"><input type="checkbox" bind:checked={line.slab} /> Graded slab</label>
				{#if line.slab}
					<div class="row">
						<label>Grader <input bind:value={line.grader} list="graders" autocomplete="off" /></label>
						<label>Grade <input bind:value={line.grade} autocomplete="off" /></label>
						<label>Cert number <input bind:value={line.certNumber} autocomplete="off" /></label>
					</div>
				{/if}
				{#if form.lines.length > 1}
					<button type="button" class="quiet small-button" onclick={() => (form.lines = form.lines.filter((other) => other.key !== line.key))}>Remove item</button>
				{/if}
			</fieldset>
		{/each}
		<datalist id="graders"><option value="PSA"></option><option value="BGS"></option><option value="CGC"></option><option value="ACE"></option><option value="TAG"></option></datalist>
		<div><button type="button" class="quiet small-button" onclick={() => form.lines.push(blankLine())}>Add another item</button></div>

		<div class="row">
			<label>Order reference <input bind:value={form.reference} autocomplete="off" /></label>
			<label>Notes <input bind:value={form.notes} autocomplete="off" /></label>
		</div>

		<div class="actions">
			{#if sameDay}
				<button type="button" disabled={app.saving} onclick={(event) => save(event as unknown as SubmitEvent, true)}>Add to that purchase</button>
				<button class="quiet" disabled={app.saving}>Save as new purchase</button>
			{:else}
				<button disabled={app.saving}>{app.saving ? 'Saving' : 'Save purchase'}</button>
			{/if}
		</div>
		{#if message}<p class="message bad" role="status" in:revealIn out:revealOut>{message}</p>{/if}
	</form>
</Sheet>

<style>
	.purchase h2 {
		font-size: 19px;
		margin: 0 0 2px;
	}
	.purchase p {
		margin: 0 0 8px;
	}
	.top {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 8px 16px;
	}
	.status {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 4px;
	}
	.step {
		font-weight: 600;
	}
	.total {
		font-weight: 700;
	}
	.lines {
		list-style: none;
		margin: 8px 0 10px;
		padding: 0;
		display: grid;
		gap: 6px;
	}
	.lines li {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 2px 14px;
	}
	.line {
		display: grid;
		gap: 12px;
		border: 0;
		margin: 0;
		padding: 14px;
		border-radius: 12px;
		background: color-mix(in oklab, var(--card) 70%, var(--page));
	}
	.line > button {
		justify-self: start;
	}
	legend {
		float: left;
		font-weight: 700;
		padding: 0;
	}
	.check {
		display: flex !important;
		align-items: center;
		gap: 10px;
	}
	.check input {
		width: 22px;
		min-height: 22px;
	}
	.rate-button {
		display: flex;
		align-items: end;
	}
	.note {
		margin: 0;
		padding: 10px 12px;
		border-radius: 10px;
		background: var(--sage);
		color: var(--slate);
	}
</style>
