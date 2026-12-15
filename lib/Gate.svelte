<script lang="ts">
	// Shows the page only once the data is loaded; otherwise says what is missing and where to fix it.
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import { app } from './app-state.svelte';

	let { children }: { children: Snippet } = $props();
</script>

{#if app.status === 'ready' && app.data}
	{@render children()}
{:else if app.status === 'loading'}
	<p class="loading" aria-live="polite">Loading the data</p>
{:else if app.status === 'not-connected'}
	<div class="card notice">
		<h2>This device isn't connected yet</h2>
		<p>Paste your GitHub token once in Settings and this browser will remember it.</p>
		<a class="button" href={resolve('/settings')}>Open Settings</a>
	</div>
{:else}
	<div class="card notice">
		<h2><mark class="urgent">Action needed</mark> before anything loads</h2>
		<p>{app.error}</p>
		<a class="button" href={resolve('/settings')}>Fix the token in Settings</a>
	</div>
{/if}

<style>
	.notice {
		max-width: 640px;
	}
	.notice p {
		margin: 0 0 20px;
	}
	.loading {
		opacity: 0.75;
	}
</style>
