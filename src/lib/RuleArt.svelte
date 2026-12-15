<script lang="ts">
	// The art window of each house-rule card draws its own value, so the picture is the number.
	type Art =
		| { kind: 'commission'; percent: number }
		| { kind: 'wait'; days: number }
		| { kind: 'weekday'; weekday: number }
		| { kind: 'parcel' };

	let { art }: { art: Art } = $props();

	const weekLetters = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

	const wedgePath = (percent: number) => {
		const share = Math.min(Math.max(percent, 0), 100) / 100;
		if (share >= 1) {
			return 'M50 50m-30 0a30 30 0 1 0 60 0a30 30 0 1 0 -60 0';
		}
		const angle = share * 2 * Math.PI - Math.PI / 2;
		const x = 50 + 30 * Math.cos(angle);
		const y = 50 + 30 * Math.sin(angle);
		return `M50 50 L50 20 A30 30 0 ${share > 0.5 ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)} Z`;
	};
</script>

<svg viewBox="0 0 100 100" aria-hidden="true">
	{#if art.kind === 'commission'}
		<circle cx="50" cy="50" r="30" fill="var(--pink)" />
		<path d={wedgePath(art.percent)} fill="var(--rose)" class="pop" />
		<circle cx="50" cy="50" r="30" fill="none" stroke="var(--slate)" stroke-width="2" />
	{:else if art.kind === 'wait'}
		{#each Array.from({ length: Math.min(art.days, 28) }, (_, index) => index) as dayIndex (dayIndex)}
			<rect
				x={14 + (dayIndex % 7) * 11}
				y={24 + Math.floor(dayIndex / 7) * 14}
				width="8"
				height="10"
				rx="1.5"
				fill={dayIndex === Math.min(art.days, 28) - 1 ? 'var(--rose)' : 'var(--slate)'}
				class="tick"
				style="--d: {dayIndex}"
			/>
		{/each}
	{:else if art.kind === 'weekday'}
		{#each weekLetters as letter, index (index)}
			<rect
				x={9 + index * 12}
				y={index === art.weekday ? 22 : 34}
				width="10"
				height={index === art.weekday ? 46 : 34}
				rx="2"
				fill={index === art.weekday ? 'var(--rose)' : 'var(--slate)'}
			/>
			<text x={14 + index * 12} y="82" text-anchor="middle" font-size="8" font-weight="700" fill="var(--slate)">{letter}</text>
		{/each}
	{:else}
		<g class="bob">
			<path d="M24 40 L50 28 L76 40 L76 70 L50 82 L24 70Z" fill="var(--pink)" stroke="var(--slate)" stroke-width="2" stroke-linejoin="round" />
			<path d="M24 40 L50 52 L76 40 M50 52 L50 82" fill="none" stroke="var(--slate)" stroke-width="2" stroke-linejoin="round" />
			<path d="M37 34 L63 46 L63 56" fill="none" stroke="var(--rose)" stroke-width="4" stroke-linecap="round" />
		</g>
	{/if}
</svg>

<style>
	svg {
		display: block;
		width: 100%;
		height: 100%;
	}
	.pop {
		transform-origin: 50px 50px;
		animation: pop 620ms cubic-bezier(0.34, 1.56, 0.64, 1) 360ms both;
	}
	.tick {
		animation: tick 260ms cubic-bezier(0.22, 1, 0.36, 1) both;
		animation-delay: calc(300ms + var(--d) * 28ms);
	}
	.bob {
		animation: bob 3.2s ease-in-out infinite;
	}
	@keyframes pop {
		from {
			transform: scale(0.97) rotate(-40deg);
			opacity: 0;
		}
	}
	@keyframes tick {
		from {
			transform: translateY(6px) scale(0.97);
			opacity: 0;
		}
	}
	@keyframes bob {
		50% {
			transform: translateY(-3px) rotate(-2deg);
		}
	}
</style>
