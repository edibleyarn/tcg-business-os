import { loadData } from '#lib/github-store.ts';
import { readToken } from '#lib/token.ts';
import type { PageLoad } from './$types';

// Never throws, so a refused or expired token can always be replaced from this page.
export const load: PageLoad = async () => {
	const token = readToken();
	if (!token) {
		return { connected: false, loaded: null, loadError: null };
	}
	try {
		return { connected: true, loaded: await loadData(token), loadError: null };
	} catch (error) {
		return {
			connected: true,
			loaded: null,
			loadError: error instanceof Error ? error.message : String(error)
		};
	}
};
