// One CSV per record type, for spreadsheets. Amounts stored x100 come out as normal decimals, and the column says
// which currency: "...Fils" columns become "... (AED)", "...Minor" columns stay in the row's own currency.
const cell = (value: unknown): string => {
	const text = value === null || value === undefined ? '' : String(value);
	return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

const heading = (key: string) =>
	key.endsWith('Fils') ? `${key.slice(0, -4)} (AED)` : key.endsWith('Minor') ? `${key.slice(0, -5)} (own currency)` : key;

export const toCsv = (rows: Record<string, unknown>[]): string => {
	const keys = [...new Set(rows.flatMap((row) => Object.keys(row)))];
	const lines = [keys.map(heading).map(cell).join(',')];
	for (const row of rows) {
		lines.push(
			keys
				.map((key) => {
					const value = row[key];
					return cell((key.endsWith('Fils') || key.endsWith('Minor')) && typeof value === 'number' ? (value / 100).toFixed(2) : value);
				})
				.join(',')
		);
	}
	return `${lines.join('\r\n')}\r\n`;
};

export const download = (fileName: string, text: string) => {
	// The byte-order mark makes Excel read the file as UTF-8, so Japanese names survive.
	const url = URL.createObjectURL(new Blob(['﻿', text], { type: 'text/csv;charset=utf-8' }));
	const link = document.createElement('a');
	link.href = url;
	link.download = fileName;
	link.click();
	URL.revokeObjectURL(url);
};
