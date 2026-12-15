// Shape of data.json. Money in AED is stored in fils (AED x 100). Prices in a purchase's own currency are stored
// x 100 too ("minor"), whatever the currency. Dates are 'YYYY-MM-DD'. The commission rate is in basis points (1000 = 10%).

export type Channel = 'store' | 'online';
export type PurchaseKind = 'bid' | 'direct';
export type DeliveryStatus = 'paid' | 'shipped' | 'delivered' | 'received';
export type ProductKind = 'sealed' | 'single';
export type PriceKind = 'sold' | 'asking' | 'not stated';

export type Settings = {
	commissionRateBp: number;
	// Days from the sale (store) or from delivery (online) until the payout is due.
	payoutWaitDays: number;
	// Assumed delivery time for an online sale whose delivery date has not been entered yet.
	onlineDeliveryDays: number;
	bidDeliveryFeeFils: number;
};

export type Product = {
	id: string;
	tcg: string;
	name: string;
	set: string;
	number: string;
	kind: ProductKind;
	language: string;
	variant: string;
	tcgdexId: string | null;
	// TCGdex card picture, for products found through the card search.
	imageUrl: string | null;
};

export type Seller = { id: string; name: string; platform: string };

export type Purchase = {
	id: string;
	kind: PurchaseKind;
	sellerId: string;
	reference: string;
	purchasedOn: string;
	currency: string;
	aedRate: number;
	deliveryFeeFils: number;
	status: DeliveryStatus;
	notes: string;
};

export type Item = {
	id: string;
	purchaseId: string;
	productId: string;
	quantity: number;
	unitPriceMinor: number;
	condition: string;
	location: string;
	marketValueFils: number | null;
	suggestedPriceFils: number | null;
	// Graded slabs only; empty for everything else.
	grader: string;
	grade: string;
	certNumber: string;
};

export type Listing = {
	id: string;
	itemId: string;
	channel: Channel;
	quantity: number;
	priceFils: number;
	listedOn: string;
	endedOn: string | null;
};

export type Reservation = {
	id: string;
	itemId: string;
	quantity: number;
	note: string;
	reservedOn: string;
	releasedOn: string | null;
};

export type Sale = {
	id: string;
	itemId: string;
	listingId: string | null;
	channel: Channel;
	quantity: number;
	unitPriceFils: number;
	soldOn: string;
	commissionRateBp: number;
	deliveredOn: string | null;
	payoutId: string | null;
	returnedOn: string | null;
};

export type Adjustment = { id: string; itemId: string; quantityChange: number; reason: string; date: string };

export type Payout = { id: string; receivedOn: string; amountFils: number; note: string };

export type PriceCheck = {
	id: string;
	productId: string;
	grade: string;
	source: string;
	kind: PriceKind;
	currency: string;
	amountMinor: number;
	aedFils: number;
	checkedOn: string;
};

export type Expense = { id: string; date: string; category: string; amountFils: number; note: string };

export type BusinessData = {
	formatVersion: 2;
	settings: Settings;
	products: Product[];
	sellers: Seller[];
	purchases: Purchase[];
	items: Item[];
	listings: Listing[];
	reservations: Reservation[];
	sales: Sale[];
	adjustments: Adjustment[];
	payouts: Payout[];
	priceChecks: PriceCheck[];
	expenses: Expense[];
};

export const collectionNames = [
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

export type CollectionName = (typeof collectionNames)[number];

export const emptyData = (settings: Settings): BusinessData => ({
	formatVersion: 2,
	settings: { ...settings },
	products: [],
	sellers: [],
	purchases: [],
	items: [],
	listings: [],
	reservations: [],
	sales: [],
	adjustments: [],
	payouts: [],
	priceChecks: [],
	expenses: []
});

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
	if (!isWholeNumberInRange(settings.onlineDeliveryDays, 0, 60)) {
		problems.push('online delivery time must be between 0 and 60 days');
	}
	if (!isWholeNumberInRange(settings.bidDeliveryFeeFils, 0, Number.MAX_SAFE_INTEGER)) {
		problems.push('bid delivery fee must be zero or more');
	}
	return problems;
};

// Version 1 had "10 days, then the next payout weekday". Version 2 (Dec 2026): 7 days after a store sale,
// 7 days after delivery for an online sale. No records existed under version 1, only settings.
const upgradeFromVersion1 = (parsed: Record<string, unknown>) => {
	const old = (parsed.settings ?? {}) as Record<string, unknown>;
	return {
		...parsed,
		formatVersion: 2,
		settings: {
			commissionRateBp: old.commissionRateBp,
			payoutWaitDays: 7,
			onlineDeliveryDays: 2,
			bidDeliveryFeeFils: old.bidDeliveryFeeFils
		}
	};
};

export const parseBusinessData = (text: string): BusinessData => {
	let parsed = JSON.parse(text);
	if (parsed?.formatVersion === 1) {
		parsed = upgradeFromVersion1(parsed);
	}
	if (parsed?.formatVersion !== 2) {
		throw new Error(`data.json has formatVersion ${parsed?.formatVersion}; this app reads versions 1 and 2`);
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
