<script lang="ts">
	import { resolve } from '$app/paths';
	import { app } from '#lib/app-state.svelte.ts';
	import CardBack from '#lib/CardBack.svelte';
	import { aed } from '#lib/format.ts';
	import Gate from '#lib/Gate.svelte';

	const onTheWay = $derived(app.data?.purchases.filter((purchase) => purchase.status !== 'received').length ?? 0);
	const dueCount = $derived(
		app.analysis ? [...app.analysis.sales.values()].filter((facts) => facts.status === 'due').length : 0
	);
	const undelivered = $derived(
		app.analysis
			? [...app.analysis.sales.values()].filter(
					(facts) => facts.sale.channel === 'online' && !facts.sale.deliveredOn && facts.status === 'waiting'
				).length
			: 0
	);
	const lowOrNoPrice = $derived(app.totals?.stockWithoutPrice ?? 0);
</script>

<div class="page-head hero">
	<h1 class="reveal">Overview</h1>
	<div class="deck" aria-hidden="true">
		<div class="fan back-3"><CardBack id="hero-3" /></div>
		<div class="fan back-2"><CardBack id="hero-2" /></div>
		<div class="fan back-1"><CardBack id="hero-1" /></div>
	</div>
</div>

<Gate>
	{@const totals = app.totals!}
	{#if onTheWay || dueCount || undelivered}
		<section class="todo card">
			<h2>To do</h2>
			<ul>
				{#if dueCount}
					<li>
						<a href={resolve('/payouts')}><mark class="urgent">{dueCount} {dueCount === 1 ? 'sale is' : 'sales are'} due for payout</mark></a>
						<span class="money">{aed(totals.dueFils)}</span>
					</li>
				{/if}
				{#if onTheWay}
					<li><a href={resolve('/buying')}>{onTheWay} {onTheWay === 1 ? 'purchase' : 'purchases'} not received yet</a></li>
				{/if}
				{#if undelivered}
					<li>
						<a href={resolve('/sales')}>{undelivered} online {undelivered === 1 ? 'sale has' : 'sales have'} no delivery date</a>
					</li>
				{/if}
			</ul>
		</section>
	{/if}

	<div class="figures">
		<section class="card figure">
			<h2>Stock</h2>
			<dl>
				<dt>At cost</dt>
				<dd class="money">{aed(totals.stockAtCostFils)}</dd>
				<dt>At market value</dt>
				<dd class="money">{aed(totals.stockAtMarketFils)}</dd>
			</dl>
			{#if totals.stockWithoutMarketValue}
				<p class="small muted">{totals.stockWithoutMarketValue} in-stock {totals.stockWithoutMarketValue === 1 ? 'item has' : 'items have'} no market value and {totals.stockWithoutMarketValue === 1 ? 'is' : 'are'} left out.</p>
			{/if}
		</section>

		<section class="card figure">
			<h2>Profit</h2>
			<dl>
				<dt>Realised</dt>
				<dd class="money">{aed(totals.realisedProfitFils)}</dd>
				<dt>Projected</dt>
				<dd class="money">{aed(totals.projectedProfitFils)}</dd>
			</dl>
			<p class="small muted">
				Projected adds in-stock items at their listing or suggested price, after commission.
				{#if lowOrNoPrice}{lowOrNoPrice} {lowOrNoPrice === 1 ? 'item has' : 'items have'} neither and {lowOrNoPrice === 1 ? 'is' : 'are'} left out.{/if}
			</p>
		</section>

		<section class="card figure">
			<h2>Payouts</h2>
			<dl>
				<dt>Waiting</dt>
				<dd class="money">{aed(totals.waitingFils)}</dd>
				<dt>Due now</dt>
				<dd class="money">{aed(totals.dueFils)}</dd>
				<dt>Received</dt>
				<dd class="money">{aed(totals.receivedFils)}</dd>
			</dl>
		</section>

		<section class="card figure">
			<h2>Money in</h2>
			<dl>
				<dt>Invested</dt>
				<dd class="money">{aed(totals.investedFils)}</dd>
				<dt>Expenses</dt>
				<dd class="money">{aed(totals.expensesFils)}</dd>
				<dt>Sales after commission</dt>
				<dd class="money">{aed(totals.salesNetFils)}</dd>
			</dl>
		</section>
	</div>
</Gate>

<style>
	.hero {
		align-items: flex-end;
	}
	/* The heading uncovers left to right through an eased mask. */
	.reveal {
		mask-image: linear-gradient(90deg, #000 0%, #000 40%, rgb(0 0 0 / 0.5) 47%, transparent 55%);
		mask-size: 260% 100%;
		mask-position: 100% 0;
		animation: uncover 520ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
	}
	@keyframes uncover {
		to {
			mask-position: 0 0;
			mask-image: none;
		}
	}
	/* Three card backs fanned from one corner; hovering the deck spreads them further. */
	.deck {
		position: relative;
		width: 150px;
		height: 112px;
	}
	.fan {
		position: absolute;
		bottom: 0;
		left: 46px;
		width: 62px;
		transform-origin: 50% 110%;
		transition: transform 320ms cubic-bezier(0.22, 1, 0.36, 1);
		animation: fan-in 640ms cubic-bezier(0.22, 1, 0.36, 1) both;
	}
	.back-3 {
		transform: rotate(-22deg);
		animation-delay: 80ms;
	}
	.back-2 {
		transform: rotate(-4deg);
		animation-delay: 160ms;
	}
	.back-1 {
		transform: rotate(16deg);
		animation-delay: 240ms;
	}
	.deck:hover .back-3 {
		transform: rotate(-34deg) translateY(-6px);
	}
	.deck:hover .back-2 {
		transform: rotate(-6deg) translateY(-12px);
		transition-delay: 30ms;
	}
	.deck:hover .back-1 {
		transform: rotate(28deg) translateY(-6px);
		transition-delay: 60ms;
	}
	@keyframes fan-in {
		from {
			transform: rotate(0deg) translateY(40px) scale(0.97);
			opacity: 0;
		}
	}
	.todo {
		margin-bottom: 22px;
	}
	.todo ul {
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: 10px;
	}
	.todo li {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 14px;
		align-items: baseline;
	}
	.figures {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 230px), 1fr));
		gap: 20px;
	}
	.figure h2 {
		font-size: 18px;
	}
	dl {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 8px 16px;
		margin: 0;
		align-items: baseline;
	}
	dt {
		font-size: 15px;
	}
	dd {
		margin: 0;
		font-weight: 700;
		font-size: 20px;
		text-align: right;
	}
	.figure p {
		margin: 14px 0 0;
	}
</style>
