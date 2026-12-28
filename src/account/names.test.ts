import { expect, test } from 'vitest';
import { nameAllowed } from './names';

test('refuses swear words in English and Franco-Arabic, however they are dressed up', () => {
  for (const name of [
    'fuck', 'fuckyou', 'xxfuuuckxx', 'f.u.c.k', 'fu_ck', 'big_shit', 'sh1t', 'shit99', 'b1tch', 'assh0le', 'ass', 'dina_ass', 'a.s.s',
    'kosomak', 'kos_omak', 'sharmoota', '4armoota', 'a7a', 'a7a99', '3ars', 'khawal', '5awal', 'manyak', 'metnaka', 'teezak',
  ]) {
    expect(nameAllowed(name), name).toBe(false);
  }
});

test('leaves ordinary names alone, even when they have a rude word inside', () => {
  for (const name of [
    'dina_k', 'tata.1-2', 'hassan', 'bassem', 'assem99', 'cassandra', 'harshit', 'scunthorpe', 'essex', 'peacock', 'hancock', 'dickson',
    'nigeria', 'niger_fan', 'shiitake', 'wash_it', 'grape', 'therapist', 'nik', 'zeb', '3arees', '3aroosa', 'khawaldeh', 'titus', 'salma.2024',
    '7abibi', 'habibi', 'sa7lab', 'analyst', 'cocktail', 'swank', 'karim_7', 'mai', 'youssef', 'farida', 'khalto_samia',
  ]) {
    expect(nameAllowed(name), name).toBe(true);
  }
});
