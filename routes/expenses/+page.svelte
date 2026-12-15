<script lang="ts">
	import { addExpense, deleteExpense } from '#lib/actions.ts';
	import { app } from '#lib/app-state.svelte.ts';
	import { showDay, today } from '#lib/dates.ts';
	import { aed, toHundredths } from '#lib/format.ts';
	import Gate from '#lib/Gate.svelte';
	import { revealIn, revealOut } from '#lib/motion.ts';

	let form = $state({ date: today(), category: '', amount: '', note: '' });
	let message = $state('');
	let done = $state('');

	const categories = $derived([...new Set(app.data?.expenses.map((expense) => expense.category) ?? [])]);
	const expenses = $derived(app.data ? [...app.data.expenses].sort((a, b) => b.date.localeCompare(a.date)) : []);

	const save = async (event: SubmitEvent) => {
		event.preventDefault();
		message = '';
		done = '';
		const amountFils = toHundredths(form.amount);
		if (amountFils === null) {
			message = 'Not saved: enter the amount.';
			return;
		}
		const problem = await app.change((draft) =>
			addExpense(draft, { date: form.date, category: form.category, amountFils, note: form.note })
		);
		if (problem) {
			message = `Not saved: ${problem}`;
		} else {
			done = 'Saved.';
			form = { date: form.date, category: '', amount: '', note: '' };
		}
	};

	let confirmingDelete = $state('');
	const remove = async (expenseId: string) => {
		confirmingDelete = '';
		message = (await app.change((draft) => deleteExpense(draft, expenseId))) ?? '';
	};
</script>

<div class="page-head"><h1>Expenses</h1></div>

<Gate>
	<section class="card">
		<form class="fields" onsubmit={save}>
			<div class="row">
				<label>Date <input type="date" required bind:value={form.date} /></label>
				<label>Category <input required list="categories" bind:value={form.category} autocomplete="off" /></label>
				<label>Amount, AED <input inputmode="decimal" required bind:value={form.amount} autocomplete="off" /></label>
			</div>
			<datalist id="categories">{#each categories as category (category)}<option value={category}></option>{/each}</datalist>
			<label>Note <input bind:value={form.note} autocomplete="off" /></label>
			<div class="actions"><button disabled={app.saving}>Add expense</button></div>
			{#if message}<p class="message bad" role="status" in:revealIn out:revealOut>{message}</p>{/if}
			{#if done}<p class="message" role="status" in:revealIn out:revealOut>{done}</p>{/if}
		</form>
	</section>

	<div class="list spaced">
		{#each expenses as expense (expense.id)}
			<article class="card expense">
				<div>
					<strong>{expense.category}</strong>
					<span class="small">{showDay(expense.date)}{#if expense.note} · {expense.note}{/if}</span>
				</div>
				<span class="money amount">{aed(expense.amountFils)}</span>
				<div class="actions">
					{#if confirmingDelete === expense.id}
						<button class="small-button" disabled={app.saving} onclick={() => remove(expense.id)}>Yes, delete</button>
						<button class="small-button quiet" onclick={() => (confirmingDelete = '')}>Keep</button>
					{:else}
						<button class="small-button quiet" onclick={() => (confirmingDelete = expense.id)}>Delete</button>
					{/if}
				</div>
			</article>
		{:else}
			<p class="empty">No expenses yet.</p>
		{/each}
	</div>
</Gate>

<style>
	.spaced {
		margin-top: 24px;
	}
	.expense {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px 18px;
		padding: 16px 20px;
	}
	.expense div:first-child {
		display: grid;
		flex: 1 1 200px;
	}
	.amount {
		font-weight: 700;
	}
</style>
