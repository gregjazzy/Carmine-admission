/**
 * RETEX entretien : reçoit le formulaire de la page /retex et le range dans
 * carmine_retex (supabase-retex.sql), avec la clé service. Pas de mail : les
 * réponses se lisent dans le portail (page /demandes, « RETEX reçus »).
 * Fait passer la demande liée de « RETEX entretien envoyé » à « Prestation terminée ».
 */
const SUPABASE_URL = 'https://drfgfpyxviflnqegvwde.supabase.co';
const EPREUVES = ['maths', 'francais', 'anglais', 'raisonnement', 'entretien', 'autre'];

const texte = (v, max) => String(v ?? '').slice(0, max).trim() || null;

export default async (req) => {
  if (req.method !== 'POST') return Response.json({ ok: false }, { status: 405 });
  let c;
  try { c = await req.json(); } catch { return Response.json({ ok: false }, { status: 400 }); }
  if (String(c.site_web || '')) return Response.json({ ok: true }); // pot de miel

  const ecole = texte(c.ecole, 200);
  if (!ecole) return Response.json({ ok: false, erreur: 'école manquante' }, { status: 400 });

  const service = process.env.SUPABASE_SERVICE_KEY;
  if (!service) {
    console.error('SUPABASE_SERVICE_KEY absente des variables Netlify');
    return Response.json({ ok: false }, { status: 500 });
  }
  const difficulte = Number.parseInt(c.difficulte, 10);
  const ligne = {
    demande_id: /^[0-9a-f-]{36}$/.test(String(c.demande || '')) ? c.demande : null,
    langue: c.langue === 'en' ? 'en' : 'fr',
    famille: texte(c.famille, 200),
    ecole,
    classe: texte(c.classe, 100),
    date_epreuve: /^\d{4}-\d{2}-\d{2}$/.test(String(c.date_epreuve || '')) ? c.date_epreuve : null,
    deroule: texte(c.deroule, 200),
    epreuves: Array.isArray(c.epreuves) ? c.epreuves.filter((e) => EPREUVES.includes(e)) : [],
    contenu_epreuves: texte(c.contenu_epreuves, 8000),
    questions_eleve: texte(c.questions_eleve, 8000),
    questions_parents: texte(c.questions_parents, 8000),
    difficulte: difficulte >= 1 && difficulte <= 5 ? difficulte : null,
    resultat: texte(c.resultat, 100),
    commentaire: texte(c.commentaire, 4000),
    recit: texte(c.recit, 12000),
    personnes: (Array.isArray(c.personnes) ? c.personnes : []).slice(0, 10)
      .map((x) => ({ prenom: texte(x?.prenom, 100), nom: texte(x?.nom, 100), role: texte(x?.role, 150) }))
      .filter((x) => x.prenom || x.nom || x.role),
  };
  const entetes = {
    apikey: service,
    ...(service.startsWith('eyJ') ? { authorization: `Bearer ${service}` } : {}),
    'content-type': 'application/json',
    prefer: 'return=minimal',
  };
  let r = await fetch(`${SUPABASE_URL}/rest/v1/carmine_retex`, { method: 'POST', headers: entetes, body: JSON.stringify(ligne) });
  if (!r.ok && ligne.demande_id) {
    // Lien vers une demande inconnue : on garde le RETEX sans le lien.
    r = await fetch(`${SUPABASE_URL}/rest/v1/carmine_retex`, { method: 'POST', headers: entetes, body: JSON.stringify({ ...ligne, demande_id: null }) });
  }
  if (!r.ok) {
    console.error('RETEX :', r.status, await r.text());
    return Response.json({ ok: false }, { status: 502 });
  }
  // La demande de la famille passe de « RETEX entretien envoyé » à « Prestation terminée ».
  // Un autre état (Client, En cours…) n'est pas touché : Greg l'a choisi.
  if (ligne.demande_id) {
    const etat = encodeURIComponent('RETEX entretien envoyé');
    await fetch(`${SUPABASE_URL}/rest/v1/carmine_demandes?id=eq.${ligne.demande_id}&statut=eq.${etat}`, {
      method: 'PATCH', headers: entetes,
      body: JSON.stringify({ statut: 'Prestation terminée', maj: new Date().toISOString() }),
    }).catch((e) => console.error('RETEX, état de la demande :', e));
  }
  return Response.json({ ok: true });
};

export const config = { path: '/api/retex' };
