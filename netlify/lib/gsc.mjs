/**
 * Search Console → Supabase (table carmine_gsc, supabase-gsc.sql).
 *
 * La clé du compte de service Google est un fichier JSON déposé par Greg dans
 * le coffre privé Supabase (bucket « ressources », google/search-console.json).
 * Elle n'est lue que côté serveur, avec SUPABASE_SERVICE_KEY.
 */
import { createSign } from 'node:crypto';

export const SUPABASE_URL = 'https://drfgfpyxviflnqegvwde.supabase.co';
const CHEMIN_CLE = 'ressources/google/search-console.json';
const PROPRIETES = ['sc-domain:carmine-admission.com', 'sc-domain:gregmittelette.com'];

export function entetesService() {
  const service = process.env.SUPABASE_SERVICE_KEY;
  if (!service) throw new Error('SUPABASE_SERVICE_KEY absente des variables Netlify');
  // Clé « sb_secret_… » (nouveau format) : seulement dans apikey ; ancienne clé JWT : aussi en Bearer.
  return { apikey: service, ...(service.startsWith('eyJ') ? { authorization: `Bearer ${service}` } : {}), 'content-type': 'application/json' };
}

const b64url = (x) => Buffer.from(x).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

/** Le fichier de clé : google/search-console.json, ou à défaut le premier .json du dossier google/ (nom laissé tel que Google l'a téléchargé). */
async function cheminCle() {
  const l = await fetch(`${SUPABASE_URL}/storage/v1/object/list/ressources`, {
    method: 'POST', headers: entetesService(),
    body: JSON.stringify({ prefix: 'google/', limit: 100, sortBy: { column: 'name', order: 'asc' } }),
  });
  const fichiers = l.ok ? (await l.json()).map((f) => f.name).filter((n) => /\.json$/i.test(n)) : [];
  if (fichiers.includes('search-console.json')) return CHEMIN_CLE;
  return fichiers.length ? `ressources/google/${fichiers[0]}` : CHEMIN_CLE;
}

async function jetonGoogle() {
  const r = await fetch(`${SUPABASE_URL}/storage/v1/object/${await cheminCle()}`, { headers: entetesService() });
  if (!r.ok) throw new Error(`clé Google introuvable dans le coffre (${r.status}) : déposer le fichier .json dans le dossier google du bucket ressources`);
  const cle = await r.json();
  const maintenant = Math.floor(Date.now() / 1000);
  const entete = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const corps = b64url(JSON.stringify({
    iss: cle.client_email,
    scope: 'https://www.googleapis.com/auth/webmasters.readonly',
    aud: 'https://oauth2.googleapis.com/token',
    iat: maintenant,
    exp: maintenant + 3600,
  }));
  const signature = createSign('RSA-SHA256').update(`${entete}.${corps}`).sign(cle.private_key);
  const jwt = `${entete}.${corps}.${b64url(signature)}`;
  const t = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }),
  });
  if (!t.ok) throw new Error(`Google refuse la clé (${t.status}) : ${await t.text()}`);
  return (await t.json()).access_token;
}

/**
 * Adresse Google → page telle que la note la mesure d'audience :
 * « /blog/x » pour Carmine, « gregmittelette.com/conseils/x » pour l'autre site.
 */
export function pageDe(adresse) {
  let u;
  try { u = new URL(adresse); } catch { return null; }
  const hote = u.hostname.replace(/^www\./, '');
  let chemin = decodeURIComponent(u.pathname).replace(/\/+$/, '').replace(/\.html$/, '');
  if (hote === 'carmine-admission.com') return chemin || '/';
  if (hote === 'gregmittelette.com') return `gregmittelette.com${chemin}`;
  return null;
}

/** Récupère les chiffres de Google entre deux dates (AAAA-MM-JJ) et les range dans carmine_gsc. */
export async function synchroniser(debut, fin) {
  const jeton = await jetonGoogle();
  const lignes = new Map();
  for (const propriete of PROPRIETES) {
    for (let depart = 0; depart < 500000; depart += 25000) {
      const r = await fetch(
        `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(propriete)}/searchAnalytics/query`,
        {
          method: 'POST',
          headers: { authorization: `Bearer ${jeton}`, 'content-type': 'application/json' },
          body: JSON.stringify({
            startDate: debut, endDate: fin, dimensions: ['date', 'page'],
            type: 'web', dataState: 'all', rowLimit: 25000, startRow: depart,
          }),
        });
      if (!r.ok) throw new Error(`Search Console ${propriete} (${r.status}) : ${await r.text()}`);
      const rows = (await r.json()).rows || [];
      for (const row of rows) {
        const [jour, adresse] = row.keys;
        const page = pageDe(adresse);
        if (!page) continue;
        const cle = `${jour}|${page}`;
        const x = lignes.get(cle) || { jour, page, impressions: 0, clics: 0, pos: 0 };
        x.impressions += row.impressions;
        x.clics += row.clicks;
        x.pos += row.position * row.impressions; // moyenne pondérée si deux adresses donnent la même page
        lignes.set(cle, x);
      }
      if (rows.length < 25000) break;
    }
  }
  const aEcrire = [...lignes.values()].map((x) => ({
    jour: x.jour, page: x.page, impressions: x.impressions, clics: x.clics,
    position: x.impressions ? Math.round((x.pos / x.impressions) * 10) / 10 : null,
  }));
  for (let i = 0; i < aEcrire.length; i += 2000) {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/carmine_gsc?on_conflict=jour,page`, {
      method: 'POST',
      headers: { ...entetesService(), prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(aEcrire.slice(i, i + 2000)),
    });
    if (!r.ok) throw new Error(`Supabase (${r.status}) : ${await r.text()}`);
  }
  return aEcrire.length;
}

export const jourIso = (d) => d.toISOString().slice(0, 10);
