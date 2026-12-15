// Every change to the records. Each one edits a fresh copy of the latest saved data and returns the commit message;
// a change that no longer makes sense against that latest copy throws ChangeRefused with the reason in words.
import type {
	BusinessData,
	Channel,
	DeliveryStatus,
	Item,
	PriceKind,
	Product,
	PurchaseKind,
	Settings
} from './business-data';

export class ChangeRefused extends Error {}

export const newId = () => crypto.randomUUID();

const find = <T extends { id: string }>(rows: T[], id: string, what: string): T => {
	const row = rows.find((candidate) => candidate.id === id);
	if (!row) {
		throw new ChangeRefused(`That ${what} no longer exists; your partner may have removed it.`);
	}
	return row;
};

const requirePositiveWhole = (value: number, what: string) => {
	if (!Number.isInteger(value) || value <= 0) {
		throw new ChangeRefused(`${what} must be a whole number above zero.`);
	}
};

const requireNotNegative = (value: number, what: string) => {
	if (!Number.isInteger(value) || value < 0) {
		throw new ChangeRefused(`${what} must be zero or more.`);
	}
};

const productName = (data: BusinessData, productId: string) =>
	data.products.find((product) => product.id === productId)?.name ?? 'item';

// --- Products and sellers ---

export type ProductInput = Omit<Product, 'id'>;

// Same TCG, name, set, number, kind, language and variant = the same product, whoever typed it.
const sameProduct = (product: Product, input: ProductInput) =>
	(['tcg', 'name', 'set', 'number', 'kind', 'language', 'variant'] as const).every(
		(key) => product[key].trim().toLowerCase() === String(input[key]).trim().toLowerCase()
	);

export const findOrAddProduct = (data: BusinessData, input: ProductInput): string => {
	if (!input.name.trim()) {
		throw new ChangeRefused('Every product needs a name.');
	}
	const existing = data.products.find((product) => sameProduct(product, input));
	if (existing) {
		existing.tcgdexId ||= input.tcgdexId;
		existing.imageUrl ||= input.imageUrl;
		return existing.id;
	}
	const id = newId();
	data.products.push({ id, ...input, name: input.name.trim() });
	return id;
};

export const findOrAddSeller = (data: BusinessData, name: string, platform: string): string => {
	const cleanName = name.trim();
	if (!cleanName) {
		throw new ChangeRefused('The purchase needs a seller.');
	}
	const existing = data.sellers.find(
		(seller) =>
			seller.name.toLowerCase() === cleanName.toLowerCase() &&
			seller.platform.toLowerCase() === platform.trim().toLowerCase()
	);
	if (existing) {
		return existing.id;
	}
	const id = newId();
	data.sellers.push({ id, name: cleanName, platform: platform.trim() });
	return id;
};

// --- Buying ---

export type LineInput = {
	product: { id: string } | ProductInput;
	quantity: number;
	unitPriceMinor: number;
	condition: string;
	location: string;
	suggestedPriceFils: number | null;
	grader: string;
	grade: string;
	certNumber: string;
};

const addLines = (data: BusinessData, purchaseId: string, lines: LineInput[]) => {
	if (lines.length === 0) {
		throw new ChangeRefused('Add at least one item.');
	}
	for (const line of lines) {
		requirePositiveWhole(line.quantity, 'Quantity');
		requireNotNegative(line.unitPriceMinor, 'Price');
		if (line.grader.trim() && line.quantity !== 1) {
			throw new ChangeRefused('A graded slab is entered one per line, quantity 1.');
		}
		const productId =
			'id' in line.product ? find(data.products, line.product.id, 'product').id : findOrAddProduct(data, line.product);
		data.items.push({
			id: newId(),
			purchaseId,
			productId,
			quantity: line.quantity,
			unitPriceMinor: line.unitPriceMinor,
			condition: line.condition.trim(),
			location: line.location.trim(),
			marketValueFils: null,
			suggestedPriceFils: line.suggestedPriceFils,
			grader: line.grader.trim(),
			grade: line.grade.trim(),
			certNumber: line.certNumber.trim()
		});
	}
};

export type PurchaseInput = {
	kind: PurchaseKind;
	sellerName: string;
	sellerPlatform: string;
	purchasedOn: string;
	currency: string;
	aedRate: number;
	deliveryFeeFils: number;
	reference: string;
	notes: string;
	lines: LineInput[];
};

export const addPurchase = (data: BusinessData, input: PurchaseInput): string => {
	if (!(input.aedRate > 0)) {
		throw new ChangeRefused('The AED rate must be above zero.');
	}
	requireNotNegative(input.deliveryFeeFils, 'The delivery fee');
	const purchaseId = newId();
	data.purchases.push({
		id: purchaseId,
		kind: input.kind,
		sellerId: findOrAddSeller(data, input.sellerName, input.sellerPlatform),
		reference: input.reference.trim(),
		purchasedOn: input.purchasedOn,
		currency: input.currency.trim().toUpperCase(),
		aedRate: input.aedRate,
		deliveryFeeFils: input.kind === 'bid' ? input.deliveryFeeFils : 0,
		// A direct purchase is in hand when it is entered; a bid purchase starts at paid and travels.
		status: input.kind === 'direct' ? 'received' : 'paid',
		notes: input.notes.trim()
	});
	addLines(data, purchaseId, input.lines);
	return `Add ${input.kind} purchase from ${input.sellerName.trim()}`;
};

// The fee rule: one fee per seller per calendar day, on bid purchases only.
export const bidPurchaseSameDay = (data: BusinessData, sellerName: string, sellerPlatform: string, day: string) => {
	const seller = data.sellers.find(
		(candidate) =>
			candidate.name.toLowerCase() === sellerName.trim().toLowerCase() &&
			candidate.platform.toLowerCase() === sellerPlatform.trim().toLowerCase()
	);
	return seller
		? data.purchases.find(
				(purchase) => purchase.kind === 'bid' && purchase.sellerId === seller.id && purchase.purchasedOn === day
			)
		: undefined;
};

export const addLinesToPurchase = (data: BusinessData, purchaseId: string, lines: LineInput[]): string => {
	const purchase = find(data.purchases, purchaseId, 'purchase');
	addLines(data, purchase.id, lines);
	return `Add items to purchase ${purchase.purchasedOn}`;
};

export const deliverySteps: DeliveryStatus[] = ['paid', 'shipped', 'delivered', 'received'];

export const setPurchaseStatus = (
	data: BusinessData,
	purchaseId: string,
	from: DeliveryStatus,
	to: DeliveryStatus
): string => {
	const purchase = find(data.purchases, purchaseId, 'purchase');
	if (purchase.status !== from) {
		throw new ChangeRefused(`Your partner already changed this purchase to ${purchase.status}.`);
	}
	purchase.status = to;
	return `Mark purchase ${purchase.purchasedOn} ${to}`;
};

export const deletePurchase = (data: BusinessData, purchaseId: string): string => {
	const purchase = find(data.purchases, purchaseId, 'purchase');
	const itemIds = new Set(data.items.filter((item) => item.purchaseId === purchaseId).map((item) => item.id));
	const used =
		data.listings.some((row) => itemIds.has(row.itemId)) ||
		data.reservations.some((row) => itemIds.has(row.itemId)) ||
		data.sales.some((row) => itemIds.has(row.itemId)) ||
		data.adjustments.some((row) => itemIds.has(row.itemId));
	if (used) {
		throw new ChangeRefused('Its items have listings, reservations, sales or adjustments; it cannot be deleted.');
	}
	data.items = data.items.filter((item) => !itemIds.has(item.id));
	data.purchases = data.purchases.filter((row) => row.id !== purchase.id);
	return `Delete purchase ${purchase.purchasedOn}`;
};

// --- Items ---

export type ItemDetails = Pick<
	Item,
	'condition' | 'location' | 'marketValueFils' | 'suggestedPriceFils' | 'grader' | 'grade' | 'certNumber'
>;

export const updateItem = (data: BusinessData, itemId: string, details: ItemDetails): string => {
	const item = find(data.items, itemId, 'item');
	Object.assign(item, details);
	return `Update ${productName(data, item.productId)}`;
};

export const addAdjustment = (
	data: BusinessData,
	input: { itemId: string; quantityChange: number; reason: string; date: string }
): string => {
	const item = find(data.items, input.itemId, 'item');
	if (!Number.isInteger(input.quantityChange) || input.quantityChange === 0) {
		throw new ChangeRefused('The change must be a whole number other than zero.');
	}
	if (!input.reason.trim()) {
		throw new ChangeRefused('Give a reason, e.g. damaged or recount.');
	}
	data.adjustments.push({ id: newId(), ...input, reason: input.reason.trim() });
	return `Adjust ${productName(data, item.productId)} by ${input.quantityChange}`;
};

// --- Selling ---

export const addListing = (
	data: BusinessData,
	input: { itemId: string; channel: Channel; quantity: number; priceFils: number; listedOn: string }
): string => {
	const item = find(data.items, input.itemId, 'item');
	requirePositiveWhole(input.quantity, 'Quantity');
	requireNotNegative(input.priceFils, 'Price');
	data.listings.push({ id: newId(), ...input, endedOn: null });
	return `List ${input.quantity} ${productName(data, item.productId)} ${input.channel === 'store' ? 'in store' : 'online'}`;
};

export const endListing = (data: BusinessData, listingId: string, endedOn: string): string => {
	const listing = find(data.listings, listingId, 'listing');
	if (listing.endedOn) {
		throw new ChangeRefused('That listing has already ended.');
	}
	listing.endedOn = endedOn;
	return 'End listing';
};

export const addReservation = (
	data: BusinessData,
	input: { itemId: string; quantity: number; note: string; reservedOn: string }
): string => {
	const item = find(data.items, input.itemId, 'item');
	requirePositiveWhole(input.quantity, 'Quantity');
	data.reservations.push({ id: newId(), ...input, note: input.note.trim(), releasedOn: null });
	return `Reserve ${input.quantity} ${productName(data, item.productId)}`;
};

export const releaseReservation = (data: BusinessData, reservationId: string, releasedOn: string): string => {
	const reservation = find(data.reservations, reservationId, 'reservation');
	if (reservation.releasedOn) {
		throw new ChangeRefused('That reservation was already released.');
	}
	reservation.releasedOn = releasedOn;
	return 'Release reservation';
};

export const addSale = (
	data: BusinessData,
	input: {
		itemId: string;
		listingId: string | null;
		channel: Channel;
		quantity: number;
		unitPriceFils: number;
		soldOn: string;
	}
): string => {
	const item = find(data.items, input.itemId, 'item');
	requirePositiveWhole(input.quantity, 'Quantity');
	requireNotNegative(input.unitPriceFils, 'Price');
	let channel = input.channel;
	if (input.listingId) {
		const listing = find(data.listings, input.listingId, 'listing');
		if (listing.endedOn) {
			throw new ChangeRefused('That listing has ended.');
		}
		channel = listing.channel;
	}
	data.sales.push({
		id: newId(),
		...input,
		channel,
		// Copied onto the sale so a later change to the rate never rewrites past sales.
		commissionRateBp: data.settings.commissionRateBp,
		deliveredOn: null,
		payoutId: null,
		returnedOn: null
	});
	return `Sell ${input.quantity} ${productName(data, item.productId)}`;
};

export const setDelivered = (data: BusinessData, saleId: string, deliveredOn: string | null): string => {
	const sale = find(data.sales, saleId, 'sale');
	if (sale.channel !== 'online') {
		throw new ChangeRefused('Only online sales have a delivery date.');
	}
	if (deliveredOn && deliveredOn < sale.soldOn) {
		throw new ChangeRefused('Delivery cannot be before the sale.');
	}
	sale.deliveredOn = deliveredOn;
	return `Delivery date for sale ${sale.soldOn}`;
};

export const markReturned = (data: BusinessData, saleId: string, returnedOn: string): string => {
	const sale = find(data.sales, saleId, 'sale');
	if (sale.returnedOn) {
		throw new ChangeRefused('That sale is already marked returned.');
	}
	sale.returnedOn = returnedOn;
	return `Return of ${productName(data, data.items.find((item) => item.id === sale.itemId)?.productId ?? '')}`;
};

// --- Money ---

export const confirmPayout = (
	data: BusinessData,
	input: { receivedOn: string; amountFils: number; note: string; saleIds: string[] }
): string => {
	requireNotNegative(input.amountFils, 'The amount');
	if (input.saleIds.length === 0) {
		throw new ChangeRefused('Tick at least one sale this payout covers.');
	}
	const payoutId = newId();
	for (const saleId of input.saleIds) {
		const sale = find(data.sales, saleId, 'sale');
		if (sale.payoutId) {
			throw new ChangeRefused('One of these sales was already paid out; your partner may have confirmed it.');
		}
		if (sale.returnedOn) {
			throw new ChangeRefused('One of these sales was returned.');
		}
		sale.payoutId = payoutId;
	}
	data.payouts.push({ id: payoutId, receivedOn: input.receivedOn, amountFils: input.amountFils, note: input.note.trim() });
	return `Payout received ${input.receivedOn}`;
};

export const undoPayout = (data: BusinessData, payoutId: string): string => {
	const payout = find(data.payouts, payoutId, 'payout');
	for (const sale of data.sales) {
		if (sale.payoutId === payoutId) {
			sale.payoutId = null;
		}
	}
	data.payouts = data.payouts.filter((row) => row.id !== payout.id);
	return `Remove payout ${payout.receivedOn}`;
};

export const addExpense = (
	data: BusinessData,
	input: { date: string; category: string; amountFils: number; note: string }
): string => {
	requirePositiveWhole(input.amountFils, 'The amount');
	if (!input.category.trim()) {
		throw new ChangeRefused('Give the expense a category.');
	}
	data.expenses.push({ id: newId(), ...input, category: input.category.trim(), note: input.note.trim() });
	return `Add expense: ${input.category.trim()}`;
};

export const deleteExpense = (data: BusinessData, expenseId: string): string => {
	const expense = find(data.expenses, expenseId, 'expense');
	data.expenses = data.expenses.filter((row) => row.id !== expense.id);
	return `Delete expense: ${expense.category}`;
};

// --- Prices ---

export const addPriceCheck = (
	data: BusinessData,
	input: {
		productId: string;
		grade: string;
		source: string;
		kind: PriceKind;
		currency: string;
		amountMinor: number;
		aedFils: number;
		checkedOn: string;
	},
	setAsMarketValue: boolean
): string => {
	const product = find(data.products, input.productId, 'product');
	requireNotNegative(input.aedFils, 'The price');
	data.priceChecks.push({ id: newId(), ...input, grade: input.grade.trim(), source: input.source.trim() });
	if (setAsMarketValue) {
		// The market value goes on this product's items of the same grade (ungraded items when no grade is given).
		for (const item of data.items) {
			if (item.productId === product.id && item.grade.trim().toLowerCase() === input.grade.trim().toLowerCase()) {
				item.marketValueFils = input.aedFils;
			}
		}
	}
	return `Price check: ${product.name}`;
};

// --- Settings ---

export const updateSettings = (data: BusinessData, loadedWith: Settings, next: Settings): string => {
	const changedSinceLoad = (Object.keys(loadedWith) as (keyof Settings)[]).some(
		(key) => data.settings[key] !== loadedWith[key]
	);
	if (changedSinceLoad) {
		throw new ChangeRefused(
			'Your partner changed the data since this page opened. The form now shows the latest values; make your change again.'
		);
	}
	data.settings = next;
	return 'Update settings';
};
