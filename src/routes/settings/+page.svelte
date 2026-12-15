<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { dataRepo } from '#lib/config.ts';
	import { settingsProblems, type BusinessData } from '#lib/business-data.ts';
	import { ConflictError, loadData, saveData, type LoadedData } from '#lib/github-store.ts';
	import { cardBurst } from '#lib/burst.ts';
	import CardBack from '#lib/CardBack.svelte';
	import { playOnce, revealIn, revealOut } from '#lib/motion.ts';
	import { parseLooseNumber } from '#lib/parse-number.ts';
	import { forgetToken, readToken, storeToken } from '#lib/token.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const weekdayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
	const repoName = `${dataRepo.owner}/${dataRepo.name}`;

	// --- This device's token ---

	let tokenInput = $state('');
	let tokenMessage = $state('');
	let tokenOk = $state(false);
	let checking = $state(false);
	let statusDot: HTMLSpanElement | undefined = $state();

	// The token is only kept once it has actually read the data file.
	const connect = async (event: SubmitEvent) => {
		event.preventDefault();
		checking = true;
		tokenMessage = '';
		try {
			await loadData(tokenInput.trim());
			storeToken(tokenInput.trim());
			tokenInput = '';
			tokenOk = true;
			tokenMessage = 'Connected. This browser will remember the token.';
			await invalidateAll();
			await tick();
			playOnce(statusDot, 'pulse');
		} catch (error) {
			tokenOk = false;
			tokenMessage = `Not connected: ${error instanceof Error ? error.message : String(error)}`;
		} finally {
			checking = false;
		}
	};

	const disconnect = async () => {
		forgetToken();
		tokenOk = true;
		tokenMessage = 'This browser no longer holds a token.';
		await invalidateAll();
	};

	// --- House rules ---

	// The form edits a copy taken on load; the sha says which version of data.json it came from.
	let current: BusinessData | null = $state(untrack(() => data.loaded?.data ?? null));
	let sha = $state(untrack(() => data.loaded?.sha ?? ''));

	// Text fields, so "10%", "12,5" or "AED 15" are all accepted.
	const formFrom = (source: BusinessData | null) => ({
		commission: source ? String(source.settings.commissionRateBp / 100) : '',
		payoutWaitDays: source ? String(source.settings.payoutWaitDays) : '',
		payoutWeekday: source?.settings.payoutWeekday ?? 1,
		bidDeliveryFee: source ? (source.settings.bidDeliveryFeeFils / 100).toFixed(2) : ''
	});

	let form = $state(untrack(() => formFrom(current)));
	let rulesMessage = $state('');
	let rulesOk = $state(false);
	let saving = $state(false);
	let saveButton: HTMLButtonElement | undefined = $state();

	const resetFrom = (loaded: LoadedData | null) => {
		current = loaded?.data ?? null;
		sha = loaded?.sha ?? '';
		form = formFrom(current);
	};
	// After connecting or forgetting, the page data reloads; start the form again from it.
	$effect(() => {
		const loaded = data.loaded;
		untrack(() => resetFrom(loaded));
	});

	const save = async (event: SubmitEvent) => {
		event.preventDefault();
		if (!current) {
			return;
		}
		rulesMessage = '';
		const commission = parseLooseNumber(form.commission);
		const payoutWaitDays = parseLooseNumber(form.payoutWaitDays);
		const bidDeliveryFee = parseLooseNumber(form.bidDeliveryFee);
		if (commission === null || payoutWaitDays === null || bidDeliveryFee === null) {
			rulesOk = false;
			rulesMessage = 'Not saved: every field needs a number.';
			return;
		}
		const settings = {
			commissionRateBp: Math.round(commission * 100),
			payoutWaitDays: Math.round(payoutWaitDays),
			payoutWeekday: Number(form.payoutWeekday),
			bidDeliveryFeeFils: Math.round(bidDeliveryFee * 100)
		};
		const problems = settingsProblems(settings);
		if (problems.length > 0) {
			rulesOk = false;
			rulesMessage = `Not saved: ${problems.join('; ')}.`;
			return;
		}

		saving = true;
		const token = readToken() ?? '';
		try {
			const updated = { ...current, settings };
			sha = await saveData(token, updated, sha, 'Update settings');
			current = updated;
			form = formFrom(current);
			rulesOk = true;
			rulesMessage = 'Saved.';
			playOnce(saveButton, 'celebrate');
			cardBurst(saveButton);
		} catch (error) {
			rulesOk = false;
			if (error instanceof ConflictError) {
				resetFrom(await loadData(token));
				rulesMessage =
					'Not saved: your partner changed the data since this page opened. The form now shows the latest values; make your change again.';
			} else {
				rulesMessage = `Not saved: ${error instanceof Error ? error.message : String(error)}`;
			}
		} finally {
			saving = false;
		}
	};
</script>

<h1>Settings</h1>

<div class="stack">
	<section class="card">
		<div class="device-head">
			<h2>This device</h2>
			<!-- Face down until the token works, then it turns over. -->
			<div class="key-card" class:face-up={data.connected && !data.loadError} aria-hidden="true">
				<div class="side back"><CardBack id="device" /></div>
				<div class="side front"><span>✓</span></div>
			</div>
		</div>
		{#if data.connected && !data.loadError}
			<p class="status"><span class="dot" bind:this={statusDot}></span><mark>Connected</mark> to <code>{repoName}</code></p>
		{:else if data.loadError}
			<p class="status"><span class="dot urgent"></span><mark class="urgent">Action needed</mark> The saved token stopped working: {data.loadError}</p>
		{:else}
			<p class="status">Not connected. Paste your GitHub token for <code>{repoName}</code>; it stays in this browser only.</p>
		{/if}

		{#snippet tokenForm()}
			<form onsubmit={connect}>
				<label>
					{data.connected ? 'New token' : 'GitHub token'}
					<input type="password" autocomplete="off" required bind:value={tokenInput} />
				</label>
				<div class="actions">
					<button disabled={checking}>{checking ? 'Checking' : 'Connect'}</button>
					{#if data.connected}
						<button type="button" class="quiet" onclick={disconnect}>Forget the token</button>
					{/if}
				</div>
			</form>
		{/snippet}

		{#if data.connected && !data.loadError}
			<details>
				<summary>Replace or forget the token</summary>
				<div class="details-body">{@render tokenForm()}</div>
			</details>
		{:else}
			{@render tokenForm()}
		{/if}

		{#if tokenMessage}
			<p class="message" class:bad={!tokenOk} role="status" in:revealIn out:revealOut>{tokenMessage}</p>
		{/if}
	</section>

	{#if current}
		<section class="card">
			<h2>House rules</h2>
			<form onsubmit={save}>
				<label>
					Store commission, %
					<input inputmode="decimal" autocomplete="off" required bind:value={form.commission} />
				</label>
				<label>
					Payout wait after a sale, days
					<input inputmode="numeric" autocomplete="off" required bind:value={form.payoutWaitDays} />
				</label>
				<label>
					Payout day
					<select bind:value={form.payoutWeekday}>
						{#each weekdayNames as name, index (name)}
							<option value={index}>{name}</option>
						{/each}
					</select>
				</label>
				<label>
					Bid delivery fee, AED
					<input inputmode="decimal" autocomplete="off" required bind:value={form.bidDeliveryFee} />
				</label>
				<div class="actions">
					<button bind:this={saveButton} disabled={saving}>{saving ? 'Saving' : 'Save'}</button>
					{#if rulesMessage}
						<p class="message inline" class:bad={!rulesOk} role="status" in:revealIn out:revealOut>{rulesMessage}</p>
					{/if}
				</div>
			</form>
		</section>
	{/if}
</div>

<style>
	.device-head {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 16px;
	}
	.key-card {
		position: relative;
		flex: none;
		width: 46px;
		aspect-ratio: 5 / 7;
		margin-top: -6px;
		transform-style: preserve-3d;
		transform: rotateY(180deg) rotate(6deg);
		transition: transform 620ms cubic-bezier(0.34, 1.4, 0.64, 1);
	}
	.key-card.face-up {
		transform: rotateY(0deg) rotate(-6deg);
	}
	.side {
		position: absolute;
		inset: 0;
		backface-visibility: hidden;
	}
	.side.back {
		transform: rotateY(180deg);
	}
	.side.front {
		display: grid;
		place-items: center;
		border-radius: 5px;
		background: var(--sage);
		color: var(--slate);
		font-weight: 700;
		font-size: 22px;
		box-shadow: 0 6px 12px rgb(45 58 71 / 0.28);
	}
	.stack {
		display: grid;
		gap: 24px;
		max-width: 640px;
	}
	.status {
		margin: 0 0 18px;
	}
	.dot {
		display: inline-block;
		width: 10px;
		height: 10px;
		margin-right: 12px;
		border-radius: 50%;
		--dot: var(--sage);
		background: var(--dot);
		vertical-align: 0.05em;
	}
	.dot.urgent {
		--dot: var(--rose);
		animation: pulse 2.4s cubic-bezier(0.22, 1, 0.36, 1) infinite;
	}
	.dot:global(.pulse) {
		animation: pulse 900ms cubic-bezier(0.22, 1, 0.36, 1);
	}
	@keyframes pulse {
		0% {
			box-shadow: 0 0 0 0 var(--dot);
		}
		60% {
			box-shadow: 0 0 0 10px transparent;
		}
		100% {
			box-shadow: 0 0 0 0 transparent;
		}
	}
	form {
		display: grid;
		gap: 16px;
	}
	label {
		display: grid;
		gap: 6px;
		font-weight: 500;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px 16px;
	}
	.message {
		margin: 16px 0 0;
		transform-origin: left center;
	}
	.message.inline {
		margin: 0;
	}
	.message.bad {
		font-weight: 600;
	}
	details summary {
		display: inline-flex;
		align-items: center;
		min-height: 48px;
		cursor: pointer;
		font-weight: 600;
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	/* Opens out of its summary (ease-out, 220ms) and folds back into it 20% faster (ease-in, 176ms). */
	details::details-content {
		height: 0;
		overflow: clip;
		transition:
			height 176ms cubic-bezier(0.55, 0, 1, 0.45),
			content-visibility 176ms allow-discrete;
	}
	details[open]::details-content {
		height: auto;
		transition:
			height 220ms cubic-bezier(0.22, 1, 0.36, 1),
			content-visibility 220ms allow-discrete;
	}
	.details-body {
		padding: 12px 0 4px;
		transform-origin: top left;
		transition:
			transform 176ms cubic-bezier(0.55, 0, 1, 0.45),
			opacity 176ms cubic-bezier(0.55, 0, 1, 0.45);
		transform: scale(0.97);
		opacity: 0;
	}
	details[open] .details-body {
		transform: none;
		opacity: 1;
		transition-duration: 220ms;
		transition-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
	}
</style>
