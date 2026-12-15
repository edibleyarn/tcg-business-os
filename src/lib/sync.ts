// One save = load the latest data.json, apply the change to it, check nothing went below zero, write it back.
// Because the change is applied to the latest copy, a partner's save in between is kept rather than overwritten;
// if GitHub still reports a conflict (a save landed during ours), the whole round is repeated.
import { ChangeRefused } from './actions';
import type { BusinessData } from './business-data';
import { analyse } from './calc';
import { ConflictError, loadData, saveData } from './github-store';

export const commitChange = async (
	token: string,
	change: (draft: BusinessData) => string,
	todayIs: string,
	fetchFn: typeof fetch = fetch
): Promise<{ data: BusinessData; sha: string }> => {
	for (let attempt = 0; attempt < 3; attempt += 1) {
		const { data, sha } = await loadData(token, fetchFn);
		// Only problems this change would create block it; one already in the file (e.g. a hand edit) does not.
		const before = new Set(analyse(data, todayIs).problems);
		const draft = structuredClone(data);
		const message = change(draft);
		const created = analyse(draft, todayIs).problems.filter((problem) => !before.has(problem));
		if (created.length > 0) {
			throw new ChangeRefused(`${created[0][0].toUpperCase()}${created[0].slice(1)}.`);
		}
		try {
			return { data: draft, sha: await saveData(token, draft, sha, message, fetchFn) };
		} catch (error) {
			if (!(error instanceof ConflictError)) {
				throw error;
			}
		}
	}
	throw new Error('The data kept changing while saving. Try again.');
};
