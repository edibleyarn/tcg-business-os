import { loadData } from '#lib/github-store.ts';
import { readToken } from '#lib/token.ts';
import type { PageLoad } from './$types';

// Never throws: a missing or refused token is shown on the page with a way to fix it.
export const load: PageLoad = async () => {
	const token = readToken();
	if (!token) {
		return { state: 'not-connected' as const };
	}
	try {
		const { data } = await loadData(token);
		return { state: 'loaded' as const, settings: data.settings };
	} catch (error) {
		return { state: 'failed' as const, message: error instanceof Error ? error.message : String(error) };
	}
};
