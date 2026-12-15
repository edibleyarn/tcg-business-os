import { expect, test } from 'vitest';
import { findSpecies } from './pokemon-names';

// A few real PokéAPI species identifiers.
const species = new Set(['darkrai', 'mew', 'mewtwo', 'mr-mime', 'farfetchd', 'ho-oh', 'flabebe', 'pikachu', 'tapu-koko']);

test.each([
	['Mega Darkrai ex', 'darkrai'],
	["Team Rocket's Mewtwo ex", 'mewtwo'],
	['Mr. Mime', 'mr-mime'],
	["Farfetch'd", 'farfetchd'],
	['Ho-Oh V', 'ho-oh'],
	['Flabébé', 'flabebe'],
	['Tapu Koko GX', 'tapu-koko'],
	['pikachu', 'pikachu']
])('%s -> %s', (typed, expected) => {
	expect(findSpecies(typed, species)).toBe(expected);
});

test('a trainer card names no Pokémon', () => {
	expect(findSpecies("Professor's Research", species)).toBeNull();
});
