// Reads and writes data.json in the private data repo through GitHub's REST API (repository contents endpoints).
// Every save is a commit by the partner whose token made it.
import { dataRepo } from './config';
import { parseBusinessData, type BusinessData } from './business-data';

const apiRoot = 'https://api.github.com';

export class ConflictError extends Error {}

export class GitHubError extends Error {
	constructor(
		message: string,
		readonly status: number
	) {
		super(message);
	}
}

// The contents API carries file bodies as base64; going through bytes keeps non-ASCII text (e.g. Japanese card names) intact.
export const encodeBase64Utf8 = (text: string): string => {
	const bytes = new TextEncoder().encode(text);
	let binary = '';
	for (const byte of bytes) {
		binary += String.fromCharCode(byte);
	}
	return btoa(binary);
};

export const decodeBase64Utf8 = (base64: string): string => {
	const binary = atob(base64.replace(/\s/g, ''));
	const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
	return new TextDecoder().decode(bytes);
};

const contentsUrl = () =>
	`${apiRoot}/repos/${dataRepo.owner}/${dataRepo.name}/contents/${dataRepo.path}`;

const headers = (token: string) => ({
	Accept: 'application/vnd.github+json',
	Authorization: `Bearer ${token}`,
	'X-GitHub-Api-Version': '2022-11-28'
});

const readableError = async (response: Response): Promise<GitHubError> => {
	if (response.status === 401) {
		return new GitHubError('GitHub refused the token: it is wrong or has expired. Paste a new one.', 401);
	}
	if (response.status === 403 || response.status === 404) {
		return new GitHubError(
			`GitHub answered ${response.status}: this token cannot reach ${dataRepo.owner}/${dataRepo.name}, or ${dataRepo.path} is missing there. Check the token's repository access and Contents permission.`,
			response.status
		);
	}
	const body = await response.json().catch(() => null);
	return new GitHubError(
		`GitHub answered ${response.status}: ${body?.message ?? response.statusText}`,
		response.status
	);
};

export type LoadedData = { data: BusinessData; sha: string };

export const loadData = async (token: string, fetchFn: typeof fetch = fetch): Promise<LoadedData> => {
	// no-store: a cached copy would carry an old sha and make the next save conflict.
	const response = await fetchFn(`${contentsUrl()}?ref=${dataRepo.branch}`, {
		headers: headers(token),
		cache: 'no-store'
	});
	if (!response.ok) {
		throw await readableError(response);
	}
	const body = await response.json();
	if (body.encoding !== 'base64') {
		// GitHub returns files over 1 MB without inline content.
		throw new GitHubError(`${dataRepo.path} came back without its content (encoding "${body.encoding}").`, 200);
	}
	return { data: parseBusinessData(decodeBase64Utf8(body.content)), sha: body.sha };
};

// sha = the version this save replaces. If the file changed since it was loaded, GitHub refuses with 409.
export const saveData = async (
	token: string,
	data: BusinessData,
	sha: string,
	message: string,
	fetchFn: typeof fetch = fetch
): Promise<string> => {
	const response = await fetchFn(contentsUrl(), {
		method: 'PUT',
		headers: { ...headers(token), 'Content-Type': 'application/json' },
		body: JSON.stringify({
			message,
			content: encodeBase64Utf8(`${JSON.stringify(data, null, '\t')}\n`),
			sha,
			branch: dataRepo.branch
		})
	});
	if (response.status === 409) {
		throw new ConflictError('The data changed since this page loaded.');
	}
	if (!response.ok) {
		throw await readableError(response);
	}
	const body = await response.json();
	return body.content.sha;
};
