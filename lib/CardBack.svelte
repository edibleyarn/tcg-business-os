<script lang="ts">
	// An original card back: a lattice field and a medallion, drawn in the palette. Purely decorative.
	let { id }: { id: string } = $props();
</script>

<svg viewBox="0 0 100 140" aria-hidden="true" class="card-back">
	<defs>
		<pattern id="lattice-{id}" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45 50 70)">
			<path d="M0 5h10M5 0v10" stroke="var(--rose)" stroke-width="0.8" />
			<circle cx="5" cy="5" r="1.3" fill="var(--pink)" />
		</pattern>
	</defs>
	<rect width="100" height="140" rx="8" fill="var(--slate)" />
	<rect x="7" y="7" width="86" height="126" rx="5" fill="url(#lattice-{id})" />
	<g transform="translate(50 70)">
		<circle r="25" fill="var(--slate)" />
		<circle r="21" fill="none" stroke="var(--pink)" stroke-width="1.6" />
		<path d="M0 -17 L13 0 L0 17 L-13 0Z" fill="var(--pink)" />
		<path d="M0 -10 L7.5 0 L0 10 L-7.5 0Z" fill="var(--rose)" />
		<circle r="2.6" fill="var(--sage)" />
	</g>
	<circle cx="15" cy="15" r="3" fill="var(--sage)" />
	<circle cx="85" cy="125" r="3" fill="var(--sage)" />
</svg>

<style>
	.card-back {
		display: block;
		width: 100%;
		height: auto;
		border-radius: 8%/5.7%;
		box-shadow: 0 8px 14px rgb(45 58 71 / 0.28);
	}
</style>
