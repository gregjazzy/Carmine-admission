/**
 * Une fois : l'historique de Google (16 mois, le maximum que garde Search
 * Console), mois par mois, rangé dans carmine_gsc. Fonction d'arrière-plan
 * (15 minutes maximum), lancée depuis la page Audience par l'administrateur.
 */
import { synchroniser, jourIso, SUPABASE_URL } from '../lib/gsc.mjs';

const CLE_PUBLIQUE = 'sb_publishable__xUMoGjeA-1UotBXw0e-KQ_I6pfzQs_';

export default async (req) => {
  const jeton = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!jeton) return;
  // Administrateur ? On demande à Supabase, avec le jeton de la personne.
  const admin = await fetch(`${SUPABASE_URL}/rest/v1/rpc/carmine_is_admin`, {
    method: 'POST',
    headers: { apikey: CLE_PUBLIQUE, authorization: `Bearer ${jeton}`, 'content-type': 'application/json' },
    body: '{}',
  }).then((r) => (r.ok ? r.json() : false)).catch(() => false);
  if (admin !== true) { console.error('Historique Google : appel refusé (pas administrateur)'); return; }

  let total = 0;
  for (let mois = 16; mois >= 0; mois -= 1) {
    const debut = new Date(); debut.setMonth(debut.getMonth() - mois - 1);
    const fin = new Date(); fin.setMonth(fin.getMonth() - mois);
    try {
      total += await synchroniser(jourIso(debut), jourIso(fin));
    } catch (e) {
      console.error(`Historique Google (${jourIso(debut)}) :`, e.message);
      if (/clé|refuse/.test(e.message)) return;
    }
  }
  console.log(`Historique Google : ${total} lignes rangées`);
};
