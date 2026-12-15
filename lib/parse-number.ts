// Forgiving number input: "10%", "AED 15", "12,5" and " 7 " all read as numbers. Returns null when no number is there.
export const parseLooseNumber = (text: string): number | null => {
	let cleaned = text.replace(/[^\d.,-]/g, '');
	if (!cleaned.includes('.') && /,\d{1,2}$/.test(cleaned)) {
		cleaned = cleaned.replace(',', '.');
	}
	cleaned = cleaned.replace(/,/g, '');
	if (cleaned === '' || cleaned === '-' || cleaned === '.') {
		return null;
	}
	const value = Number(cleaned);
	return Number.isFinite(value) ? value : null;
};
