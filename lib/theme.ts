// Light is the default; the choice is remembered per browser. app.html reads the same key before first paint.
const storageKey = 'tcg-business-os.theme';

export type Theme = 'light' | 'dark';

export const currentTheme = (): Theme =>
	document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';

// Transitions are switched off for the frame the colours change in, so nothing animates between themes.
export const applyTheme = (theme: Theme) => {
	const root = document.documentElement;
	root.dataset.themeSwitching = '';
	if (theme === 'dark') {
		root.dataset.theme = 'dark';
	} else {
		delete root.dataset.theme;
	}
	try {
		localStorage.setItem(storageKey, theme);
	} catch {
		// The theme still applies for this visit.
	}
	requestAnimationFrame(() => requestAnimationFrame(() => delete root.dataset.themeSwitching));
};
