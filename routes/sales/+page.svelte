<script lang="ts">
	import { markReturned, setDelivered } from '#lib/actions.ts';
	import { app } from '#lib/app-state.svelte.ts';
	import type { SaleFacts } from '#lib/calc.ts';
	import { showDay, today } from '#lib/dates.ts';
	import { aed, productLabel } from '#lib/format.ts';
	import Gate from '#lib/Gate.svelte';
	import { revealIn, revealOut } from '#lib/motion.ts';

	let filter: 'all' | 'unpaid' | 'undelivered' = $state('all');

	const sales = $derived.by(() => {
		if (!app.analysis) {
			return [];
		}
		return [...app.analysis.sales.values()]
			.filter((facts) =>
				filter === 'unpaid'
					? facts.status === 'waiting' || facts.status === 'due'
					: filter === 'undelivered'
						? facts.sale.channel === 'online' && !facts.sale.deliveredOn && !facts.sale.returnedOn
						: true
			)
			.sort((a, b) => b.sale.soldOn.localeCompare(a.sale.soldOn));
	});

	const statusWords = { waiting: 'Waiting', due: 'Due now', paid: 'Paid out', returned: 'Returned' } as const;

	let deliveredOn: Record<string, string> = $state({});
	let confirmingReturn = $state('');
	let rowMessages: Record<string, string> = $state({});

	const saveDelivered = async (facts: SaleFacts) => {
		const day = deliveredOn[facts.sale.id] || today();
		rowMessages[facts.sale.id] = (await app.change((draft) => setDelivered(draft, facts.sale.id, day))) ?? '';
	};

	const saveReturn = async (saleId: string) => {
		confirmingReturn = '';
		rowMessages[saleId] = (await app.change((draft) => markReturned(draft, saleId, today()))) ?? '';
	};
</script>

<div class="page-head">
	<h1>Sales</h1>
	{#if app.status === 'ready'}
		<label class="field">
			<span class="visually-hidden">Show</span>
			<select bind:value={filter} aria-label="Show">
				<option value="all">All sales</option>
				<option value="unpaid">Not paid out yet</option>
				<option value="undelivered">Online, no delivery date</option>
			</select>
		</label>
	{/if}
</div>

<Gate>
	{@const data = app.data!}
	{#if sales.length === 0}
		<p class="empty">No sales here. Sales are recorded from an item on the Stock page.</p>
	{/if}
	<div class="list">
		{#each sales as facts (facts.sale.id)}
			{@const item = data.items.find((row) => row.id === facts.sale.itemId)}
			{@const product = data.products.find((row) => row.id === item?.productId)}
			<article class="card sale">
				<div class="top">
					<div>
						<h2>{facts.sale.quantity} × {product?.name ?? 'Unknown product'}</h2>
						<p class="small">
							{productLabel(product)}{#if item?.grader} · {item.grader} {item.grade}{/if}
						</p>
						<p class="small">
							{showDay(facts.sale.soldOn)} · {facts.sale.channel === 'store' ? 'In store' : 'Online'} · {aed(facts.sale.unitPriceFils)} each
						</p>
					</div>
					<div class="status">
						{#if facts.status === 'due'}
							<mark class="urgent">Due now</mark>
						{:else if facts.status === 'paid'}
							<mark>Paid out</mark>
						{:else}
							<span class="word">{statusWords[facts.status]}</span>
						{/if}
						{#if facts.status !== 'returned'}
							<span class="small">
								{facts.status === 'paid' ? 'was due' : 'due'} {facts.estimated ? 'about ' : ''}{showDay(facts.dueOn)}
							</span>
						{/if}
					</div>
				</div>
				<dl>
					<dt>Sold for</dt><dd class="money">{aed(facts.grossFils)}</dd>
					<dt>Commission ({facts.sale.commissionRateBp / 100}%)</dt><dd class="money">{aed(facts.commissionFils)}</dd>
					<dt>Paid to you</dt><dd class="money">{aed(facts.netFils)}</dd>
					<dt>Profit</dt><dd class="money">{aed(facts.profitFils)}</dd>
				</dl>
				<div class="actions">
					{#if facts.sale.channel === 'online' && !facts.sale.returnedOn}
						{#if facts.sale.deliveredOn}
							<span class="small">Delivered {showDay(facts.sale.deliveredOn)}</span>
						{:else}
							<label class="field inline-date">
								Delivered on
								<input type="date" bind:value={deliveredOn[facts.sale.id]} max={today()} min={facts.sale.soldOn} />
							</label>
							<button class="small-button" disabled={app.saving} onclick={() => saveDelivered(facts)}>Save delivery date</button>
						{/if}
					{/if}
					{#if !facts.sale.returnedOn}
						{#if confirmingReturn === facts.sale.id}
							<button class="small-button" disabled={app.saving} onclick={() => saveReturn(facts.sale.id)}>Yes, it came back today</button>
							<button class="small-button quiet" onclick={() => (confirmingReturn = '')}>Cancel</button>
						{:else}
							<button class="small-button quiet" onclick={() => (confirmingReturn = facts.sale.id)}>Mark returned</button>
						{/if}
					{:else}
						<span class="small">Returned {showDay(facts.sale.returnedOn)}; the units are back in stock.</span>
					{/if}
					{#if rowMessages[facts.sale.id]}
						<p class="message bad small" role="status" in:revealIn out:revealOut>{rowMessages[facts.sale.id]}</p>
					{/if}
				</div>
			</article>
		{/each}
	</div>
</Gate>

<style>
	.sale h2 {
		font-size: 19px;
		margin: 0 0 2px;
	}
	.sale p {
		margin: 0;
	}
	.top {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 8px 16px;
		margin-bottom: 10px;
	}
	.status {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 4px;
	}
	.word {
		font-weight: 600;
	}
	dl {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
		gap: 2px 16px;
		margin: 0 0 12px;
	}
	dt {
		font-size: 14px;
		grid-row: 1;
	}
	dd {
		margin: 0;
		font-weight: 700;
		grid-row: 2;
	}
	.inline-date {
		display: flex !important;
		align-items: center;
		gap: 10px;
	}
	.inline-date input {
		width: auto;
		min-height: 40px;
	}
	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
</style>
