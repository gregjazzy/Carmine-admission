/**
 * Relais d'envoi des messages — formulaire de contact du site et
 * signalements d'erreur de Summit.
 *
 * Pourquoi une fonction serveur : la clé API Brevo donne le droit d'envoyer
 * n'importe quel mail en notre nom. Elle ne peut donc jamais descendre dans
 * le navigateur — le site est statique, tout son code est public. Ici elle
 * vit dans les variables d'environnement Netlify (BREVO_API_KEY), et le
 * navigateur ne connaît que cette porte, qui ne sait faire qu'une chose :
 * écrire à Carmine.
 *
 * Les destinataires sont fixes : personne ne peut se servir de ce relais pour
 * écrire à quelqu'un d'autre. Chaque site écrit à son adresse contact@, et les
 * trois arrivent dans la boîte centrale de Greg (contact.familles.eleves).
 */

const destinataire = (matiere) =>
  /fields maths/i.test(matiere) ? 'contact@fieldsmaths.com'
  : /gregmittelette\.com/i.test(matiere) ? 'contact@gregmittelette.com'
  : 'contact@carmine-admission.com';
// Pas contact@ : Gmail prendrait le message pour un envoi de Greg à lui-même,
// et « Répondre » n'écrirait pas à la famille.
const EXPEDITEUR = 'demandes@carmine-admission.com';
// Chaque site signe ses demandes : Fields Maths, Greg Mittelette (cours) ou Carmine.
const expediteur = (matiere) =>
  /fields maths/i.test(matiere) ? { name: 'Fields Maths', email: 'demandes@fieldsmaths.com' }
  : /gregmittelette\.com/i.test(matiere) ? { name: 'Greg Mittelette', email: 'demandes@gregmittelette.com' }
  : { name: 'Carmine Admission', email: EXPEDITEUR };
// Si Brevo refuse le premier envoi, l'ancien réglage prend le relais.
const SECOURS = {
  de: process.env.CONTACT_EXPEDITEUR || 'gregjazzy@gmail.com',
  a: process.env.CONTACT_DESTINATAIRE || 'gregjazzy@gmail.com',
};

// Origines autorisées à appeler ce relais : le site, Summit et le site
// personnel de Greg (cours particuliers, gregmittelette.com).
const ORIGINES = [
  'https://gregmittelette.com',
  'https://www.gregmittelette.com',
  'https://www.carmine-admission.com',
  'https://carmine-admission.com',
  'https://sat.carmine-admission.com',
  'https://satcarmin.netlify.app',
];

function corsHeaders(origin) {
  const autorisee =
    ORIGINES.includes(origin) || (origin && origin.startsWith('http://localhost'));
  return {
    'Access-Control-Allow-Origin': autorisee ? origin : ORIGINES[0],
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
}

export default async (req) => {
  const origin = req.headers.get('origin') || '';
  const cors = corsHeaders(origin);

  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST')
    return Response.json({ ok: false }, { status: 405, headers: cors });

  let corps;
  try {
    corps = await req.json();
  } catch {
    return Response.json({ ok: false }, { status: 400, headers: cors });
  }

  const nom = String(corps.nom || '').slice(0, 200).trim();
  const email = String(corps.email || '').slice(0, 200).trim();
  const telephone = String(corps.telephone || '').slice(0, 50).trim();
  const matiere = String(corps.matiere || '').slice(0, 200).trim();
  const message = String(corps.message || '').slice(0, 5000).trim();
  // Identifiant tiré au hasard par le navigateur (src/js/audience.js) : il
  // ouvre le parcours du visiteur dans la page Audience du portail.
  const visiteur = /^[a-z0-9]{8,40}$/.test(String(corps.visiteur || '')) ? corps.visiteur : '';
  // Lien vers la page des offres, au nom de l'école de l'article (src/js/contact-form.js).
  const offre = /^https:\/\/carmine-admission\.com\/(en\/)?admission-ecoles-paris(\?ecole=[a-z0-9-]{1,60})?$/.test(String(corps.offre || ''))
    ? corps.offre
    : '';
  const pot = String(corps.site_web || ''); // pot de miel : un humain le laisse vide

  if (pot) return Response.json({ ok: true }, { headers: cors }); // on ne détrompe pas les robots
  if (!message || !nom)
    return Response.json({ ok: false, erreur: 'champs manquants' }, { status: 400, headers: cors });

  const cle = process.env.BREVO_API_KEY;
  if (!cle) {
    console.error('BREVO_API_KEY absente des variables Netlify');
    return Response.json({ ok: false }, { status: 500, headers: cors });
  }

  const sujet = matiere ? `${nom} — ${matiere}` : `${nom} — nouveau message`;
  const texte = [
    `Nom : ${nom}`,
    email && `Email : ${email}`,
    telephone && `Téléphone : ${telephone}`,
    matiere && `Objet : ${matiere}`,
    '',
    message,
    offre && `\n—\nPage offres à lui envoyer : ${offre}`,
    visiteur && `\n—\nSon parcours sur le site : https://carmine-admission.com/audience?visiteur=${visiteur}`,
  ]
    .filter(Boolean)
    .join('\n');

  const envoyer = (de, a, nomExp = 'Carmine Admission') => fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': cle, 'content-type': 'application/json' },
    body: JSON.stringify({
      sender: { name: nomExp, email: de },
      to: [{ email: a }],
      // répondre au message répond directement au visiteur
      ...(email ? { replyTo: { email, name: nom } } : {}),
      subject: sujet,
      textContent: texte,
    }),
  });
  const exp = expediteur(matiere);
  let reponse = await envoyer(exp.email, destinataire(matiere), exp.name);
  if (!reponse.ok) {
    console.error('Brevo a refusé, envoi de secours :', reponse.status, await reponse.text());
    reponse = await envoyer(SECOURS.de, SECOURS.a);
  }

  // Le tableau des demandes (page /demandes) : rangé même si le mail échoue,
  // pour qu'aucune demande ne se perde. Une erreur ici ne bloque jamais l'envoi.
  await rangerDemande({ nom, email, telephone, matiere, message, visiteur }).catch((e) =>
    console.error('Tableau des demandes :', e?.message || e));

  if (!reponse.ok) {
    console.error('Brevo a refusé :', reponse.status, await reponse.text());
    return Response.json({ ok: false }, { status: 502, headers: cors });
  }
  return Response.json({ ok: true }, { headers: cors });
};

const SUPABASE_URL = 'https://drfgfpyxviflnqegvwde.supabase.co';

/**
 * Range la demande dans carmine_demandes (supabase-demandes.sql), avec la
 * page par laquelle la famille est arrivée, lue dans carmine_audience.
 * Clé service : SUPABASE_SERVICE_KEY, variable Netlify, jamais dans le navigateur.
 */
async function rangerDemande({ nom, email, telephone, matiere, message, visiteur }) {
  const service = process.env.SUPABASE_SERVICE_KEY;
  if (!service) throw new Error('SUPABASE_SERVICE_KEY absente des variables Netlify');
  // Clé « sb_secret_… » (nouveau format) : seulement dans apikey ; ancienne clé JWT : aussi en Bearer.
  const entetes = { apikey: service, ...(service.startsWith('eyJ') ? { authorization: `Bearer ${service}` } : {}), 'content-type': 'application/json' };

  // Page d'arrivée : première page vue par ce navigateur, et d'où il venait.
  let entree = null;
  let provenance = null;
  if (visiteur) {
    const r = await fetch(
      `${SUPABASE_URL}/rest/v1/carmine_audience?visiteur=eq.${visiteur}&type=eq.vue&select=page,provenance&order=id.asc&limit=20`,
      { headers: entetes });
    if (r.ok) {
      const vues = await r.json();
      if (vues.length) {
        entree = vues[0].page;
        provenance = (vues.find((v) => v.provenance) || {}).provenance || null;
      }
    }
  }

  const cours = /gregmittelette\.com|fields maths/i.test(matiere);
  const ligne = {
    site: cours ? 'Cours' : 'Carmine',
    nom,
    email: email || null,
    telephone: telephone || null,
    objet: (matiere || '').replace(/\s*\(gregmittelette\.com\)\s*:?\s*/i, ' ').replace(/^Cours\s*(EN)?\s*/i, '').trim() || matiere || null,
    message: message || null,
    visiteur: visiteur || null,
    entree,
    provenance,
  };
  const r = await fetch(`${SUPABASE_URL}/rest/v1/carmine_demandes`, {
    method: 'POST',
    headers: { ...entetes, prefer: 'return=minimal' },
    body: JSON.stringify(ligne),
  });
  if (!r.ok) throw new Error(`Supabase ${r.status} ${await r.text()}`);
}

export const config = { path: '/api/envoi-message' };
