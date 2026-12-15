// Every derived number in the app comes from here. Nothing derived is stored in data.json, so correcting a price,
// fee or date corrects every total at once.
import type { BusinessData, Item, Listing, Product, Purchase, Sale, Seller, Settings } from './business-data';
import { addDays } from './dates';

// Exchange rates are multiplied as whole millionths so a rate like 3.6725 never picks up floating-point dust.
const rateMillionths = (rate: number) => Math.round(rate * 1_000_000);

// What a line of a purchase cost in AED before the delivery fee: quantity x unit price x the purchase's rate.
export const baseCostFils = (item: Pick<Item, 'quantity' | 'unitPriceMinor'>, aedRate: number): number =>
	Math.round((item.quantity * item.unitPriceMinor * rateMillionths(aedRate)) / 1_000_000);

// Splits a purchase's delivery fee across its lines by each line's share of the purchase total. Shares are rounded
// down and the fils left over go to the largest line, so the shares always add up to the fee exactly.
export const feeShares = (baseCosts: number[], feeFils: number): number[] => {
	if (baseCosts.length === 0) {
		return [];
	}
	const total = baseCosts.reduce((sum, cost) => sum + cost, 0);
	const shares =
		total === 0
			? baseCosts.map(() => 0)
			: baseCosts.map((cost) => Math.floor((feeFils * cost) / total));
	const leftover = feeFils - shares.reduce((sum, share) => sum + share, 0);
	const largest = baseCosts.indexOf(Math.max(...baseCosts));
	shares[largest] += leftover;
	return shares;
};

// The cost of some of a line's units: its whole cost scaled down, rounded to the fil.
export const costOfUnits = (lineCostFils: number, lineQuantity: number, units: number): number =>
	lineQuantity === 0 ? 0 : Math.round((lineCostFils * units) / lineQuantity);

export const commissionFils = (grossFils: number, rateBp: number): number => Math.round((grossFils * rateBp) / 10_000);

export type PayoutStatus = 'waiting' | 'due' | 'paid' | 'returned';

// Store sale: due payoutWaitDays after the sale. Online sale: due payoutWaitDays after delivery; until the delivery
// date is entered, delivery is assumed onlineDeliveryDays after the sale and the date is only an estimate.
export const payoutDue = (
	sale: Pick<Sale, 'channel' | 'soldOn' | 'deliveredOn'>,
	settings: Pick<Settings, 'payoutWaitDays' | 'onlineDeliveryDays'>
): { dueOn: string; estimated: boolean } => {
	if (sale.channel === 'store') {
		return { dueOn: addDays(sale.soldOn, settings.payoutWaitDays), estimated: false };
	}
	if (sale.deliveredOn) {
		return { dueOn: addDays(sale.deliveredOn, settings.payoutWaitDays), estimated: false };
	}
	return { dueOn: addDays(sale.soldOn, settings.onlineDeliveryDays + settings.payoutWaitDays), estimated: true };
};

export type ItemFacts = {
	item: Item;
	product: Product | undefined;
	purchase: Purchase | undefined;
	seller: Seller | undefined;
	costFils: number;
	received: boolean;
	sold: number;
	inStock: number;
	listed: number;
	reserved: number;
	available: number;
	activeChannel: Listing['channel'] | null;
	activeListingPriceFils: number | null;
};

export type SaleFacts = {
	sale: Sale;
	grossFils: number;
	commissionFils: number;
	netFils: number;
	costFils: number;
	profitFils: number;
	dueOn: string;
	estimated: boolean;
	status: PayoutStatus;
};

export type Analysis = {
	items: Map<string, ItemFacts>;
	listingRemaining: Map<string, number>;
	sales: Map<string, SaleFacts>;
	purchaseTotals: Map<string, { baseFils: number; totalFils: number }>;
	problems: string[];
};

const byId = <T extends { id: string }>(rows: T[]) => new Map(rows.map((row) => [row.id, row]));

export const analyse = (data: BusinessData, todayIs: string): Analysis => {
	const products = byId(data.products);
	const sellers = byId(data.sellers);
	const purchases = byId(data.purchases);
	const problems: string[] = [];

	// Cost per line, with its share of the purchase's fee.
	const lineCost = new Map<string, number>();
	const purchaseTotals = new Map<string, { baseFils: number; totalFils: number }>();
	const linesByPurchase = new Map<string, Item[]>();
	for (const item of data.items) {
		const lines = linesByPurchase.get(item.purchaseId) ?? [];
		lines.push(item);
		linesByPurchase.set(item.purchaseId, lines);
	}
	for (const purchase of data.purchases) {
		const lines = linesByPurchase.get(purchase.id) ?? [];
		const bases = lines.map((line) => baseCostFils(line, purchase.aedRate));
		const shares = feeShares(bases, purchase.deliveryFeeFils);
		lines.forEach((line, index) => lineCost.set(line.id, bases[index] + shares[index]));
		const baseFils = bases.reduce((sum, base) => sum + base, 0);
		purchaseTotals.set(purchase.id, { baseFils, totalFils: baseFils + (lines.length > 0 ? purchase.deliveryFeeFils : 0) });
	}

	const soldByItem = new Map<string, number>();
	const soldByListing = new Map<string, number>();
	for (const sale of data.sales) {
		if (sale.listingId) {
			// Returned units go back to stock, not back onto the listing.
			soldByListing.set(sale.listingId, (soldByListing.get(sale.listingId) ?? 0) + sale.quantity);
		}
		if (!sale.returnedOn) {
			soldByItem.set(sale.itemId, (soldByItem.get(sale.itemId) ?? 0) + sale.quantity);
		}
	}
	const adjustedByItem = new Map<string, number>();
	for (const adjustment of data.adjustments) {
		adjustedByItem.set(adjustment.itemId, (adjustedByItem.get(adjustment.itemId) ?? 0) + adjustment.quantityChange);
	}
	const reservedByItem = new Map<string, number>();
	for (const reservation of data.reservations) {
		if (!reservation.releasedOn) {
			reservedByItem.set(reservation.itemId, (reservedByItem.get(reservation.itemId) ?? 0) + reservation.quantity);
		}
	}

	// Listing problems are reported after item problems; "3 short" says more than "a listing is oversold".
	const listingProblems: string[] = [];
	const listingRemaining = new Map<string, number>();
	const listedByItem = new Map<string, number>();
	const channelsByItem = new Map<string, Set<Listing['channel']>>();
	const priceByItem = new Map<string, number>();
	for (const listing of data.listings) {
		const remaining = listing.quantity - (soldByListing.get(listing.id) ?? 0);
		listingRemaining.set(listing.id, remaining);
		if (remaining < 0) {
			listingProblems.push(`a listing has ${-remaining} more sold than were listed`);
		}
		if (!listing.endedOn && remaining > 0) {
			listedByItem.set(listing.itemId, (listedByItem.get(listing.itemId) ?? 0) + remaining);
			const channels = channelsByItem.get(listing.itemId) ?? new Set();
			channels.add(listing.channel);
			channelsByItem.set(listing.itemId, channels);
			priceByItem.set(listing.itemId, listing.priceFils);
		}
	}

	const items = new Map<string, ItemFacts>();
	for (const item of data.items) {
		const purchase = purchases.get(item.purchaseId);
		const product = products.get(item.productId);
		const received = purchase?.status === 'received';
		const sold = soldByItem.get(item.id) ?? 0;
		const inStock = (received ? item.quantity : 0) - sold + (adjustedByItem.get(item.id) ?? 0);
		const listed = listedByItem.get(item.id) ?? 0;
		const reserved = reservedByItem.get(item.id) ?? 0;
		const available = inStock - listed - reserved;
		const channels = channelsByItem.get(item.id);
		const name = product?.name ?? 'an item';
		if (available < 0) {
			problems.push(
				received
					? `${name} would be ${-available} short: more listed, reserved or sold than in stock`
					: `${name} has not been received yet, so it cannot be listed, reserved or sold`
			);
		}
		if (channels && channels.size > 1) {
			problems.push(`${name} is listed in store and online at once`);
		}
		items.set(item.id, {
			item,
			product,
			purchase,
			seller: purchase ? sellers.get(purchase.sellerId) : undefined,
			costFils: lineCost.get(item.id) ?? 0,
			received,
			sold,
			inStock,
			listed,
			reserved,
			available,
			activeChannel: channels ? [...channels][0] : null,
			activeListingPriceFils: priceByItem.get(item.id) ?? null
		});
	}

	const sales = new Map<string, SaleFacts>();
	for (const sale of data.sales) {
		const facts = items.get(sale.itemId);
		const grossFils = sale.quantity * sale.unitPriceFils;
		const commission = commissionFils(grossFils, sale.commissionRateBp);
		const costFils = facts ? costOfUnits(facts.costFils, facts.item.quantity, sale.quantity) : 0;
		const { dueOn, estimated } = payoutDue(sale, data.settings);
		const status: PayoutStatus = sale.returnedOn
			? 'returned'
			: sale.payoutId
				? 'paid'
				: todayIs >= dueOn
					? 'due'
					: 'waiting';
		sales.set(sale.id, {
			sale,
			grossFils,
			commissionFils: commission,
			netFils: grossFils - commission,
			costFils,
			profitFils: grossFils - commission - costFils,
			dueOn,
			estimated,
			status
		});
	}

	return { items, listingRemaining, sales, purchaseTotals, problems: [...problems, ...listingProblems] };
};

export type Totals = {
	investedFils: number;
	stockAtCostFils: number;
	stockAtMarketFils: number;
	stockWithoutMarketValue: number;
	salesNetFils: number;
	expensesFils: number;
	realisedProfitFils: number;
	projectedProfitFils: number;
	stockWithoutPrice: number;
	waitingFils: number;
	dueFils: number;
	receivedFils: number;
};

export const totals = (data: BusinessData, analysis: Analysis): Totals => {
	const expensesFils = data.expenses.reduce((sum, expense) => sum + expense.amountFils, 0);
	let itemCosts = 0;
	let stockAtCostFils = 0;
	let stockAtMarketFils = 0;
	let stockWithoutMarketValue = 0;
	let projectedFromStock = 0;
	let stockWithoutPrice = 0;
	for (const facts of analysis.items.values()) {
		itemCosts += facts.costFils;
		if (facts.inStock <= 0) {
			continue;
		}
		const costOfStock = costOfUnits(facts.costFils, facts.item.quantity, facts.inStock);
		stockAtCostFils += costOfStock;
		if (facts.item.marketValueFils === null) {
			stockWithoutMarketValue += 1;
		} else {
			stockAtMarketFils += facts.inStock * facts.item.marketValueFils;
		}
		const priceFils = facts.activeListingPriceFils ?? facts.item.suggestedPriceFils;
		if (priceFils === null) {
			stockWithoutPrice += 1;
		} else {
			const gross = facts.inStock * priceFils;
			projectedFromStock += gross - commissionFils(gross, data.settings.commissionRateBp) - costOfStock;
		}
	}
	let salesNetFils = 0;
	let salesProfit = 0;
	let waitingFils = 0;
	let dueFils = 0;
	for (const facts of analysis.sales.values()) {
		if (facts.status === 'returned') {
			continue;
		}
		salesNetFils += facts.netFils;
		salesProfit += facts.profitFils;
		if (facts.status === 'waiting') {
			waitingFils += facts.netFils;
		} else if (facts.status === 'due') {
			dueFils += facts.netFils;
		}
	}
	const realisedProfitFils = salesProfit - expensesFils;
	return {
		investedFils: itemCosts + expensesFils,
		stockAtCostFils,
		stockAtMarketFils,
		stockWithoutMarketValue,
		salesNetFils,
		expensesFils,
		realisedProfitFils,
		projectedProfitFils: realisedProfitFils + projectedFromStock,
		stockWithoutPrice,
		waitingFils,
		dueFils,
		receivedFils: data.payouts.reduce((sum, payout) => sum + payout.amountFils, 0)
	};
};
