// AED per unit of another currency. The dirham is pegged at 3.6725 per US dollar, so USD needs no lookup; any
// other currency goes through its USD rate from Frankfurter (api.frankfurter.dev/v1, ECB reference rates, no key).
export const aedPerUsd = 3.6725;

const cache = new Map<string, number>();

export const knownAedRate = (currency: string): number | null => {
	const code = currency.trim().toUpperCase();
	if (code === 'AED') {
		return 1;
	}
	if (code === 'USD') {
		return aedPerUsd;
	}
	return null;
};

// day: 'YYYY-MM-DD' for that day's rate (the last published one before it on weekends), or 'latest'.
export const aedRate = async (currency: string, day: string | 'latest' = 'latest'): Promise<number> => {
	const code = currency.trim().toUpperCase();
	const known = knownAedRate(code);
	if (known !== null) {
		return known;
	}
	const key = `${code}@${day}`;
	const cached = cache.get(key);
	if (cached) {
		return cached;
	}
	const response = await fetch(`https://api.frankfurter.dev/v1/${day}?base=${encodeURIComponent(code)}&symbols=USD`);
	if (!response.ok) {
		throw new Error(`No exchange rate for ${code}: Frankfurter answered ${response.status}.`);
	}
	const body = await response.json();
	const usd = body?.rates?.USD;
	if (typeof usd !== 'number') {
		throw new Error(`No exchange rate for ${code} from Frankfurter.`);
	}
	const rate = Math.round(usd * aedPerUsd * 1_000_000) / 1_000_000;
	cache.set(key, rate);
	return rate;
};
