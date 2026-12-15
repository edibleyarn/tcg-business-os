<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { updateSettings } from '#lib/actions.ts';
	import { app } from '#lib/app-state.svelte.ts';
	import { collectionNames, settingsProblems, type Settings } from '#lib/business-data.ts';
	import { cardBurst } from '#lib/burst.ts';
	import CardBack from '#lib/CardBack.svelte';
	import { dataRepo } from '#lib/config.ts';
	import { download, toCsv } from '#lib/csv.ts';
	import { today } from '#lib/dates.ts';
	import { loadData } from '#lib/github-store.ts';
	import { playOnce, revealIn, revealOut } from '#lib/motion.ts';
	import { parseLooseNumber } from '#lib/parse-number.ts';
	import { forgetToken, readToken, storeToken } from '#lib/token.ts';

	const repoName = `${dataRepo.owner}/${dataRepo.name}`;
	const connected = $derived(app.status === 'ready');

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
			await app.load(true);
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
		await app.load(true);
	};

	// --- Rules ---

	// The form remembers the values it opened with, so a partner's change in between is noticed rather than overwritten.
	let loadedWith: Settings | null = $state(null);
	const formFrom = (settings: Settings | undefined) => ({
		commission: settings ? String(settings.commissionRateBp / 100) : '',
		payoutWaitDays: settings ? String(settings.payoutWaitDays) : '',
		onlineDeliveryDays: settings ? String(settings.onlineDeliveryDays) : '',
		bidDeliveryFee: settings ? (settings.bidDeliveryFeeFils / 100).toFixed(2) : ''
	});
	let form = $state(formFrom(undefined));
	let rulesMessage = $state('');
	let rulesOk = $state(false);
	let saveButton: HTMLButtonElement | undefined = $state();

	$effect(() => {
		const settings = app.data?.settings;
		untrack(() => {
			if (settings && settings !== loadedWith) {
				loadedWith = settings;
				form = formFrom(settings);
			}
		});
	});

	const save = async (event: SubmitEvent) => {
		event.preventDefault();
		if (!loadedWith) {
			return;
		}
		rulesMessage = '';
		const commission = parseLooseNumber(form.commission);
		const payoutWaitDays = parseLooseNumber(form.payoutWaitDays);
		const onlineDeliveryDays = parseLooseNumber(form.onlineDeliveryDays);
		const bidDeliveryFee = parseLooseNumber(form.bidDeliveryFee);
		if (commission === null || payoutWaitDays === null || onlineDeliveryDays === null || bidDeliveryFee === null) {
			rulesOk = false;
			rulesMessage = 'Not saved: every field needs a number.';
			return;
		}
		const next: Settings = {
			commissionRateBp: Math.round(commission * 100),
			payoutWaitDays: Math.round(payoutWaitDays),
			onlineDeliveryDays: Math.round(onlineDeliveryDays),
			bidDeliveryFeeFils: Math.round(bidDeliveryFee * 100)
		};
		const problems = settingsProblems(next);
		if (problems.length > 0) {
			rulesOk = false;
			rulesMessage = `Not saved: ${problems.join('; ')}.`;
			return;
		}
		const base = loadedWith;
		const problem = await app.change((draft) => updateSettings(draft, base, next));
		if (problem) {
			rulesOk = false;
			rulesMessage = `Not saved: ${problem}`;
			loadedWith = app.data?.settings ?? null;
			form = formFrom(app.data?.settings);
			return;
		}
		loadedWith = app.data?.settings ?? null;
		form = formFrom(app.data?.settings);
		rulesOk = true;
		rulesMessage = 'Saved.';
		playOnce(saveButton, 'celebrate');
		cardBurst(saveButton);
	};

	const exportNames: Record<(typeof collectionNames)[number], string> = {
		products: 'Products',
		sellers: 'Sellers',
		purchases: 'Purchases',
		items: 'Items',
		listings: 'Listings',
		reservations: 'Reservations',
		sales: 'Sales',
		adjustments: 'Adjustments',
		payouts: 'Payouts',
		priceChecks: 'Price checks',
		expenses: 'Expenses'
	};

	const exportCsv = (name: (typeof collectionNames)[number]) => {
		if (app.data) {
			download(`tcg-${name}-${today()}.csv`, toCsv(app.data[name] as unknown as Record<string, unknown>[]));
		}
	};
</script>

<h1>Settings</h1>

<div class="stack">
	<section class="card">
		<div class="device-head">
			<h2>This device</h2>
			<!-- Face down until the token works, then it turns over. -->
			<div class="key-card" class:face-up={connected} aria-hidden="true">
				<div class="side back"><CardBack id="device" /></div>
				<div class="side front"><span>✓</span></div>
			</div>
		</div>
		{#if connected}
			<p class="status"><span class="dot" bind:this={statusDot}></span><mark>Connected</mark> to <code>{repoName}</code></p>
		{:else if app.status === 'failed'}
			<p class="status"><span class="dot urgent"></span><mark class="urgent">Action needed</mark> The saved token stopped working: {app.error}</p>
		{:else if app.status === 'loading'}
			<p class="status">Checking the saved token</p>
		{:else}
			<p class="status">Not connected. Paste your GitHub token for <code>{repoName}</code>; it stays in this browser only.</p>
		{/if}

		{#snippet tokenForm()}
			<form onsubmit={connect}>
				<label>
					{readToken() ? 'New token' : 'GitHub token'}
					<input type="password" autocomplete="off" required bind:value={tokenInput} />
				</label>
				<div class="actions">
					<button disabled={checking}>{checking ? 'Checking' : 'Connect'}</button>
					{#if app.status !== 'not-connected'}
						<button type="button" class="quiet" onclick={disconnect}>Forget the token</button>
					{/if}
				</div>
			</form>
		{/snippet}

		{#if connected}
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

	{#if app.data}
		<section class="card">
			<h2>Rules</h2>
			<form onsubmit={save}>
				<label>
					Store commission, %
					<input inputmode="decimal" autocomplete="off" required bind:value={form.commission} />
				</label>
				<label>
					Payout due, days after a store sale or an online delivery
					<input inputmode="numeric" autocomplete="off" required bind:value={form.payoutWaitDays} />
				</label>
				<label>
					Online delivery, days to assume until the date is entered
					<input inputmode="numeric" autocomplete="off" required bind:value={form.onlineDeliveryDays} />
				</label>
				<label>
					Bid delivery fee, AED per seller per day
					<input inputmode="decimal" autocomplete="off" required bind:value={form.bidDeliveryFee} />
				</label>
				<div class="actions">
					<button bind:this={saveButton} disabled={app.saving}>{app.saving ? 'Saving' : 'Save'}</button>
					{#if rulesMessage}
						<p class="message inline" class:bad={!rulesOk} role="status" in:revealIn out:revealOut>{rulesMessage}</p>
					{/if}
				</div>
			</form>
		</section>

		<section class="card">
			<h2>Export</h2>
			<p class="small">One spreadsheet file per record type. Every save is also kept in the data repo's history on GitHub.</p>
			<div class="exports">
				{#each collectionNames as name (name)}
					<button type="button" class="quiet small-button" onclick={() => exportCsv(name)}>{exportNames[name]}</button>
				{/each}
			</div>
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
	.exports {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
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
