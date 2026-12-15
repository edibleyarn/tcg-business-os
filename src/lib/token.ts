// The GitHub token lives only in this browser's localStorage, never in the site's code or the data repo.
const storageKey = 'tcg-business-os.github-token';

export const readToken = (): string | null => {
	try {
		return localStorage.getItem(storageKey);
	} catch {
		return null;
	}
};

export const storeToken = (token: string) => {
	localStorage.setItem(storageKey, token);
};

export const forgetToken = () => {
	try {
		localStorage.removeItem(storageKey);
	} catch {
		// Nothing stored, nothing to remove.
	}
};
