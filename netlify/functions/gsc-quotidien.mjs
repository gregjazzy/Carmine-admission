/**
 * Chaque nuit : les chiffres de Google des 5 derniers jours, pour les deux
 * sites, rangés dans carmine_gsc (netlify/lib/gsc.mjs). Search Console a
 * deux à trois jours de retard : on reprend donc les jours récents à chaque
 * passage, les valeurs s'affinent.
 */
import { synchroniser, jourIso } from '../lib/gsc.mjs';

export default async () => {
  const fin = new Date();
  const debut = new Date(Date.now() - 5 * 864e5);
  try {
    const n = await synchroniser(jourIso(debut), jourIso(fin));
    console.log(`Search Console : ${n} lignes rangées`);
  } catch (e) {
    console.error('Search Console :', e.message);
  }
};

export const config = { schedule: '30 4 * * *' };
