// Card search and prices from TCGdex (api.tcgdex.net), which is free and needs no key.
// Field names follow tcgdex.dev's REST reference; prices come from Cardmarket (EUR) and TCGplayer (USD) via TCGdex.
const root = 'https://api.tcgdex.net/v2';

export const tcgdexLanguages = [
	{ code: 'en', label: 'English' },
	{ code: 'ja', label: 'Japanese' },
	{ code: 'fr', label: 'French' },
	{ code: 'de', label: 'German' },
	{ code: 'es', label: 'Spanish' },
	{ code: 'it', label: 'Italian' },
	{ code: 'pt', label: 'Portuguese' }
] as const;

export type LanguageCode = (typeof tcgdexLanguages)[number]['code'];

export type CardBrief = { id: string; localId: string; name: string; image?: string };

export type CardDetail = CardBrief & {
	rarity?: string;
	set?: { id: string; name: string };
	pricing?: {
		cardmarket?: Record<string, number | string | null>;
		tcgplayer?: Record<string, string | Record<string, number | null>>;
	};
};

// TCGdex image addresses take a quality and a format on the end.
export const cardImage = (card: { image?: string }) => (card.image ? `${card.image}/low.webp` : null);

const getJson = async <T>(url: string): Promise<T> => {
	const response = await fetch(url);
	if (!response.ok) {
		throw new Error(`TCGdex answered ${response.status}.`);
	}
	return response.json();
};

export const searchCards = (name: string, language: LanguageCode) =>
	getJson<CardBrief[]>(
		`${root}/${language}/cards?name=${encodeURIComponent(name.trim())}&pagination:page=1&pagination:itemsPerPage=40`
	);

export const cardDetail = (id: string, language: LanguageCode) =>
	getJson<CardDetail>(`${root}/${language}/cards/${encodeURIComponent(id)}`);

export type PriceLine = { source: string; label: string; currency: string; amount: number };

const cardmarketLabels: Record<string, string> = {
	trend: 'trend',
	avg: 'average',
	avg30: '30-day average',
	low: 'lowest',
	'trend-holo': 'holo trend',
	'avg-holo': 'holo average',
	'avg30-holo': 'holo 30-day average',
	'low-holo': 'holo lowest'
};

// Flattens whatever price fields a card has into rows; a card with no pricing gives no rows.
export const priceLines = (card: CardDetail): PriceLine[] => {
	const lines: PriceLine[] = [];
	const cardmarket = card.pricing?.cardmarket;
	if (cardmarket) {
		const currency = typeof cardmarket.unit === 'string' ? cardmarket.unit : 'EUR';
		for (const [key, label] of Object.entries(cardmarketLabels)) {
			const value = cardmarket[key];
			if (typeof value === 'number' && value > 0) {
				lines.push({ source: 'Cardmarket', label, currency, amount: value });
			}
		}
	}
	const tcgplayer = card.pricing?.tcgplayer;
	if (tcgplayer) {
		const currency = typeof tcgplayer.unit === 'string' ? tcgplayer.unit : 'USD';
		for (const [variant, prices] of Object.entries(tcgplayer)) {
			if (typeof prices !== 'object' || prices === null) {
				continue;
			}
			for (const [key, label] of [
				['marketPrice', 'market'],
				['lowPrice', 'low'],
				['midPrice', 'mid']
			] as const) {
				const value = prices[key];
				if (typeof value === 'number' && value > 0) {
					lines.push({ source: 'TCGplayer', label: `${variant} ${label}`, currency, amount: value });
				}
			}
		}
	}
	return lines;
};
