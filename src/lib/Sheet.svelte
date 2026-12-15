<script lang="ts">
	// A form in a native <dialog>: showModal() traps focus, Esc closes it, and the page behind is inert.
	import type { Snippet } from 'svelte';

	let {
		title,
		open = $bindable(false),
		children
	}: { title: string; open?: boolean; children: Snippet } = $props();

	let dialog: HTMLDialogElement | undefined = $state();

	$effect(() => {
		if (!dialog) {
			return;
		}
		if (open && !dialog.open) {
			dialog.showModal();
		} else if (!open && dialog.open) {
			dialog.close();
		}
	});
</script>

<dialog bind:this={dialog} onclose={() => (open = false)} aria-label={title}>
	<div class="head">
		<h2>{title}</h2>
		<button type="button" class="quiet close" onclick={() => (open = false)}>Close</button>
	</div>
	{#if open}
		{@render children()}
	{/if}
</dialog>

<style>
	dialog {
		width: min(560px, calc(100vw - 24px));
		max-height: calc(100svh - 24px);
		overflow: auto;
		border: 0;
		border-radius: 16px;
		padding: 22px;
		background: var(--card);
		color: var(--card-ink);
		box-shadow: var(--shadow);
		opacity: 0;
		transform: scale(0.97);
		transition:
			opacity 176ms cubic-bezier(0.55, 0, 1, 0.45),
			transform 176ms cubic-bezier(0.55, 0, 1, 0.45),
			overlay 176ms allow-discrete,
			display 176ms allow-discrete;
	}
	dialog[open] {
		opacity: 1;
		transform: none;
		transition-duration: 220ms;
		transition-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
	}
	@starting-style {
		dialog[open] {
			opacity: 0;
			transform: scale(0.97);
		}
	}
	dialog::backdrop {
		background: rgb(45 58 71 / 0.45);
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		margin-bottom: 14px;
	}
	.head h2 {
		margin: 0;
	}
	.close {
		min-height: 40px;
		padding: 6px 14px;
	}
</style>
