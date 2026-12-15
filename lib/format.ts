import { parseLooseNumber } from './parse-number';

const aedFormat = new Intl.NumberFormat('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const aed = (fils: number | null | undefined): string =>
	fils === null || fils === undefined ? '-' : `AED ${aedFormat.format(fils / 100)}`;

export const amount = (minor: number, currency: string): string => `${currency} ${aedFormat.format(minor / 100)}`;

// "AED 1,250.50" -> 125050. Null when nothing numeric was typed.
export const toHundredths = (text: string): number | null => {
	const value = parseLooseNumber(text);
	return value === null ? null : Math.round(value * 100);
};

export const toWhole = (text: string): number | null => {
	const value = parseLooseNumber(text);
	return value === null ? null : Math.round(value);
};

export const fromHundredths = (minor: number | null): string => (minor === null ? '' : (minor / 100).toFixed(2));

export const productLabel = (product: { name: string; set: string; number: string; language: string; variant: string } | undefined) =>
	product
		? [product.name, product.set, product.number && `#${product.number}`, product.variant, product.language]
				.filter(Boolean)
				.join(' · ')
		: 'Unknown product';
