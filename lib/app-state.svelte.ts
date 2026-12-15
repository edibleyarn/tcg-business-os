// The one copy of the business data this browser tab works from, shared by every page.
// It is loaded when the site opens, re-read when a page is opened after a minute or more, and replaced after each save.
import { ChangeRefused } from './actions';
import type { BusinessData } from './business-data';
import { analyse, totals } from './calc';
import { today } from './dates';
import { loadData } from './github-store';
import { commitChange } from './sync';
import { readToken } from './token';

type Status = 'loading' | 'not-connected' | 'ready' | 'failed';

const staleAfterMs = 60_000;

class AppState {
	// Replaced whole on every load or save, never edited in place, so it does not need deep reactivity.
	data: BusinessData | null = $state.raw(null);
	status: Status = $state('loading');
	error = $state('');
	saving = $state(false);
	todayIs = $state(today());
	#loadedAt = 0;

	analysis = $derived(this.data ? analyse(this.data, this.todayIs) : null);
	totals = $derived(this.data && this.analysis ? totals(this.data, this.analysis) : null);

	async load(force = false) {
		const token = readToken();
		if (!token) {
			this.data = null;
			this.status = 'not-connected';
			return;
		}
		if (!force && this.status === 'ready' && Date.now() - this.#loadedAt < staleAfterMs) {
			return;
		}
		if (this.status !== 'ready') {
			this.status = 'loading';
		}
		try {
			this.data = (await loadData(token)).data;
			this.todayIs = today();
			this.#loadedAt = Date.now();
			this.status = 'ready';
			this.error = '';
		} catch (error) {
			this.status = 'failed';
			this.error = error instanceof Error ? error.message : String(error);
		}
	}

	// Returns the reason in words when the change was not saved, or null when it was.
	async change(apply: (draft: BusinessData) => string): Promise<string | null> {
		const token = readToken();
		if (!token) {
			return 'This device is not connected. Paste the token in Settings.';
		}
		this.saving = true;
		try {
			this.todayIs = today();
			this.data = (await commitChange(token, apply, this.todayIs)).data;
			this.#loadedAt = Date.now();
			return null;
		} catch (error) {
			if (error instanceof ChangeRefused) {
				// Show what is saved now, so the reason makes sense against it.
				await this.load(true);
			}
			return error instanceof Error ? error.message : String(error);
		} finally {
			this.saving = false;
		}
	}
}

export const app = new AppState();
