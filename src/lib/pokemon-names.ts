// Turns the Pokémon in an English card name into its name in another language, using PokéAPI (pokeapi.co, free,
// no key): its species list gives every Pokémon's English identifier, and each species lists its official names
// by language. "Mega Darkrai ex" -> Darkrai -> ダークライ, which TCGdex then finds inside "メガダークライex".
const root = 'https://pokeapi.co/api/v2';
const storageKey = 'tcg-business-os.pokemon-species';

// PokéAPI language names for the TCGdex languages that have them. PokéAPI has no Portuguese names.
const pokeapiLanguages: Record<string, string[]> = {
	ja: ['ja-Hrkt', 'ja'],
	fr: ['fr'],
	de: ['de'],
	es: ['es'],
	it: ['it']
};

// PokéAPI identifiers are lower case with hyphens and no punctuation: "mr-mime", "farfetchd", "ho-oh".
const words = (text: string) =>
	text
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '')
		.toLowerCase()
		.replace(/['’.:]/g, '')
		.split(/[^a-z0-9]+/)
		.filter(Boolean);

// The longest run of words that is a species identifier, so "Mr. Mime" wins over a shorter match inside it.
export const findSpecies = (typed: string, species: Set<string>): string | null => {
	const list = words(typed);
	for (let length = Math.min(3, list.length); length >= 1; length -= 1) {
		for (let start = 0; start + length <= list.length; start += 1) {
			const candidate = list.slice(start, start + length).join('-');
			if (species.has(candidate)) {
				return candidate;
			}
		}
	}
	return null;
};

let speciesList: Promise<Set<string>> | null = null;

const loadSpecies = (): Promise<Set<string>> => {
	speciesList ??= (async () => {
		try {
			const saved = localStorage.getItem(storageKey);
			if (saved) {
				return new Set(JSON.parse(saved) as string[]);
			}
		} catch {
			// Not saved yet, or storage unavailable: fetch it.
		}
		const response = await fetch(`${root}/pokemon-species?limit=2000`);
		if (!response.ok) {
			speciesList = null;
			throw new Error(`PokéAPI answered ${response.status}.`);
		}
		const names: string[] = (await response.json()).results.map((row: { name: string }) => row.name);
		try {
			localStorage.setItem(storageKey, JSON.stringify(names));
		} catch {
			// Kept for this visit only.
		}
		return new Set(names);
	})();
	return speciesList;
};

export type Localised = { name: string; species: string };

// Null when the language has no PokéAPI names, the text is already not in Latin letters, or no Pokémon is named in it.
export const localisedPokemonName = async (typed: string, language: string): Promise<Localised | null> => {
	const wanted = pokeapiLanguages[language];
	if (!wanted || !/[a-z]/i.test(typed) || /[^\p{Script=Latin}\p{Number}\p{Punctuation}\p{Symbol}\s]/u.test(typed)) {
		return null;
	}
	const species = findSpecies(typed, await loadSpecies());
	if (!species) {
		return null;
	}
	const response = await fetch(`${root}/pokemon-species/${species}`);
	if (!response.ok) {
		throw new Error(`PokéAPI answered ${response.status}.`);
	}
	const names: { name: string; language: { name: string } }[] = (await response.json()).names;
	const englishName = names.find((row) => row.language.name === 'en')?.name ?? species;
	for (const code of wanted) {
		const match = names.find((row) => row.language.name === code);
		if (match) {
			return { name: match.name, species: englishName };
		}
	}
	return null;
};
