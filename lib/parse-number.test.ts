import { describe, expect, it } from 'vitest';
import { parseLooseNumber } from './parse-number';

describe('parseLooseNumber', () => {
	it.each([
		['10', 10],
		['10%', 10],
		[' 12.5 ', 12.5],
		['12,5', 12.5],
		['AED 15', 15],
		['AED 1,250', 1250],
		['1,250.50', 1250.5],
		['0', 0]
	])('reads %j as %d', (text, expected) => {
		expect(parseLooseNumber(text)).toBe(expected);
	});

	it.each(['', 'abc', '-', '.'])('reads %j as nothing', (text) => {
		expect(parseLooseNumber(text)).toBeNull();
	});
});
