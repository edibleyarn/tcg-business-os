<script lang="ts">
	import { untrack } from 'svelte';
	import { confirmPayout, undoPayout } from '#lib/actions.ts';
	import { app } from '#lib/app-state.svelte.ts';
	import { showDay, showDayWithWeekday, today } from '#lib/dates.ts';
	import { aed, fromHundredths, toHundredths } from '#lib/format.ts';
	import Gate from '#lib/Gate.svelte';
	import { revealIn, revealOut } from '#lib/motion.ts';

	const unpaid = $derived(
		app.analysis
			? [...app.analysis.sales.values()]
					.filter((facts) => facts.status === 'due' || facts.status === 'waiting')
					.sort((a, b) => a.dueOn.localeCompare(b.dueOn))
			: []
	);

	// Due sales start ticked; a payout that arrives early can include waiting ones too.
	let ticked: Record<string, boolean> = $state({});
	$effect(() => {
		const rows = unpaid;
		untrack(() => {
			for (const facts of rows) {
				if (!(facts.sale.id in ticked)) {
					ticked[facts.sale.id] = facts.status === 'due';
				}
			}
		});
	});

	const tickedSales = $derived(unpaid.filter((facts) => ticked[facts.sale.id]));
	const expectedFils = $derived(tickedSales.reduce((sum, facts) => sum + facts.netFils, 0));

	let receivedOn = $state(today());
	let amountText = $state('');
	let amountTouched = $state(false);
	let note = $state('');
	let message = $state('');
	let done = $state('');

	$effect(() => {
		if (!amountTouched) {
			amountText = fromHundredths(expectedFils);
		}
	});

	const productName = (itemId: string) => {
		const item = app.data?.items.find((row) => row.id === itemId);
		return app.data?.products.find((row) => row.id === item?.productId)?.name ?? 'Unknown product';
	};

	const confirm = async (event: SubmitEvent) => {
		event.preventDefault();
		message = '';
		done = '';
		const amountFils = toHundredths(amountText);
		if (amountFils === null) {
			message = 'Not saved: enter the amount that arrived.';
			return;
		}
		const saleIds = tickedSales.map((facts) => facts.sale.id);
		const problem = await app.change((draft) => confirmPayout(draft, { receivedOn, amountFils, note, saleIds }));
		if (problem) {
			message = `Not saved: ${problem}`;
		} else {
			done = 'Payout saved.';
			amountTouched = false;
			note = '';
			ticked = {};
		}
	};

	let confirmingUndo = $state('');
	let undoMessage = $state('');
	const undo = async (payoutId: string) => {
		confirmingUndo = '';
		undoMessage = (await app.change((draft) => undoPayout(draft, payoutId))) ?? '';
	};

	const received = $derived(
		app.data
			? [...app.data.payouts]
					.sort((a, b) => b.receivedOn.localeCompare(a.receivedOn))
					.map((payout) => {
						const covered = [...(app.analysis?.sales.values() ?? [])].filter((facts) => facts.sale.payoutId === payout.id);
						return { payout, covered, expectedFils: covered.reduce((sum, facts) => sum + facts.netFils, 0) };
					})
			: []
	);
</script>

<div class="page-head"><h1>Payouts</h1></div>

<Gate>
	<section class="card">
		<h2>Record a payout</h2>
		{#if unpaid.length === 0}
			<p class="empty">Every sale is paid out.</p>
		{:else}
			<form class="fields" onsubmit={confirm}>
				<fieldset class="sales">
					<legend class="small">Sales this payout covers</legend>
					{#each unpaid as facts (facts.sale.id)}
						<label class="sale">
							<input type="checkbox" bind:checked={ticked[facts.sale.id]} />
							<span class="what">
								{facts.sale.quantity} × {productName(facts.sale.itemId)}
								<span class="small muted">
									sold {showDay(facts.sale.soldOn)} {facts.sale.channel === 'store' ? 'in store' : 'online'},
									{facts.status === 'due' ? 'due since' : 'due'} {facts.estimated ? 'about ' : ''}{showDayWithWeekday(facts.dueOn)}
								</span>
							</span>
							<span class="money">{aed(facts.netFils)}</span>
							{#if facts.status === 'due'}<mark class="urgent small">Due</mark>{/if}
						</label>
					{/each}
				</fieldset>
				<p class="expected">Expected for the ticked sales: <strong class="money">{aed(expectedFils)}</strong></p>
				<div class="row">
					<label>Received on <input type="date" required bind:value={receivedOn} /></label>
					<label>Amount that arrived, AED <input inputmode="decimal" bind:value={amountText} oninput={() => (amountTouched = true)} autocomplete="off" /></label>
					<label>Note <input bind:value={note} autocomplete="off" /></label>
				</div>
				<div class="actions"><button disabled={app.saving || tickedSales.length === 0}>Save payout</button></div>
				{#if message}<p class="message bad" role="status" in:revealIn out:revealOut>{message}</p>{/if}
				{#if done}<p class="message" role="status" in:revealIn out:revealOut>{done}</p>{/if}
			</form>
		{/if}
	</section>

	<h2 class="received-head">Received</h2>
	{#if received.length === 0}
		<p class="empty">No payouts recorded yet.</p>
	{/if}
	{#if undoMessage}<p class="message bad" role="status">{undoMessage}</p>{/if}
	<div class="list">
		{#each received as row (row.payout.id)}
			{@const difference = row.payout.amountFils - row.expectedFils}
			<article class="card payout">
				<div class="top">
					<h3>{showDay(row.payout.receivedOn)}</h3>
					<strong class="money">{aed(row.payout.amountFils)}</strong>
				</div>
				<p class="small">
					{row.covered.length} {row.covered.length === 1 ? 'sale' : 'sales'}, expected {aed(row.expectedFils)}.
					{#if difference < 0}<mark class="urgent">Short by {aed(-difference)}</mark>{:else if difference > 0}Over by {aed(difference)}.{/if}
					{#if row.payout.note}{row.payout.note}{/if}
				</p>
				<div class="actions">
					{#if confirmingUndo === row.payout.id}
						<button class="small-button" disabled={app.saving} onclick={() => undo(row.payout.id)}>Yes, remove it</button>
						<button class="small-button quiet" onclick={() => (confirmingUndo = '')}>Keep it</button>
					{:else}
						<button class="small-button quiet" onclick={() => (confirmingUndo = row.payout.id)}>Remove</button>
					{/if}
				</div>
			</article>
		{/each}
	</div>
</Gate>

<style>
	.sales {
		border: 0;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 8px;
	}
	legend {
		padding: 0;
		margin-bottom: 6px;
		font-weight: 600;
	}
	.sale {
		display: grid;
		grid-template-columns: 22px 1fr auto;
		align-items: center;
		gap: 4px 12px;
		padding: 10px 12px;
		border-radius: 10px;
		background: var(--field);
		color: var(--ink);
	}
	.sale input {
		width: 22px;
		min-height: 22px;
	}
	.sale mark {
		grid-column: 2;
		justify-self: start;
	}
	.what {
		display: grid;
	}
	.expected {
		margin: 0;
	}
	.received-head {
		margin-top: 34px;
	}
	.payout h3 {
		margin: 0;
		font-size: 18px;
	}
	.payout p {
		margin: 6px 0 10px;
	}
	.top {
		display: flex;
		justify-content: space-between;
		gap: 12px;
	}
</style>
