<script lang="ts">
	// A card that tilts toward the pointer with a foil sheen and a glare spot that follow it.
	// Only transform and opacity animate, so it stays smooth; with reduced motion it stays flat.
	// The foil, the glare and their GPU layer exist only while a pointer is on the card, so a page of many cards
	// costs no more than a page of plain ones until one is touched.
	import type { Snippet } from 'svelte';

	let { children, index = 0 }: { children: Snippet; index?: number } = $props();

	let card: HTMLDivElement | undefined = $state();
	let active = $state(false);

	const maxTilt = 12;
	// Time constant of the follow: short enough to feel attached, long enough to swing past and settle.
	const followMs = 90;

	let target = { x: 0.5, y: 0.5, lift: 0 };
	let current = { x: 0.5, y: 0.5, lift: 0 };
	let frame = 0;
	let lastTime = 0;

	const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

	const paint = () => {
		if (!card) {
			return;
		}
		card.style.setProperty('--px', `${current.x * 100}%`);
		card.style.setProperty('--py', `${current.y * 100}%`);
		card.style.setProperty('--ry', `${(current.x - 0.5) * 2 * maxTilt * current.lift}deg`);
		card.style.setProperty('--rx', `${(0.5 - current.y) * 2 * maxTilt * current.lift}deg`);
		card.style.setProperty('--lift', `${current.lift}`);
	};

	const step = (time: number) => {
		const elapsed = lastTime ? time - lastTime : 16;
		lastTime = time;
		const pull = 1 - Math.exp(-elapsed / followMs);
		current = {
			x: current.x + (target.x - current.x) * pull,
			y: current.y + (target.y - current.y) * pull,
			lift: current.lift + (target.lift - current.lift) * pull
		};
		paint();
		const settled =
			Math.abs(target.x - current.x) < 0.001 &&
			Math.abs(target.y - current.y) < 0.001 &&
			Math.abs(target.lift - current.lift) < 0.001;
		frame = settled ? 0 : requestAnimationFrame(step);
		if (settled) {
			lastTime = 0;
			if (target.lift === 0) {
				active = false;
			}
		}
	};

	const follow = () => {
		if (!frame) {
			frame = requestAnimationFrame(step);
		}
	};

	const onPointerMove = (event: PointerEvent) => {
		if (!card || reducedMotion()) {
			return;
		}
		active = true;
		const box = card.getBoundingClientRect();
		target = {
			x: Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)),
			y: Math.min(1, Math.max(0, (event.clientY - box.top) / box.height)),
			lift: 1
		};
		follow();
	};

	const onPointerLeave = () => {
		target = { x: 0.5, y: 0.5, lift: 0 };
		follow();
	};
</script>

<div
	class="holo"
	bind:this={card}
	class:active
	style="--i: {Math.min(index, 8)}"
	onpointermove={onPointerMove}
	onpointerleave={onPointerLeave}
	role="group"
>
	<div class="face">
		<!-- Foil and glare fade together as one group, so their overlap never shows through. -->
		{#if active}
			<div class="shine" aria-hidden="true">
				<div class="foil"></div>
				<div class="glare"></div>
			</div>
		{/if}
		<div class="content">{@render children()}</div>
	</div>
</div>

<style>
	.holo {
		--px: 50%;
		--py: 50%;
		--rx: 0deg;
		--ry: 0deg;
		--lift: 0;
		perspective: 700px;
		animation: deal 520ms cubic-bezier(0.22, 1, 0.36, 1) both;
		animation-delay: calc(var(--i) * 70ms);
	}
	.face {
		position: relative;
		overflow: hidden;
		border-radius: 14px;
		background: var(--card);
		color: var(--card-ink);
		box-shadow: var(--shadow);
	}
	.active .face {
		transform: rotateX(var(--rx)) rotateY(var(--ry)) scale(calc(1 + var(--lift) * 0.03));
		will-change: transform;
	}
	.shine {
		position: absolute;
		inset: 0;
		pointer-events: none;
		opacity: calc(var(--lift) * 0.7);
	}
	.content {
		position: relative;
	}
	.foil {
		position: absolute;
		inset: -40%;
		background: linear-gradient(115deg, #F7C8D3 0%, color-mix(in oklab, #F7C8D3 85%, #A8B58A) 6.25%, color-mix(in oklab, #F7C8D3 50%, #A8B58A) 12.5%, color-mix(in oklab, #F7C8D3 15%, #A8B58A) 18.75%, #A8B58A 25%, color-mix(in oklab, #A8B58A 85%, #A9B7C6) 31.25%, color-mix(in oklab, #A8B58A 50%, #A9B7C6) 37.5%, color-mix(in oklab, #A8B58A 15%, #A9B7C6) 43.75%, #A9B7C6 50%, color-mix(in oklab, #A9B7C6 85%, #B46A72) 56.25%, color-mix(in oklab, #A9B7C6 50%, #B46A72) 62.5%, color-mix(in oklab, #A9B7C6 15%, #B46A72) 68.75%, #B46A72 75%, color-mix(in oklab, #B46A72 85%, #F7C8D3) 81.25%, color-mix(in oklab, #B46A72 50%, #F7C8D3) 87.5%, color-mix(in oklab, #B46A72 15%, #F7C8D3) 93.75%, #F7C8D3 100%);
		mix-blend-mode: soft-light;
		transform: translate(calc((var(--px) - 50%) * 0.6), calc((var(--py) - 50%) * 0.6));
	}
	.glare {
		position: absolute;
		inset: 0;
		background: radial-gradient(circle at var(--px) var(--py), rgb(255 255 255 / 0.6) 0%, rgb(255 255 255 / 0.577) 7.8%, rgb(255 255 255 / 0.512) 15.5%, rgb(255 255 255 / 0.415) 23.2%, rgb(255 255 255 / 0.3) 31%, rgb(255 255 255 / 0.185) 38.8%, rgb(255 255 255 / 0.088) 46.5%, rgb(255 255 255 / 0.023) 54.2%, rgb(255 255 255 / 0) 62%);
		mix-blend-mode: overlay;
	}
	/* Dealt onto the table along an arc: sideways settles before height, so the path curves. */
	@keyframes deal {
		0% {
			opacity: 0;
			transform: translate(-14px, 22px) rotate(-3deg) scale(0.97);
		}
		55% {
			opacity: 1;
			transform: translate(-2px, 6px) rotate(-0.8deg) scale(0.995);
		}
		100% {
			opacity: 1;
			transform: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.holo {
			animation: none;
		}
	}
</style>
