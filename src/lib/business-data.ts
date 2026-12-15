// Shape of data.json. Money is in fils (AED x 100); the commission rate in basis points (1000 = 10%).
// payoutWeekday follows JavaScript's getUTCDay(): 0 = Sunday, 1 = Monday ... 6 = Saturday.

export type Settings = {
	commissionRateBp: number;
	payoutWaitDays: number;
	payoutWeekday: number;
	bidDeliveryFeeFils: number;
};

export type BusinessData = {
	formatVersion: 1;
	settings: Settings;
	// The records below get their own types when step 2 starts using them.
	products: unknown[];
	sellers: unknown[];
	purchases: unknown[];
	items: unknown[];
	listings: unknown[];
	reservations: unknown[];
	sales: unknown[];
	adjustments: unknown[];
	payouts: unknown[];
	priceChecks: unknown[];
	expenses: unknown[];
};

const collectionNames = [
	'products',
	'sellers',
	'purchases',
	'items',
	'listings',
	'reservations',
	'sales',
	'adjustments',
	'payouts',
	'priceChecks',
	'expenses'
] as const;

const isWholeNumberInRange = (value: unknown, lowest: number, highest: number) =>
	Number.isInteger(value) && (value as number) >= lowest && (value as number) <= highest;

// The same limits the app's forms enforce; a file edited by hand into another shape is refused rather than guessed at.
export const settingsProblems = (settings: Settings): string[] => {
	const problems: string[] = [];
	if (!isWholeNumberInRange(settings.commissionRateBp, 0, 10000)) {
		problems.push('commission rate must be between 0% and 100%');
	}
	if (!isWholeNumberInRange(settings.payoutWaitDays, 0, 365)) {
		problems.push('payout wait must be between 0 and 365 days');
	}
	if (!isWholeNumberInRange(settings.payoutWeekday, 0, 6)) {
		problems.push('payout weekday must be 0 (Sunday) to 6 (Saturday)');
	}
	if (!isWholeNumberInRange(settings.bidDeliveryFeeFils, 0, Number.MAX_SAFE_INTEGER)) {
		problems.push('bid delivery fee must be zero or more');
	}
	return problems;
};

export const parseBusinessData = (text: string): BusinessData => {
	const parsed = JSON.parse(text);
	if (parsed?.formatVersion !== 1) {
		throw new Error(`data.json has formatVersion ${parsed?.formatVersion}; this app reads version 1`);
	}
	const problems = settingsProblems(parsed.settings ?? {});
	for (const name of collectionNames) {
		if (!Array.isArray(parsed[name])) {
			problems.push(`${name} must be a list`);
		}
	}
	if (problems.length > 0) {
		throw new Error(`data.json is not valid: ${problems.join('; ')}`);
	}
	return parsed as BusinessData;
};
