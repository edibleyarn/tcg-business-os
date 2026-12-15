<script lang="ts">
	import { resolve } from '$app/paths';
	import CardBack from '#lib/CardBack.svelte';
	import HoloCard from '#lib/HoloCard.svelte';
	import RuleArt from '#lib/RuleArt.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const weekdayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
</script>

<div class="hero">
	<div>
		<h1 class="reveal">Overview</h1>
		<p class="lede">Everything the two of you agreed, dealt out on one table.</p>
	</div>
	<div class="deck" aria-hidden="true">
		<div class="fan back-3"><CardBack id="hero-3" /></div>
		<div class="fan back-2"><CardBack id="hero-2" /></div>
		<div class="fan back-1"><CardBack id="hero-1" /></div>
	</div>
</div>

{#if data.state === 'not-connected'}
	<div class="card notice">
		<h2>This device isn't connected yet</h2>
		<p>Paste your GitHub token once in Settings and this browser will remember it.</p>
		<a class="button" href={resolve('/settings')}>Open Settings</a>
	</div>
{:else if data.state === 'failed'}
	<div class="card notice">
		<h2><mark class="urgent">Action needed</mark> before anything loads</h2>
		<p>{data.message}</p>
		<a class="button" href={resolve('/settings')}>Fix the token in Settings</a>
	</div>
{:else}
	<h2>House rules</h2>
	<div class="rules">
		<HoloCard index={0}>
			<article class="tcg">
				<header><span>Store commission</span><span class="rarity" aria-hidden="true">◆</span></header>
				<div class="art"><RuleArt art={{ kind: 'commission', percent: data.settings.commissionRateBp / 100 }} /></div>
				<footer><strong>{data.settings.commissionRateBp / 100}%</strong><span>of every sale, both channels</span></footer>
			</article>
		</HoloCard>
		<HoloCard index={1}>
			<article class="tcg">
				<header><span>Payout wait after a sale</span><span class="rarity" aria-hidden="true">◆</span></header>
				<div class="art"><RuleArt art={{ kind: 'wait', days: data.settings.payoutWaitDays }} /></div>
				<footer><strong>{data.settings.payoutWaitDays} days</strong><span>from marking it sold</span></footer>
			</article>
		</HoloCard>
		<HoloCard index={2}>
			<article class="tcg">
				<header><span>Payout day</span><span class="rarity" aria-hidden="true">◆</span></header>
				<div class="art"><RuleArt art={{ kind: 'weekday', weekday: data.settings.payoutWeekday }} /></div>
				<footer><strong>{weekdayNames.at(data.settings.payoutWeekday)}</strong><span>the first one after the wait</span></footer>
			</article>
		</HoloCard>
		<HoloCard index={3}>
			<article class="tcg">
				<header><span>Bid delivery fee</span><span class="rarity" aria-hidden="true">◆</span></header>
				<div class="art"><RuleArt art={{ kind: 'parcel' }} /></div>
				<footer><strong>AED {(data.settings.bidDeliveryFeeFils / 100).toFixed(2)}</strong><span>per seller, per day</span></footer>
			</article>
		</HoloCard>
	</div>
	<p><a href={resolve('/settings')}>Change these in Settings</a></p>
{/if}

<style>
	.hero {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: 12px 32px;
		margin-bottom: 36px;
	}
	.lede {
		margin: -14px 0 0;
		max-width: 40ch;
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
		}
	}

	/* Three card backs fanned from one corner; hovering the deck spreads them further. */
	.deck {
		position: relative;
		width: 190px;
		height: 150px;
		margin-right: 8px;
	}
	.fan {
		position: absolute;
		bottom: 0;
		left: 60px;
		width: 82px;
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

	.rules {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 210px), 1fr));
		gap: 22px;
		margin-bottom: 28px;
	}
	/* A trading-card layout: name bar, art window, stat line. */
	.tcg {
		display: grid;
		grid-template-rows: auto 1fr auto;
		gap: 12px;
		aspect-ratio: 5 / 7;
		padding: 14px;
	}
	.tcg header {
		display: flex;
		justify-content: space-between;
		gap: 8px;
		font-size: 15px;
		font-weight: 600;
		line-height: 1.25;
	}
	.rarity {
		color: var(--rose);
		font-size: 13px;
	}
	.art {
		min-height: 0;
		border-radius: 9px;
		background: var(--blue);
		padding: 10px;
		box-shadow: inset 0 2px 6px rgb(45 58 71 / 0.25);
	}
	.tcg footer {
		display: grid;
		gap: 2px;
	}
	.tcg footer strong {
		font-size: 28px;
		line-height: 1.05;
	}
	.tcg footer span {
		font-size: 14px;
	}
	.notice {
		max-width: 640px;
	}
	.notice p {
		margin: 0 0 20px;
	}
	@media (max-width: 560px) {
		.rules {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 14px;
		}
		.tcg {
			gap: 8px;
			padding: 10px;
		}
		.tcg header {
			font-size: 13px;
		}
		.art {
			padding: 6px;
		}
		.tcg footer strong {
			font-size: 21px;
		}
		.tcg footer span {
			font-size: 12px;
			line-height: 1.3;
		}
		.deck {
			width: 140px;
			height: 104px;
		}
		.fan {
			left: 44px;
			width: 56px;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.reveal {
			mask-image: none;
		}
	}
</style>
