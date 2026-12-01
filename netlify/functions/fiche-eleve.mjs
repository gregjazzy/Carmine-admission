/**
 * Fiche de présentation de l'élève : reçoit le formulaire de la page
 * /fiche-eleve et le range dans carmine_fiches_eleve (supabase-fiches-eleve.sql),
 * avec la clé service. Pas de mail : la fiche se lit dans le portail, page
 * /demandes, sur la ligne de la famille.
 * N'accepte qu'un lien vers une demande existante ; ne garde que les clés
 * de src/js/fiche-eleve-questions.js, tronquées.
 */
import { CLES_SIMPLES, TABLEAUX } from '../../src/js/fiche-eleve-questions.js';

const SUPABASE_URL = 'https://drfgfpyxviflnqegvwde.supabase.co';
const texte = (v, max) => String(v ?? '').slice(0, max).trim();

export default async (req) => {
  if (req.method !== 'POST') return Response.json({ ok: false }, { status: 405 });
  let c;
  try { c = await req.json(); } catch { return Response.json({ ok: false }, { status: 400 }); }
  if (String(c.site_web || '')) return Response.json({ ok: true }); // pot de miel

  const demande = String(c.demande || '');
  if (!/^[0-9a-f-]{36}$/.test(demande)) return Response.json({ ok: false, erreur: 'lien incomplet' }, { status: 400 });

  const service = process.env.SUPABASE_SERVICE_KEY;
  if (!service) {
    console.error('SUPABASE_SERVICE_KEY absente des variables Netlify');
    return Response.json({ ok: false }, { status: 500 });
  }

  const r0 = c.reponses || {};
  const champs = {};
  for (const k of CLES_SIMPLES) {
    const v = texte(r0.champs?.[k], 6000);
    if (v) champs[k] = v;
  }
  const tableaux = {};
  for (const [cle, colonnes] of Object.entries(TABLEAUX)) {
    const lignes = (Array.isArray(r0.tableaux?.[cle]) ? r0.tableaux[cle] : []).slice(0, 15)
      .map((l) => Object.fromEntries(colonnes.map((k) => [k, texte(l?.[k], 500)]).filter(([, v]) => v)))
      .filter((o) => Object.keys(o).length);
    if (lignes.length) tableaux[cle] = lignes;
  }

  const entetes = {
    apikey: service,
    ...(service.startsWith('eyJ') ? { authorization: `Bearer ${service}` } : {}),
    'content-type': 'application/json',
    prefer: 'return=minimal',
  };
  const ligne = { demande_id: demande, prenom: texte(c.prenom, 60) || null, reponses: { champs, tableaux } };
  const r = await fetch(`${SUPABASE_URL}/rest/v1/carmine_fiches_eleve`, { method: 'POST', headers: entetes, body: JSON.stringify(ligne) });
  if (!r.ok) {
    // 409 / 23503 : demande inconnue (clé étrangère) ; le reste : panne.
    const corps = await r.text();
    console.error('Fiche élève :', r.status, corps);
    return Response.json({ ok: false }, { status: /23503|foreign key/i.test(corps) ? 400 : 502 });
  }
  return Response.json({ ok: true });
};

export const config = { path: '/api/fiche-eleve' };
