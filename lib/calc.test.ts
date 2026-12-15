import { describe, expect, test } from 'vitest';
import {
	addListing,
	addPurchase,
	addReservation,
	addSale,
	addAdjustment,
	ChangeRefused,
	confirmPayout,
	markReturned,
	setDelivered,
	setPurchaseStatus,
	type LineInput
} from './actions';
import { emptyData, parseBusinessData, type BusinessData } from './business-data';
import { analyse, baseCostFils, feeShares, payoutDue, totals } from './calc';

const settings = { commissionRateBp: 1000, payoutWaitDays: 7, onlineDeliveryDays: 2, bidDeliveryFeeFils: 1500 };

const line = (name: string, quantity: number, unitPriceMinor: number): LineInput => ({
	product: { tcg: 'Pokémon', name, set: 'Test set', number: '', kind: 'sealed', language: 'English', variant: '', tcgdexId: null, imageUrl: null },
	quantity,
	unitPriceMinor,
	condition: '',
	location: '',
	suggestedPriceFils: null,
	grader: '',
	grade: '',
	certNumber: ''
});

// A bid purchase of a AED 400 box and a AED 100 pack with the AED 15 fee, received.
const boughtBoxAndPack = (): BusinessData => {
	const data = emptyData(settings);
	addPurchase(data, {
		kind: 'bid',
		sellerName: 'Seller A',
		sellerPlatform: 'Bid app',
		purchasedOn: '2026-12-01',
		currency: 'AED',
		aedRate: 1,
		deliveryFeeFils: 1500,
		reference: '',
		notes: '',
		lines: [line('Booster box', 1, 40000), line('Booster pack', 1, 10000)]
	});
	setPurchaseStatus(data, data.purchases[0].id, 'paid', 'received');
	return data;
};

const itemNamed = (data: BusinessData, name: string) => {
	const product = data.products.find((candidate) => candidate.name === name)!;
	return data.items.find((item) => item.productId === product.id)!;
};

describe('cost', () => {
	test('the plan example: AED 400 box and AED 100 pack take AED 12 and AED 3 of the AED 15 fee', () => {
		expect(feeShares([40000, 10000], 1500)).toEqual([1200, 300]);
	});

	test('fee shares always add up to the fee; leftover fils go to the largest line', () => {
		const shares = feeShares([10000, 10000, 10001], 1500);
		expect(shares.reduce((sum, share) => sum + share, 0)).toBe(1500);
		expect(shares).toEqual([499, 499, 502]);
	});

	test('USD at the peg: 3 cards at USD 12.50 = AED 137.72 (37.50 x 3.6725 = 137.71875, rounded)', () => {
		expect(baseCostFils({ quantity: 3, unitPriceMinor: 1250 }, 3.6725)).toBe(13772);
	});

	test('item cost includes its fee share', () => {
		const data = boughtBoxAndPack();
		const analysis = analyse(data, '2026-12-02');
		expect(analysis.items.get(itemNamed(data, 'Booster box').id)!.costFils).toBe(41200);
		expect(analysis.items.get(itemNamed(data, 'Booster pack').id)!.costFils).toBe(10300);
	});

	test('a direct purchase has no fee and is received at once', () => {
		const data = emptyData(settings);
		addPurchase(data, {
			kind: 'direct',
			sellerName: 'Shop',
			sellerPlatform: '',
			purchasedOn: '2026-12-01',
			currency: 'AED',
			aedRate: 1,
			deliveryFeeFils: 1500,
			reference: '',
			notes: '',
			lines: [line('Tin', 2, 5000)]
		});
		expect(data.purchases[0]).toMatchObject({ status: 'received', deliveryFeeFils: 0 });
		expect(analyse(data, '2026-12-01').items.get(data.items[0].id)!.inStock).toBe(2);
	});
});

describe('stock counts', () => {
	test('nothing is in stock until the purchase is received', () => {
		const data = boughtBoxAndPack();
		setPurchaseStatus(data, data.purchases[0].id, 'received', 'shipped');
		expect(analyse(data, '2026-12-02').items.get(itemNamed(data, 'Booster box').id)!.inStock).toBe(0);
	});

	test('listing, reserving, selling and adjusting move the right counts', () => {
		const data = emptyData(settings);
		addPurchase(data, {
			kind: 'direct', sellerName: 'Shop', sellerPlatform: '', purchasedOn: '2026-12-01', currency: 'AED', aedRate: 1,
			deliveryFeeFils: 0, reference: '', notes: '', lines: [line('Pack', 10, 2000)]
		});
		const itemId = data.items[0].id;
		addListing(data, { itemId, channel: 'store', quantity: 4, priceFils: 3000, listedOn: '2026-12-02' });
		addReservation(data, { itemId, quantity: 2, note: 'for Sam', reservedOn: '2026-12-02' });
		addSale(data, { itemId, listingId: data.listings[0].id, channel: 'store', quantity: 1, unitPriceFils: 3000, soldOn: '2026-12-03' });
		addSale(data, { itemId, listingId: null, channel: 'online', quantity: 1, unitPriceFils: 3200, soldOn: '2026-12-03' });
		addAdjustment(data, { itemId, quantityChange: -1, reason: 'damaged', date: '2026-12-04' });
		const facts = analyse(data, '2026-12-04').items.get(itemId)!;
		expect(facts).toMatchObject({ inStock: 7, listed: 3, reserved: 2, available: 2 });
		markReturned(data, data.sales[1].id, '2026-12-05');
		expect(analyse(data, '2026-12-05').items.get(itemId)!).toMatchObject({ inStock: 8, listed: 3, available: 3 });
	});

	test('overselling, listing more than available, and listing on both channels are reported', () => {
		const data = boughtBoxAndPack();
		const itemId = itemNamed(data, 'Booster box').id;
		addSale(data, { itemId, listingId: null, channel: 'store', quantity: 2, unitPriceFils: 50000, soldOn: '2026-12-03' });
		expect(analyse(data, '2026-12-03').problems.join()).toMatch(/1 short/);

		const second = boughtBoxAndPack();
		const packId = itemNamed(second, 'Booster pack').id;
		addListing(second, { itemId: packId, channel: 'store', quantity: 1, priceFils: 1, listedOn: '2026-12-03' });
		addReservation(second, { itemId: packId, quantity: 1, note: '', reservedOn: '2026-12-03' });
		expect(analyse(second, '2026-12-03').problems.join()).toMatch(/short/);

		const third = emptyData(settings);
		addPurchase(third, {
			kind: 'direct', sellerName: 'Shop', sellerPlatform: '', purchasedOn: '2026-12-01', currency: 'AED', aedRate: 1,
			deliveryFeeFils: 0, reference: '', notes: '', lines: [line('Pack', 4, 2000)]
		});
		const id = third.items[0].id;
		addListing(third, { itemId: id, channel: 'store', quantity: 1, priceFils: 1, listedOn: '2026-12-03' });
		addListing(third, { itemId: id, channel: 'online', quantity: 1, priceFils: 1, listedOn: '2026-12-03' });
		expect(analyse(third, '2026-12-03').problems.join()).toMatch(/in store and online at once/);
	});

	test('a status change refuses when the partner already moved it', () => {
		const data = boughtBoxAndPack();
		expect(() => setPurchaseStatus(data, data.purchases[0].id, 'paid', 'shipped')).toThrow(ChangeRefused);
	});
});

describe('sales and payouts', () => {
	test('gross, commission, net and profit', () => {
		const data = boughtBoxAndPack();
		const itemId = itemNamed(data, 'Booster box').id;
		addSale(data, { itemId, listingId: null, channel: 'store', quantity: 1, unitPriceFils: 55000, soldOn: '2026-12-03' });
		const sale = analyse(data, '2026-12-03').sales.get(data.sales[0].id)!;
		expect(sale).toMatchObject({ grossFils: 55000, commissionFils: 5500, netFils: 49500, costFils: 41200, profitFils: 8300 });
	});

	test('store sale: due exactly 7 days after the sale', () => {
		expect(payoutDue({ channel: 'store', soldOn: '2026-12-02', deliveredOn: null }, settings)).toEqual({
			dueOn: '2026-12-09',
			estimated: false
		});
	});

	test('online sale: 7 days after delivery, estimated at 2 days of delivery until the date is entered', () => {
		expect(payoutDue({ channel: 'online', soldOn: '2026-12-02', deliveredOn: null }, settings)).toEqual({
			dueOn: '2026-12-11',
			estimated: true
		});
		expect(payoutDue({ channel: 'online', soldOn: '2026-12-02', deliveredOn: '2026-12-03' }, settings)).toEqual({
			dueOn: '2026-12-10',
			estimated: false
		});
	});

	test('across a month end', () => {
		expect(payoutDue({ channel: 'store', soldOn: '2026-12-28', deliveredOn: null }, settings).dueOn).toBe('2027-01-04');
	});

	test('payout status moves from waiting to due to paid', () => {
		const data = boughtBoxAndPack();
		const itemId = itemNamed(data, 'Booster pack').id;
		addSale(data, { itemId, listingId: null, channel: 'online', quantity: 1, unitPriceFils: 15000, soldOn: '2026-12-02' });
		const saleId = data.sales[0].id;
		expect(analyse(data, '2026-12-10').sales.get(saleId)!.status).toBe('waiting');
		setDelivered(data, saleId, '2026-12-03');
		expect(analyse(data, '2026-12-10').sales.get(saleId)!.status).toBe('due');
		confirmPayout(data, { receivedOn: '2026-12-10', amountFils: 13500, note: '', saleIds: [saleId] });
		expect(analyse(data, '2026-12-10').sales.get(saleId)!.status).toBe('paid');
		expect(() => confirmPayout(data, { receivedOn: '2026-12-11', amountFils: 1, note: '', saleIds: [saleId] })).toThrow(
			ChangeRefused
		);
	});

	test('the commission rate is copied onto the sale', () => {
		const data = boughtBoxAndPack();
		addSale(data, { itemId: data.items[0].id, listingId: null, channel: 'store', quantity: 1, unitPriceFils: 100, soldOn: '2026-12-03' });
		data.settings.commissionRateBp = 2000;
		expect(data.sales[0].commissionRateBp).toBe(1000);
	});
});

describe('totals', () => {
	test('invested, stock, profit and payouts', () => {
		const data = boughtBoxAndPack();
		const box = itemNamed(data, 'Booster box');
		const pack = itemNamed(data, 'Booster pack');
		box.marketValueFils = 60000;
		pack.suggestedPriceFils = 20000;
		addSale(data, { itemId: box.id, listingId: null, channel: 'store', quantity: 1, unitPriceFils: 55000, soldOn: '2026-12-03' });
		data.expenses.push({ id: 'e', date: '2026-12-03', category: 'Sleeves', amountFils: 2000, note: '' });
		const result = totals(data, analyse(data, '2026-12-05'));
		expect(result).toMatchObject({
			investedFils: 41200 + 10300 + 2000,
			stockAtCostFils: 10300,
			stockAtMarketFils: 0,
			stockWithoutMarketValue: 1,
			realisedProfitFils: 8300 - 2000,
			// The pack at its suggested AED 200: 20000 - 2000 commission - 10300 cost = 7700.
			projectedProfitFils: 8300 - 2000 + 7700,
			waitingFils: 49500,
			dueFils: 0
		});
	});
});

describe('data file versions', () => {
	test('a version 1 file is read as version 2 with the new payout rule', () => {
		const version1 = JSON.stringify({
			formatVersion: 1,
			settings: { commissionRateBp: 1000, payoutWaitDays: 10, payoutWeekday: 1, bidDeliveryFeeFils: 1500 },
			...Object.fromEntries(
				['products', 'sellers', 'purchases', 'items', 'listings', 'reservations', 'sales', 'adjustments', 'payouts', 'priceChecks', 'expenses'].map(
					(name) => [name, []]
				)
			)
		});
		expect(parseBusinessData(version1)).toMatchObject({
			formatVersion: 2,
			settings: { commissionRateBp: 1000, payoutWaitDays: 7, onlineDeliveryDays: 2, bidDeliveryFeeFils: 1500 }
		});
	});
});
