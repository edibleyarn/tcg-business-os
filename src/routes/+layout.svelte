<script lang="ts">
	import '@fontsource-variable/schibsted-grotesk';
	import '@fontsource/roboto-mono/400.css';
	import { onNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { navigating, page } from '$app/state';
	import { applyTheme, currentTheme, type Theme } from '#lib/theme.ts';

	let { children } = $props();

	let theme: Theme = $state(currentTheme());

	const toggleTheme = () => {
		theme = theme === 'dark' ? 'light' : 'dark';
		applyTheme(theme);
	};

	// Most-used first: the overview is where both partners land.
	const navLinks = [
		{ href: resolve('/'), label: 'Overview' },
		{ href: resolve('/settings'), label: 'Settings' }
	];

	// Page changes run as a view transition, so the nav underline slides from the old link to the new one.
	onNavigate((navigation) => {
		if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
			return;
		}
		return new Promise((resolveTransition) => {
			document.startViewTransition(async () => {
				resolveTransition();
				await navigation.complete;
			});
		});
	});
</script>

<svg class="watermark" aria-hidden="true">
	<defs>
		<pattern id="table-lattice" width="28" height="28" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
			<path d="M0 14h28M14 0v28" stroke="var(--lattice)" stroke-width="1.5" />
			<circle cx="14" cy="14" r="2.5" fill="var(--lattice)" />
		</pattern>
	</defs>
	<rect width="100%" height="100%" fill="url(#table-lattice)" />
</svg>

<div class="shell">
	<header>
		<a class="brand" href={resolve('/')}>
			<span class="logo" class:shuffling={navigating.to !== null} aria-hidden="true">
				<span class="mini m3"></span><span class="mini m2"></span><span class="mini m1"></span>
			</span>
			TCG Business OS
		</a>
		<nav>
			{#each navLinks as link (link.href)}
				{@const current = page.url.pathname === link.href}
				<a href={link.href} aria-current={current ? 'page' : undefined}>
					{link.label}
					{#if current}<span class="underline" aria-hidden="true"></span>{/if}
				</a>
			{/each}
			<button class="theme quiet" onclick={toggleTheme}>
				{theme === 'dark' ? 'Light theme' : 'Dark theme'}
			</button>
		</nav>
	</header>

	<main>
		{@render children()}
	</main>
</div>

<style>
	:global {
		:root {
			--pink: #f7c8d3;
			--rose: #b46a72;
			--sage: #a8b58a;
			--blue: #a9b7c6;
			--slate: #2d3a47;
			/* Light theme: a paler pink of the same hue for the page, the palette pink for cards. */
			--page: #fdeff3;
			--ink: var(--slate);
			--card: var(--pink);
			--card-ink: var(--slate);
			--field: #ffffff;
			--button: var(--slate);
			--button-ink: var(--pink);
			--focus: var(--slate);
			--lattice: var(--pink);
			--shadow: 0 1px 2px rgb(180 106 114 / 0.18), 0 10px 28px -8px rgb(180 106 114 / 0.35);
			color-scheme: light;
			interpolate-size: allow-keywords;
		}
		:root[data-theme='dark'] {
			/* Dark theme: the palette slate for the page, a lighter slate of the same hue for cards. */
			--page: var(--slate);
			--ink: var(--pink);
			--card: #3b4c5e;
			--card-ink: var(--pink);
			--field: #222b35;
			--button: var(--pink);
			--button-ink: var(--slate);
			--focus: var(--pink);
			--lattice: #3b4c5e;
			--shadow: 0 1px 2px rgb(15 20 26 / 0.4), 0 10px 28px -8px rgb(15 20 26 / 0.6);
			color-scheme: dark;
		}
		:root[data-theme-switching] *,
		:root[data-theme-switching] *::before,
		:root[data-theme-switching] *::after {
			transition: none !important;
		}
		* {
			box-sizing: border-box;
			min-width: 0;
		}
		html {
			background: var(--page);
		}
		body {
			margin: 0;
			color: var(--ink);
			font: 17px/1.55 'Schibsted Grotesk Variable', system-ui, sans-serif;
			overflow-x: clip;
			-webkit-font-smoothing: antialiased;
		}
		h1,
		h2 {
			font-weight: 700;
			line-height: 1.1;
			text-wrap: balance;
		}
		h1 {
			font-size: clamp(34px, 6vw, 52px);
			margin: 0 0 28px;
		}
		h2 {
			font-size: 22px;
			margin: 0 0 14px;
		}
		p {
			text-wrap: pretty;
		}
		code {
			font-family: 'Roboto Mono', ui-monospace, monospace;
			font-size: 0.88em;
			overflow-wrap: anywhere;
		}
		blockquote,
		q {
			hanging-punctuation: first;
		}
		mark {
			/* The highlight reaches a little past the words on every line. */
			background: var(--sage);
			color: var(--slate);
			padding: 0.08em 0.35em;
			margin: 0 -0.12em;
			border-radius: 4px;
			box-decoration-break: clone;
			-webkit-box-decoration-break: clone;
		}
		mark.urgent {
			background: var(--slate);
			color: var(--pink);
		}
		a {
			color: inherit;
			text-underline-offset: 3px;
		}
		input,
		select {
			font: inherit;
			font-size: 16px;
			min-height: 48px;
			padding: 10px 14px;
			border: 0;
			border-radius: 10px;
			background: var(--field);
			color: var(--ink);
			width: 100%;
		}
		button,
		.button {
			display: inline-flex;
			align-items: center;
			justify-content: center;
			font: inherit;
			font-weight: 600;
			white-space: nowrap;
			min-height: 48px;
			padding: 10px 22px;
			border: 0;
			border-radius: 10px;
			background: var(--button);
			color: var(--button-ink);
			text-decoration: none;
			cursor: pointer;
			transition: transform 160ms cubic-bezier(0.22, 1, 0.36, 1);
		}
		button:active,
		.button:active {
			transform: scale(0.97);
			transition-duration: 90ms;
		}
		button.quiet {
			background: transparent;
			color: var(--ink);
			box-shadow: inset 0 0 0 2px currentColor;
		}
		button:disabled {
			cursor: progress;
		}
		:focus-visible {
			outline: 3px solid var(--focus);
			outline-offset: 3px;
		}
		.card {
			border-radius: 14px;
			background: var(--card);
			color: var(--card-ink);
			box-shadow: var(--shadow);
			padding: 24px;
		}
		/* Anticipation, squash, stretch, settle: the button answers a successful save. */
		.celebrate {
			animation: celebrate 460ms cubic-bezier(0.22, 1, 0.36, 1);
		}
		@keyframes celebrate {
			0% {
				transform: scale(0.97);
			}
			30% {
				transform: scale(1.06, 0.92);
			}
			55% {
				transform: scale(0.98, 1.04);
			}
			100% {
				transform: none;
			}
		}
		::view-transition-old(root) {
			animation: 140ms cubic-bezier(0.55, 0, 1, 0.45) both fade-out;
		}
		::view-transition-new(root) {
			animation: 175ms cubic-bezier(0.22, 1, 0.36, 1) both fade-in;
		}
		::view-transition-group(nav-underline) {
			animation-duration: 260ms;
			animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
		}
		@keyframes fade-out {
			to {
				opacity: 0;
			}
		}
		@keyframes fade-in {
			from {
				opacity: 0;
			}
		}
		@media (prefers-reduced-motion: reduce) {
			*,
			*::before,
			*::after {
				animation: none !important;
				transition: none !important;
			}
		}
	}

	/* A lattice pressed into the table in one corner, fading out through an eased mask. */
	.watermark {
		position: fixed;
		top: 0;
		right: 0;
		width: min(70vw, 760px);
		height: min(80svh, 680px);
		z-index: -1;
		pointer-events: none;
		mask-image: radial-gradient(circle at 100% 0%, #000 0%, rgb(0 0 0 / 0.93) 12%, rgb(0 0 0 / 0.75) 25%, rgb(0 0 0 / 0.5) 37%, rgb(0 0 0 / 0.25) 50%, rgb(0 0 0 / 0.07) 62%, transparent 72%);
	}
	.shell {
		min-height: 100svh;
		max-width: 1040px;
		margin: 0 auto;
		padding: 0 clamp(16px, 4vw, 40px);
	}
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px 24px;
		padding: 18px 0;
	}
	.brand {
		font-weight: 700;
		font-size: 19px;
		text-decoration: none;
		min-height: 48px;
		display: inline-flex;
		align-items: center;
		gap: 12px;
	}
	/* Three small cards: they fan on hover and riffle while a page loads. */
	.logo {
		position: relative;
		width: 30px;
		height: 30px;
	}
	.mini {
		position: absolute;
		left: 8px;
		top: 2px;
		width: 15px;
		height: 21px;
		border-radius: 3px;
		transform-origin: 50% 120%;
		transition: transform 280ms cubic-bezier(0.22, 1, 0.36, 1);
	}
	.m3 {
		background: var(--blue);
		transform: rotate(-14deg);
	}
	.m2 {
		background: var(--sage);
		transform: rotate(0deg);
		transition-delay: 25ms;
	}
	.m1 {
		background: var(--rose);
		transform: rotate(14deg);
		transition-delay: 50ms;
	}
	.brand:hover .m3 {
		transform: rotate(-30deg);
	}
	.brand:hover .m2 {
		transform: rotate(-2deg) translateY(-3px);
	}
	.brand:hover .m1 {
		transform: rotate(28deg);
	}
	.shuffling .mini {
		animation: riffle 520ms cubic-bezier(0.45, 0, 0.55, 1) infinite;
	}
	.shuffling .m2 {
		animation-delay: 90ms;
	}
	.shuffling .m1 {
		animation-delay: 180ms;
	}
	@keyframes riffle {
		50% {
			transform: translateY(-6px) rotate(0deg);
		}
	}
	nav {
		display: flex;
		align-items: center;
		gap: 4px;
	}
	nav a {
		position: relative;
		display: inline-flex;
		align-items: center;
		min-height: 48px;
		padding: 0 14px;
		text-decoration: none;
	}
	.underline {
		position: absolute;
		left: 14px;
		right: 14px;
		bottom: 8px;
		height: 3px;
		border-radius: 2px;
		background: var(--rose);
		view-transition-name: nav-underline;
	}
	.theme {
		margin-left: 10px;
	}
	main {
		padding: clamp(16px, 4vw, 36px) 0 72px;
	}
</style>
