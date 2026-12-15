import { describe, expect, it } from 'vitest';
import type { BusinessData } from './business-data';
import {
	ConflictError,
	GitHubError,
	decodeBase64Utf8,
	encodeBase64Utf8,
	loadData,
	saveData
} from './github-store';

const sampleData = (): BusinessData => ({
	formatVersion: 1,
	settings: { commissionRateBp: 1000, payoutWaitDays: 10, payoutWeekday: 1, bidDeliveryFeeFils: 1500 },
	products: [{ name: 'リザードンex' }],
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

// A stand-in for GitHub's contents endpoint: one file, one sha, refuses a save made against an old sha.
const fakeGitHub = (initial: BusinessData) => {
	let fileText = JSON.stringify(initial);
	let fileSha = 'sha-1';
	let version = 1;
	const requests: { method: string; body: unknown }[] = [];

	const fetchFn = (async (_url: string, init?: RequestInit) => {
		const method = init?.method ?? 'GET';
		const body = init?.body ? JSON.parse(String(init.body)) : undefined;
		requests.push({ method, body });
		if (method === 'GET') {
			// GitHub wraps base64 at 60 characters; the decoder must ignore the line breaks.
			const wrapped = encodeBase64Utf8(fileText).replace(/(.{60})/g, '$1\n');
			return Response.json({ type: 'file', encoding: 'base64', content: wrapped, sha: fileSha });
		}
		if (body.sha !== fileSha) {
			return Response.json({ message: 'is at a different sha' }, { status: 409 });
		}
		fileText = decodeBase64Utf8(body.content);
		version += 1;
		fileSha = `sha-${version}`;
		return Response.json({ content: { sha: fileSha } });
	}) as typeof fetch;

	return { fetchFn, requests, currentText: () => fileText };
};

describe('base64 for the contents API', () => {
	it('round-trips non-ASCII text', () => {
		const text = 'ポケモンカード · Café · AED 15.00';
		expect(decodeBase64Utf8(encodeBase64Utf8(text))).toBe(text);
	});
});

describe('loadData', () => {
	it('decodes the file and returns its sha', async () => {
		const github = fakeGitHub(sampleData());
		const loaded = await loadData('token', github.fetchFn);
		expect(loaded.sha).toBe('sha-1');
		expect(loaded.data).toEqual(sampleData());
	});

	it('turns a refused token into a readable error', async () => {
		const fetchFn = (async () => Response.json({ message: 'Bad credentials' }, { status: 401 })) as typeof fetch;
		await expect(loadData('wrong', fetchFn)).rejects.toThrow(GitHubError);
		await expect(loadData('wrong', fetchFn)).rejects.toThrow(/wrong or has expired/);
	});

	it('refuses a file with invalid settings', async () => {
		const broken = sampleData();
		broken.settings.payoutWeekday = 9;
		const github = fakeGitHub(broken);
		await expect(loadData('token', github.fetchFn)).rejects.toThrow(/payout weekday/);
	});
});

describe('saveData', () => {
	it('sends the sha it was loaded from and the new content', async () => {
		const github = fakeGitHub(sampleData());
		const loaded = await loadData('token', github.fetchFn);
		const changed = { ...loaded.data, settings: { ...loaded.data.settings, commissionRateBp: 1200 } };

		const newSha = await saveData('token', changed, loaded.sha, 'Update settings', github.fetchFn);

		expect(newSha).toBe('sha-2');
		const put = github.requests.at(-1);
		expect(put?.method).toBe('PUT');
		expect(put?.body).toMatchObject({ sha: 'sha-1', message: 'Update settings', branch: 'main' });
		expect(JSON.parse(github.currentText()).settings.commissionRateBp).toBe(1200);
	});

	it('refuses the second of two saves made from the same version', async () => {
		const github = fakeGitHub(sampleData());
		const partnerA = await loadData('token-a', github.fetchFn);
		const partnerB = await loadData('token-b', github.fetchFn);

		await saveData('token-a', partnerA.data, partnerA.sha, 'A saves first', github.fetchFn);

		await expect(
			saveData('token-b', partnerB.data, partnerB.sha, 'B saves second', github.fetchFn)
		).rejects.toThrow(ConflictError);
	});
});
