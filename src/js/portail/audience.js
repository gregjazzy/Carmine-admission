/**
 * Audience — ce que font les visiteurs une fois sur le site (page /audience,
 * administrateur seulement). Les lignes viennent de src/js/audience.js ; les
 * calculs sont dans audience-calcul.js.
 */
import supabase from '../supabase.js';
import { getProfile } from './data.js';
import {
  visites, rangs, chiffres, parJour, parSource, parPage, ENTONNOIRS, entonnoir, articlesVersCours,
  estPageCours, sansLecture, rendusGoogle, estPageGreg, formulaireDetail, estEtapeFormulaire, etape, CHAMPS,
} from './audience-calcul.js';
import { exclureCeNavigateur, MARQUE_EXCLUSION } from '../audience.js';
import { ECOLES, ecoleDeLArticle } from '../ecoles-offre-liste.js';
import '../../css/audience.css';

const app = document.getElementById('portal-app');
const params = new URLSearchParams(location.search);

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nb = (n) => new Intl.NumberFormat('fr-FR').format(n);
const pct = (a, b) => (b ? `${Math.round((a / b) * 100)} %` : '—');
const date = (iso) => new Date(iso).toLocaleString('fr-FR', {
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
});
function temps(s) {
  if (s == null) return '—';
  s = Math.round(s);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  return m < 60 ? `${m} min ${String(s % 60).padStart(2, '0')}` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}
const ecart = (a, b) => temps((new Date(b) - new Date(a)) / 1000);


/* ── Données ─────────────────────────────────────────────────── */

const COLONNES = 'id, cree_le, visite, visiteur, type, page, provenance, cible, libelle, duree, profondeur, langue, appareil, fuseau';

/** Toutes les lignes, par paquets de 1 000 (plafond de l'API). */
async function charger(filtre) {
  const lignes = [];
  for (let de = 0; de < 100000; de += 1000) {
    let q = supabase.from('carmine_audience').select(COLONNES).order('id').range(de, de + 999);
    q = filtre(q);
    const { data, error } = await q;
    if (error) throw error;
    lignes.push(...data);
    if (data.length < 1000) break;
  }
  return lignes;
}

/** Navigateurs de Greg (src/js/audience.js, exclureCeNavigateur) : toutes leurs lignes sont écartées. */
async function visiteursExclus() {
  const { data, error } = await supabase.from('carmine_audience').select('visiteur').eq('cible', MARQUE_EXCLUSION);
  if (error) throw error;
  return new Set(data.map((l) => l.visiteur).filter(Boolean));
}

// Conservation : 25 mois au plus (supabase-audience.sql).
async function purger() {
  const limite = new Date();
  limite.setMonth(limite.getMonth() - 25);
  await supabase.from('carmine_audience').delete().lt('cree_le', limite.toISOString());
}

/* ── Rendu des morceaux ──────────────────────────────────────── */

function blocChiffres(c) {
  return `
    <div class="kpi-row">
      <div class="kpi"><b>${nb(c.visites)}</b><span>Visites</span></div>
      <div class="kpi"><b>${nb(c.visiteurs)}</b><span>Visiteurs</span></div>
      <div class="kpi"><b>${nb(c.pagesVues)}</b><span>Pages vues</span></div>
      <div class="kpi"><b>${nb(c.cours)}</b><span>Passés par la page cours</span></div>
      <div class="kpi kpi--zero"><b>${nb(c.formulaires)}</b><span>Formulaires envoyés</span></div>
      <div class="kpi"><b>${c.visites ? (c.taux * 100).toFixed(1).replace('.', ',') : '—'} %</b><span>Visites qui écrivent</span></div>
    </div>`;
}

function blocEntonnoirs(vs) {
  return `
    <div class="aud-funnels">
      ${ENTONNOIRS.map((def) => {
        const m = entonnoir(vs, def);
        const haut = m[0].n || 1;
        return `
          <div class="aud-funnel">
            <h3>${esc(def.nom)}</h3>
            ${m.map((x, i) => `
              <div class="aud-step">
                <div class="aud-step__top">
                  <span>${esc(x.nom)}</span>
                  <b>${nb(x.n)}${i ? ` <small>${pct(x.n, m[i - 1].n)}</small>` : ''}</b>
                </div>
                <span class="aud-bar"><i style="width:${(x.n / haut) * 100}%"></i></span>
              </div>`).join('')}
          </div>`;
      }).join('')}
    </div>`;
}

function blocFormulaire(vs) {
  const f = formulaireDetail(vs);
  if (!f.commence && !f.envoye) {
    return '<div class="empty-state">Personne n\'a encore touché au formulaire sur cette période (mesure champ par champ depuis le 23 oct. 2026).</div>';
  }
  const ligne = (nom, n, base) => `<tr><td>${esc(nom)}</td><td>${nb(n)}${base != null ? ` <span class="sub">${pct(n, base)}</span>` : ''}</td></tr>`;
  return `
    <table class="files-table aud-table">
      <tbody>
        ${ligne('Commence à remplir', f.commence)}
        ${ligne('Clique sur Envoyer', f.essai, f.commence)}
        ${ligne('Bloqué par un champ', f.bloque, f.essai)}
        ${ligne('Erreur d\'envoi', f.erreur, f.essai)}
        ${ligne('Formulaire envoyé', f.envoye, f.commence)}
      </tbody>
    </table>
    <div class="aud-scroll"><table class="files-table aud-table">
      <thead><tr><th>Champ</th><th>Touché</th><th>Rempli</th><th>A bloqué l'envoi</th><th>Dernier champ avant de partir</th></tr></thead>
      <tbody>${f.champs.map((c) => `
        <tr>
          <td>${esc(c.nom)}</td>
          <td>${nb(c.touche)}</td>
          <td>${nb(c.rempli)} <span class="sub">${pct(c.rempli, c.touche)}</span></td>
          <td>${nb(c.bloque)}</td>
          <td>${nb(c.partis)}</td>
        </tr>`).join('')}
      </tbody>
    </table></div>`;
}

function blocJours(vs, depuis) {
  const lignes = parJour(vs, depuis);
  const haut = Math.max(1, ...lignes.map((j) => j.visites));
  const nomJour = (j) => new Date(`${j}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
  return `
    <div class="aud-scroll aud-jours"><table class="files-table aud-table">
      <thead><tr><th>Jour</th><th>Visites</th><th>Visiteurs</th><th>Pages vues</th><th>→ page cours</th><th>Formulaires</th></tr></thead>
      <tbody>${lignes.map((j) => `
        <tr>
          <td>${esc(nomJour(j.jour))}</td>
          <td>${nb(j.visites)}<span class="aud-bar"><i style="width:${(j.visites / haut) * 100}%"></i></span></td>
          <td>${nb(j.visiteurs)}</td>
          <td>${nb(j.pagesVues)}</td>
          <td>${nb(j.cours)}</td>
          <td>${j.formulaires ? `<b>${nb(j.formulaires)}</b>` : '0'}</td>
        </tr>`).join('')}
      </tbody>
    </table></div>`;
}

function blocSources(vs) {
  const lignes = parSource(vs);
  if (!lignes.length) return '';
  return `
    <table class="files-table aud-table">
      <thead><tr><th>Source</th><th>Visites</th><th>→ page cours</th><th>→ formulaire</th></tr></thead>
      <tbody>${lignes.map((s) => `
        <tr>
          <td><span class="aud-tag aud-tag--${esc(s.famille)}">${esc(s.nom)}</span></td>
          <td>${nb(s.visites)}</td>
          <td>${nb(s.cours)} <span class="sub">${pct(s.cours, s.visites)}</span></td>
          <td>${nb(s.formulaires)} <span class="sub">${pct(s.formulaires, s.visites)}</span></td>
        </tr>`).join('')}
      </tbody>
    </table>`;
}

const lienPage = (p) => `<a href="${esc(estPageGreg(p) ? `https://${p}` : p)}" target="_blank" rel="noopener">${esc(p)}</a>`;

function blocPages(vs) {
  const lignes = parPage(vs).slice(0, 60);
  if (!lignes.length) return '';
  return `
    <div class="aud-scroll"><table class="files-table aud-table">
      <thead><tr>
        <th>Page</th><th>Visites</th><th>Entrées</th><th>Temps moyen</th><th>Lu en moyenne</th>
        <th>→ page cours</th><th>→ formulaire</th>
      </tr></thead>
      <tbody>${lignes.map((p) => `
        <tr>
          <td class="aud-page">${lienPage(p.page)}</td>
          <td>${nb(p.visites)}</td>
          <td>${nb(p.entrees)}</td>
          <td>${temps(p.dureeMoy)}</td>
          <td>${p.lectureMoy == null ? '—' : `${Math.round(p.lectureMoy)} %`}</td>
          <td>${estPageCours(p.page) ? '—' : `${nb(p.versCours)} <span class="sub">${pct(p.versCours, p.visites)}</span>`}</td>
          <td>${nb(p.versFormulaire)} <span class="sub">${pct(p.versFormulaire, p.visites)}</span></td>
        </tr>`).join('')}
      </tbody>
    </table></div>`;
}

function blocArticlesCours(vs) {
  const lignes = articlesVersCours(vs).slice(0, 15);
  if (!lignes.length) return '<div class="empty-state">Aucun lecteur d\'article n\'est encore arrivé sur la page cours.</div>';
  return `
    <table class="files-table aud-table">
      <thead><tr><th>Article lu avant la page cours</th><th>Visites</th></tr></thead>
      <tbody>${lignes.map((x) => `<tr><td class="aud-page">${lienPage(x.page)}</td><td>${nb(x.n)}</td></tr>`).join('')}</tbody>
    </table>`;
}

/** Le parcours d'une visite, événement par événement. */
function parcours(v) {
  return `
    <ol class="aud-path">
      ${v.evenements.map((e) => {
        const t = ecart(v.debut, e.cree_le);
        if (e.type === 'vue') {
          const p = v.pages.find((x) => x.a === e.cree_le && x.page === e.page);
          const mesure = p && p.duree ? ` · ${temps(p.duree)}, lu à ${p.profondeur} %` : '';
          return `<li class="aud-ev aud-ev--vue"><span class="aud-t">${t}</span>${lienPage(e.page)}<span class="sub-in">${mesure}</span></li>`;
        }
        if (e.type === 'clic' && estEtapeFormulaire(e.cible)) {
          const x = etape(e.cible);
          const champ = (CHAMPS.find(([k]) => k === x.champ) || [, x.champ])[1];
          const texte = {
            champ: `Formulaire : touche « ${champ} »`,
            rempli: `Formulaire : remplit « ${champ} »`,
            bloque: `Formulaire : envoi bloqué par « ${champ} »`,
            essai: 'Formulaire : clique sur Envoyer',
            erreur: 'Formulaire : erreur d\'envoi',
          }[x.quoi] || e.cible;
          return `<li class="aud-ev aud-ev--clic"><span class="aud-t">${t}</span>${esc(texte)}</li>`;
        }
        if (e.type === 'clic') {
          return `<li class="aud-ev aud-ev--clic"><span class="aud-t">${t}</span>Clic « ${esc(e.libelle || '—')} »${
            e.cible ? ` <span class="sub-in">→ ${esc(e.cible)}</span>` : ''}</li>`;
        }
        if (e.type === 'formulaire') {
          return `<li class="aud-ev aud-ev--form"><span class="aud-t">${t}</span><b>Formulaire envoyé</b>${
            e.libelle ? ` <span class="sub-in">(${esc(e.libelle)})</span>` : ''}</li>`;
        }
        return '';
      }).join('')}
    </ol>`;
}

function ligneVisite(v, ouverte) {
  const prov = v.provenance && !v.provenance.startsWith('/') && !v.provenance.startsWith('utm:')
    ? `<span class="sub">${esc(v.provenance)}</span>` : '';
  return `
    <details class="aud-visit${v.formulaire ? ' aud-visit--form' : ''}"${ouverte ? ' open' : ''}>
      <summary>
        <span class="aud-when">${esc(date(v.debut))}</span>
        <span class="aud-src"><span class="aud-tag aud-tag--${esc(v.source.famille)}">${esc(v.source.nom)}</span>${prov}</span>
        <span class="aud-entry">${esc(v.entree)}</span>
        <span class="aud-meta">${v.pages.length} page${v.pages.length > 1 ? 's' : ''} · ${temps(v.duree)}</span>
        <span class="aud-meta">${esc(v.appareil || '')}${v.fuseau ? ` · ${esc(v.fuseau)}` : ''}</span>
        <span class="aud-flags">
          ${v.voitCours ? '<span class="aud-flag">page cours</span>' : ''}
          ${v.formulaire ? '<span class="aud-flag aud-flag--form">a écrit</span>' : ''}
          ${v.venues > 1 ? `<a class="aud-flag aud-flag--back" href="/audience?visiteur=${esc(v.visiteur)}">venue ${v.rang || '?'} sur ${v.venues}</a>` : ''}
        </span>
      </summary>
      ${parcours(v)}
    </details>`;
}

const FILTRES = [
  ['toutes', 'Toutes', () => true],
  ['ecrit', 'Ont écrit', (v) => !!v.formulaire],
  ['cours', 'Page cours', (v) => v.voitCours],
  ['google', 'Google', (v) => v.source.nom === 'Google'],
  ['ia', 'IA', (v) => v.source.famille === 'ia'],
  ['revenus', 'Revenus', (v) => v.venues > 1],
];

function blocVisites(vs, filtre) {
  const [, , test] = FILTRES.find(([k]) => k === filtre) || FILTRES[0];
  const liste = vs.filter(test);
  return `
    <div class="seg-track seg-visites">
      ${FILTRES.map(([k, nom, t]) => `<button type="button" data-f="${k}" aria-pressed="${k === filtre}">${esc(nom)}<span>${nb(vs.filter(t).length)}</span></button>`).join('')}
    </div>
    <div class="aud-visits">
      ${liste.length ? liste.slice(0, 300).map((v) => ligneVisite(v, false)).join('')
        : '<div class="empty-state">Aucune visite dans ce filtre.</div>'}
      ${liste.length > 300 ? `<p class="aud-note">Les 300 plus récentes sur ${nb(liste.length)}.</p>` : ''}
    </div>`;
}

// Ouvrir cette page marque le navigateur (exclureCeNavigateur) : ses visites,
// passées comprises, ne comptent jamais.
const blocIgnorer = () => `<p class="aud-note">Vos visites sur ce navigateur ne sont jamais comptées, y compris celles d'avant.</p>`;

// Le marquage vaut pour un site : sur chaque appareil, ouvrir une fois ce lien
// pour que vos visites sur gregmittelette.com ne comptent pas non plus.
const blocIgnorerGreg = () => `<p class="aud-note">gregmittelette.com : <a class="lien-nu" href="https://gregmittelette.com/?ne-pas-compter=1" target="_blank" rel="noopener">ne pas compter mes visites sur ce navigateur</a> (à ouvrir une fois par appareil).</p>`;

const SITES = [['carmine', 'Carmine'], ['greg', 'gregmittelette.com'], ['tous', 'Les deux sites']];
const garderSite = (site) => (l) => (site === 'tous' ? true : site === 'greg' ? estPageGreg(l.page) : !estPageGreg(l.page));

function blocEclairs(n, affichees, jours, site = 'carmine') {
  const s = site !== 'carmine' ? `&site=${site}` : '';
  if (!n) return '';
  return affichees
    ? `<p class="aud-note">Les ${nb(n)} visites sans lecture (une page, 0 s, aucun clic) sont comptées. <a class="lien-nu" href="/audience?jours=${jours}${s}&eclairs=0">Les écarter</a></p>`
    : `<p class="aud-note">${nb(n)} visite${n > 1 ? 's' : ''} sans lecture (une page, 0 s, aucun clic : surtout des robots) ${n > 1 ? 'sont écartées' : 'est écartée'}. <a class="lien-nu" href="/audience?jours=${jours}${s}">Les afficher</a></p>`;
}

/* ── Pages dans Google (carmine_gsc, supabase-gsc.sql) ───────── */

/** Chiffres de Google depuis un jour (AAAA-MM-JJ), sommés par page. null si la table manque. */
async function chargerGoogle(depuisJour, avantJour = null) {
  const parPageG = new Map();
  for (let de = 0; de < 500000; de += 1000) {
    let q = supabase.from('carmine_gsc')
      .select('page, impressions, clics, position').gte('jour', depuisJour);
    if (avantJour) q = q.lt('jour', avantJour);
    const { data, error } = await q.order('jour').order('page').range(de, de + 999);
    if (error) return null;
    for (const l of data) {
      const x = parPageG.get(l.page) || { page: l.page, impressions: 0, clics: 0, pos: 0 };
      x.impressions += l.impressions; x.clics += l.clics; x.pos += (l.position || 0) * l.impressions;
      parPageG.set(l.page, x);
    }
    if (data.length < 1000) break;
  }
  return parPageG;
}

/**
 * Tableau des demandes depuis une date : navigateurs (visiteur) des clients et
 * des demandes hors offre. Chaque page vue par ce navigateur avant d'écrire
 * leur est ensuite créditée, comme pour les formulaires.
 */
async function chargerClients(depuis) {
  const { data, error } = await supabase.from('carmine_demandes')
    .select('visiteur, statut').in('statut', ['Client', 'RETEX entretien envoyé', 'Prestation terminée', 'Hors offre']).gte('cree_le', depuis);
  const r = { clients: new Set(), horsOffre: new Set() };
  if (!error) for (const d of data) if (d.visiteur) (d.statut === 'Hors offre' ? r.horsOffre : r.clients).add(d.visiteur);
  return r;
}

const TRIS_GOOGLE = [
  ['impressions', 'Impressions'], ['clics', 'Clics'], ['ctr', 'Taux de clic'], ['visites', 'Visites'],
  ['formulaires', 'Formulaires'], ['parMille', 'Formulaires pour 1 000 impressions'], ['clients', 'Clients'],
];
let triGoogle = 'impressions';

const IA = /chatgpt|gemini|perplexity|claude|copilot|mistral|deepseek|duck\.ai/i;

function lignesGoogle(google, vs, clients, site, avant = null) {
  const pages = new Map(parPage(vs).map((p) => [p.page, p]));
  const ia = new Map();
  const parClient = new Map();
  const parHorsOffre = new Map();
  const dejaClient = new Set();
  const dejaHors = new Set();
  for (const v of vs) {
    const entree = v.pages[0] && v.pages[0].page;
    if (entree && IA.test(v.source?.nom || '')) ia.set(entree, (ia.get(entree) || 0) + 1);
    // Une famille compte une fois par page, même si elle est venue plusieurs fois.
    if (clients.clients.has(v.visiteur)) for (const pg of new Set(v.pages.map((x) => x.page))) {
      if (!dejaClient.has(v.visiteur + pg)) { dejaClient.add(v.visiteur + pg); parClient.set(pg, (parClient.get(pg) || 0) + 1); }
    }
    if (clients.horsOffre.has(v.visiteur)) for (const pg of new Set(v.pages.map((x) => x.page))) {
      if (!dejaHors.has(v.visiteur + pg)) { dejaHors.add(v.visiteur + pg); parHorsOffre.set(pg, (parHorsOffre.get(pg) || 0) + 1); }
    }
  }
  const cles = new Set([...google.keys(), ...pages.keys()]);
  return [...cles].filter((p) => garderSite(site)({ page: p })).map((page) => {
    const g = google.get(page) || { impressions: 0, clics: 0, pos: 0 };
    const a = pages.get(page) || { visites: 0, versFormulaire: 0, versCours: 0, entrees: 0, lectureMoy: null, dureeMoy: null };
    const av = avant && avant.get(page);
    return {
      page, impressions: g.impressions, clics: g.clics,
      ctr: g.impressions ? g.clics / g.impressions : 0,
      position: g.impressions ? g.pos / g.impressions : null,
      visites: a.visites, entrees: a.entrees, formulaires: a.versFormulaire, versCours: a.versCours,
      lecture: a.lectureMoy, duree: a.dureeMoy,
      parMille: g.impressions ? (a.versFormulaire / g.impressions) * 1000 : 0,
      clients: parClient.get(page) || 0,
      horsOffre: parHorsOffre.get(page) || 0,
      ia: ia.get(page) || 0,
      avantImpressions: av ? av.impressions : null,
      avantPosition: av && av.impressions ? av.pos / av.impressions : null,
    };
  });
}

/**
 * Diagnostic d'une page : tous les constats qui s'appliquent, chacun avec ce
 * qu'il faut faire. score = ce qu'on peut espérer gagner (pour classer).
 * Familles : google (se faire voir et cliquer), lecture (garder le lecteur),
 * conversion (le faire écrire), ia (assistants), alerte (évolution).
 */
function diagnostics(p) {
  const d = [];
  const article = /\/(blog|conseils|advice)\//.test(p.page);
  const pos = p.position;
  const pct0 = (x) => `${Math.round(x)} %`;
  const ajoute = (code, famille, texte, score) => d.push({ code, famille, texte, score });

  // Conversion
  if (article && (p.formulaires >= 2 || p.clients >= 1)) ajoute('phare', 'conversion', `Page qui rapporte (${nb(p.formulaires)} demande${p.formulaires > 1 ? 's' : ''}${p.clients ? `, ${nb(p.clients)} client${p.clients > 1 ? 's' : ''}` : ''}) : la mettre en avant (accueil, liens internes, version dans l’autre langue, lien extérieur) et écrire d’autres articles sur ce sujet.`, 1000 + p.formulaires * 100 + p.clients * 300);
  if (article && p.formulaires >= 2 && !p.clients) ajoute('sansclient', 'conversion', `${nb(p.formulaires)} demandes, aucun client : relire ce que la page promet (offre, prix, public) et la façon dont tu as répondu à ces familles.`, 600 + p.formulaires * 50);
  if (p.horsOffre) ajoute('horsoffre', 'conversion', `${nb(p.horsOffre)} demande${p.horsOffre > 1 ? 's' : ''} hors offre : dire clairement sur la page à qui s’adresse ton accompagnement (et ce que tu ne fais pas).`, 150 * p.horsOffre);
  if (article && p.visites >= 20 && !p.formulaires) ajoute('offre', 'conversion', `${nb(p.visites)} visites, aucune demande : placer l’offre et un appel à écrire au milieu de l’article, pas seulement en bas.`, p.visites * 3);

  // Lecture
  if (p.visites >= 15 && p.lecture != null && p.lecture < 35) ajoute('lecture', 'lecture', `Lue à ${pct0(p.lecture)} en moyenne : le début ne répond pas à ce que la personne cherchait. Donner la réponse dès le premier paragraphe.`, p.visites * 2);
  if (p.visites >= 15 && p.lecture != null && p.lecture >= 60 && !p.versCours && !p.formulaires) ajoute('impasse', 'lecture', `Lue jusqu’au bout (${pct0(p.lecture)}) mais personne ne va plus loin : ajouter des liens vers l’offre et vers les articles voisins.`, p.visites * 2.5);
  if (p.visites >= 15 && p.duree != null && p.duree < 15) ajoute('fuite', 'lecture', `Quittée en ${Math.round(p.duree)} s en moyenne : le titre promet autre chose que la page, ou la page s’affiche mal (téléphone).`, p.visites * 1.5);

  // Google
  if (p.impressions >= 100 && pos && pos <= 10 && p.ctr < 0.01) ajoute('titre', 'google', `Vue ${nb(p.impressions)} fois en 1re page mais cliquée ${(p.ctr * 100).toFixed(1).replace('.', ',')} % du temps : réécrire le titre et la description pour donner envie.`, p.impressions);
  if (p.impressions >= 100 && pos > 10 && pos <= 20) ajoute('page2', 'google', `En page 2 de Google (position ${pos.toFixed(0)}) : enrichir l’article et ajouter des liens depuis les pages proches pour passer en 1re page.`, p.impressions * 0.7);
  if (p.impressions >= 300 && pos > 20) ajoute('loin', 'google', `Recherchée (${nb(p.impressions)} impressions) mais classée loin (position ${pos.toFixed(0)}) : la demande existe, la page est trop faible. Réécrire en profondeur ou faire une page dédiée.`, p.impressions * 0.4);
  if (article && !p.impressions && p.visites < 3) ajoute('invisible', 'google', 'Aucune impression sur la période : vérifier qu’elle est indexée, sinon la fusionner avec une page proche.', 1);

  // Évolution
  if (p.avantImpressions >= 100 && p.impressions < p.avantImpressions * 0.6) ajoute('baisse', 'alerte', `Impressions en baisse de ${pct0((1 - p.impressions / p.avantImpressions) * 100)} par rapport à la période précédente${p.avantPosition && pos ? ` (position ${p.avantPosition.toFixed(0)} → ${pos.toFixed(0)})` : ''} : vérifier ce qui a changé (concurrence, contenu daté).`, p.avantImpressions * 0.8);
  if (p.impressions >= 100 && p.avantImpressions != null && p.impressions >= p.avantImpressions * 2) ajoute('hausse', 'alerte', `En forte hausse (${nb(p.avantImpressions)} → ${nb(p.impressions)} impressions) : c’est le moment de soigner l’offre et le titre.`, p.impressions * 0.5);

  // Assistants
  if (p.ia >= 2) ajoute('ia', 'ia', `Recommandée par les assistants (ChatGPT, Gemini…) : ${nb(p.ia)} visites. La tenir à jour (dates, prix) pour qu’ils continuent à la citer.`, 200 + p.ia * 50);

  return d.sort((a, b) => b.score - a.score);
}
const actionPour = (p) => diagnostics(p)[0] || null;
const ETIQUETTES_ACTION = {
  phare: 'À mettre en avant', sansclient: 'Demandes sans client', horsoffre: 'Demandes hors offre', offre: 'Ajouter l’offre',
  lecture: 'Début à revoir', impasse: 'Lue sans suite', fuite: 'Quittée trop vite',
  titre: 'Titre à revoir', page2: 'Presque en 1re page', loin: 'Page trop faible', invisible: 'Invisible',
  baisse: 'En baisse', hausse: 'En hausse', ia: 'Citée par les IA',
};
const COULEUR_ACTION = {
  phare: 'phare', hausse: 'phare', ia: 'phare', titre: 'titre', lecture: 'titre', fuite: 'titre', impasse: 'titre',
  page2: 'page2', loin: 'page2', invisible: 'page2', offre: 'offre', sansclient: 'offre', horsoffre: 'offre', baisse: 'offre',
};
const FAMILLES = [['conversion', 'Faire écrire'], ['google', 'Se faire voir et cliquer dans Google'], ['lecture', 'Garder le lecteur'], ['alerte', 'Évolutions'], ['ia', 'Assistants IA']];

function blocActions(lignes) {
  const tous = lignes.flatMap((p) => diagnostics(p).map((x) => ({ p, x })));
  const invisibles = tous.filter(({ x }) => x.code === 'invisible').length;
  const parFamille = FAMILLES.map(([f, titre]) => [titre, tous.filter(({ x }) => x.famille === f && x.code !== 'invisible')
    .sort((a, b) => b.x.score - a.x.score).slice(0, 8)]).filter(([, l]) => l.length);
  if (!parFamille.length && !invisibles) return '';
  const tag = (x) => `<span class="aud-action aud-action--${COULEUR_ACTION[x.code]}">${esc(ETIQUETTES_ACTION[x.code])}</span>`;
  return `
    <h3 class="aud-sous-titre">À faire en priorité</h3>
    ${parFamille.map(([titre, l]) => `
      <p class="aud-famille">${esc(titre)}</p>
      <ol class="aud-actions">${l.map(({ p, x }) => `<li>${tag(x)} ${lienPage(p.page)} — ${esc(x.texte)}</li>`).join('')}</ol>`).join('')}
    ${invisibles ? `<p class="aud-note">${nb(invisibles)} article${invisibles > 1 ? 's' : ''} sans aucune impression Google sur la période : à vérifier dans l’onglet Pages de Search Console (non indexés ?), ou à fusionner.</p>` : ''}`;
}

/* Sujets : l'école de l'article (liste des offres), sinon un thème. */
const THEMES = [
  [/(^|-)(sat|act)(-|$)/, 'SAT et tests américains'],
  [/ivy|harvard|stanford|mit-|columbia|yale|princeton|common-app|universites-americaines|us-universit|early-decision/, 'Universités américaines'],
  [/oxford|cambridge|oxbridge|ucas|lse|imperial|tmua|esat|mat-pat|tsa/, 'Universités britanniques'],
  [/epfl|eth-|bocconi|delft|mcgill|toronto-universit|ie-university/, 'Universités européennes et Canada'],
  [/prepa|cpes|mpsi|pcsi|bcpst|ecg|ginette|parcoursup|polytechnique|centrale|sciences-po/, 'Prépas, grandes écoles, Parcoursup'],
  [/internat|boarding/, 'Internats'],
  [/ib-|-ib$|baccalaureat|bfi|bac-/, 'IB et bac'],
  [/olympiade|concours-general|kangourou|animath/, 'Olympiades et concours'],
  [/cours-|maths|math-|physique|tutor/, 'Cours de maths et physique'],
];
function sujetDe(page) {
  if (estPageGreg(page) && !/\/(conseils|advice)\//.test(page)) return 'gregmittelette.com : pages du site';
  if (!estPageGreg(page) && !/\/blog\//.test(page)) return 'Carmine : pages du site';
  const code = ecoleDeLArticle(page);
  const nom = page.split('/').pop();
  const t = THEMES.find(([re]) => re.test(nom));
  // « paris » n'est qu'un groupe de repli : un thème précis (SAT à Paris…) l'emporte.
  if (code && ECOLES[code] && !(code === 'paris' && t)) {
    return code === 'paris' ? 'Écoles de Paris (comparatifs)' : (ECOLES[code].en || code).replace(/^the /, '');
  }
  return t ? t[1] : 'Autres articles';
}

function blocSujets(lignes) {
  const m = new Map();
  for (const p of lignes) {
    const s = sujetDe(p.page);
    const x = m.get(s) || { sujet: s, pages: 0, impressions: 0, clics: 0, visites: 0, formulaires: 0, clients: 0 };
    x.pages += 1; x.impressions += p.impressions; x.clics += p.clics; x.visites += p.visites;
    x.formulaires += p.formulaires; x.clients += p.clients;
    m.set(s, x);
  }
  const sujets = [...m.values()].filter((x) => x.impressions || x.visites)
    .sort((a, b) => b.formulaires - a.formulaires || b.clients - a.clients || b.impressions - a.impressions).slice(0, 25);
  if (!sujets.length) return '';
  const verdict = (x) => {
    const parPage = x.impressions / x.pages;
    if ((x.formulaires >= 2 || x.clients) && x.pages <= 3) return ['phare', 'Rapporte avec peu de pages : écrire d’autres articles sur ce sujet en priorité'];
    if (x.formulaires >= 2 || x.clients) return ['phare', 'Rapporte : continuer, et obtenir des liens extérieurs vers ces pages'];
    if (x.impressions >= 500 && !x.formulaires && x.visites >= 30) return ['offre', 'Lu, mais personne n’écrit : revoir l’offre proposée sur ces pages'];
    if (x.impressions >= 500 && !x.formulaires) return ['titre', 'Vu dans Google mais peu cliqué : revoir titres et descriptions'];
    if (x.formulaires === 1) return ['page2', 'Une demande : à surveiller'];
    if (parPage >= 150 && x.pages <= 2) return ['page2', 'Forte demande pour peu de pages : sujet à développer'];
    if (x.pages >= 8 && x.impressions < 200 && !x.formulaires) return ['offre', 'Beaucoup de pages, presque rien en retour : arrêter d’écrire sur ce sujet'];
    return null;
  };
  return `
    <h3 class="aud-sous-titre">Sujets qui rapportent</h3>
    <div class="aud-scroll"><table class="files-table aud-table">
      <thead><tr><th>Sujet</th><th>Pages</th><th>Impressions</th><th>Clics</th><th>Visites</th><th>Formulaires</th><th>Clients</th><th>Verdict</th></tr></thead>
      <tbody>${sujets.map((x) => { const v = verdict(x); return `
        <tr><td>${esc(x.sujet)}</td><td>${nb(x.pages)}</td><td>${nb(x.impressions)}</td><td>${nb(x.clics)}</td>
          <td>${nb(x.visites)}</td><td>${x.formulaires ? `<b>${nb(x.formulaires)}</b>` : '0'}</td><td>${x.clients ? `<b>${nb(x.clients)}</b>` : '0'}</td>
          <td>${v ? `<span class="aud-action aud-action--${v[0]}">${esc(v[1])}</span>` : ''}</td></tr>`; }).join('')}</tbody>
    </table></div>`;
}

function blocGoogle(google, vs, clients, site, avant = null) {
  if (google === null) {
    return '<div class="empty-state">Les chiffres de Google ne sont pas encore branchés (table carmine_gsc absente).</div>';
  }
  if (!google.size) {
    return `<div class="empty-state">Pas encore de chiffres Google sur cette période.
      <button type="button" class="lien-nu" id="gsc-historique">Récupérer l'historique de Google</button>
      <span id="gsc-historique-msg"></span></div>`;
  }
  const toutes = lignesGoogle(google, vs, clients, site, avant);
  const lignes = toutes
    .sort((a, b) => b[triGoogle] - a[triGoogle] || b.impressions - a.impressions).slice(0, 80);
  const pctG = (x) => `${(x * 100).toFixed(1).replace('.', ',')} %`;
  return `
    ${blocActions(toutes)}
    ${blocSujets(toutes)}
    <p class="aud-note">Impressions et clics : Search Console, 2 à 3 jours de retard. Visites et formulaires : mesure du site.
      « Formulaires » compte les visites passées par la page qui ont ensuite écrit. Clients : tableau des demandes.
      Trier par : ${TRIS_GOOGLE.map(([k, nom]) => `<button type="button" class="lien-nu gsc-tri${k === triGoogle ? ' is-on' : ''}" data-tri="${k}">${esc(nom)}</button>`).join(' · ')}</p>
    <div class="aud-scroll"><table class="files-table aud-table">
      <thead><tr>
        <th>Page</th><th>Impressions</th><th>Clics</th><th>Taux de clic</th><th>Position</th>
        <th>Visites</th><th>Formulaires</th><th>Form. / 1 000 impr.</th><th>Clients</th><th>À faire</th>
      </tr></thead>
      <tbody>${lignes.map((p) => `
        <tr>
          <td class="aud-page">${lienPage(p.page)}</td>
          <td>${nb(p.impressions)}</td>
          <td>${nb(p.clics)}</td>
          <td>${p.impressions ? pctG(p.ctr) : '—'}</td>
          <td>${p.position ? p.position.toFixed(1).replace('.', ',') : '—'}</td>
          <td>${nb(p.visites)}</td>
          <td>${p.formulaires ? `<b>${nb(p.formulaires)}</b>` : '0'}</td>
          <td>${p.impressions && p.formulaires ? p.parMille.toFixed(2).replace('.', ',') : '—'}</td>
          <td>${p.clients ? `<b>${nb(p.clients)}</b>` : '0'}</td>
          <td>${diagnostics(p).map((x) => `<span class="aud-action aud-action--${COULEUR_ACTION[x.code]}" title="${esc(x.texte)}">${esc(ETIQUETTES_ACTION[x.code])}</span>`).join(' ')}</td>
        </tr>`).join('')}</tbody>
    </table></div>`;
}

/* ── Vues ────────────────────────────────────────────────────── */

const PERIODES = [['1', 'Aujourd\'hui'], ['7', '7 jours'], ['30', '30 jours'], ['90', '90 jours'], ['365', '12 mois']];

async function vueEnsemble() {
  const jours = PERIODES.some(([k]) => k === params.get('jours')) ? params.get('jours') : '30';
  // « Aujourd'hui » part de minuit, heure de Paris.
  const minuit = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
  minuit.setHours(0, 0, 0, 0);
  const decalage = new Date().getTime() - new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Paris' })).getTime();
  const depuis = jours === '1'
    ? new Date(minuit.getTime() + decalage).toISOString()
    : new Date(Date.now() - Number(jours) * 864e5).toISOString();
  const site = SITES.some(([k]) => k === params.get('site')) ? params.get('site') : 'carmine';
  const exclus = await visiteursExclus();
  const lues = visites((await charger((q) => q.gte('cree_le', depuis)))
    .filter((l) => !exclus.has(l.visiteur)).filter(garderSite(site)));
  const google = rendusGoogle(lues);
  const toutes = lues.filter((v) => !google.has(v));
  const lien = (j, s, e) => `/audience?jours=${j}${s !== 'carmine' ? `&site=${s}` : ''}${e ? '' : '&eclairs=0'}`;
  const avecEclairs = params.get('eclairs') !== '0';
  const nEclairs = toutes.filter(sansLecture).length;
  const vs = rangs(avecEclairs ? toutes : toutes.filter((v) => !sansLecture(v)));
  let filtre = 'toutes';
  // Période précédente de même longueur, pour les évolutions (« En baisse », « En hausse »).
  const longueur = Date.now() - new Date(depuis).getTime();
  const avantDebut = new Date(new Date(depuis).getTime() - longueur).toISOString().slice(0, 10);
  const [gscPages, gscAvant, clients] = await Promise.all([
    chargerGoogle(depuis.slice(0, 10)).catch(() => null),
    chargerGoogle(avantDebut, depuis.slice(0, 10)).catch(() => null),
    chargerClients(depuis).catch(() => ({ clients: new Set(), horsOffre: new Set() })),
  ]);
  const zoneGoogle = () => document.getElementById('aud-google');

  const rendre = () => {
    app.innerHTML = `
      <div class="portal__inner">
        <div class="admin-bar">
          <h1>Audience</h1>
          <div class="seg-track seg-periode">
            ${PERIODES.map(([k, nom]) => `<a class="aud-period${k === jours ? ' is-on' : ''}" href="${lien(k, site, avecEclairs)}">${esc(nom)}</a>`).join('')}
          </div>
          <div class="seg-track seg-periode">
            ${SITES.map(([k, nom]) => `<a class="aud-period${k === site ? ' is-on' : ''}" href="${lien(jours, k, avecEclairs)}">${esc(nom)}</a>`).join('')}
          </div>
        </div>
        ${blocIgnorer()}
        ${blocIgnorerGreg()}
        ${blocEclairs(nEclairs, avecEclairs, jours, site)}
        ${vs.length ? `
          ${blocChiffres(chiffres(vs))}
          ${jours !== '1' ? `<h2 class="section-title" style="margin-top:0">Jour par jour</h2>
          ${blocJours(vs, depuis)}` : ''}
          <h2 class="section-title" style="margin-top:0">Entonnoirs</h2>
          ${blocEntonnoirs(vs)}
          <h2 class="section-title">Le formulaire, champ par champ</h2>
          ${blocFormulaire(vs)}
          <h2 class="section-title">D'où viennent les visiteurs</h2>
          ${blocSources(vs)}
          <h2 class="section-title">Articles qui mènent à la page cours</h2>
          ${blocArticlesCours(vs)}
          <h2 class="section-title">Pages dans Google</h2>
          <div id="aud-google">${blocGoogle(gscPages, vs, clients, site, gscAvant)}</div>
          <h2 class="section-title">Pages</h2>
          ${blocPages(vs)}
          <h2 class="section-title">Les visites, une par une</h2>
          ${blocVisites(vs, filtre)}`
        : '<div class="empty-state">Aucune visite enregistrée sur cette période. La mesure démarre dès que le site est en ligne avec le script et la table Supabase créée.</div>'}
      </div>`;
    rendreFiltre();
  };
  // Le changement de filtre ne recharge que la liste.
  const rendreFiltre = () => {
    app.querySelector('.seg-visites')?.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-f]');
      if (!b) return;
      filtre = b.dataset.f;
      app.querySelector('.seg-visites').remove();
      app.querySelector('.aud-visits').remove();
      app.querySelector('.portal__inner').insertAdjacentHTML('beforeend', blocVisites(vs, filtre));
      rendreFiltre();
    });
  };
  // Pages dans Google : le tri ne redessine que ce tableau ; l'historique se demande une fois.
  app.addEventListener('click', async (e) => {
    const tri = e.target.closest('.gsc-tri');
    if (tri && zoneGoogle()) {
      triGoogle = tri.dataset.tri;
      zoneGoogle().innerHTML = blocGoogle(gscPages, vs, clients, site, gscAvant);
      return;
    }
    if (e.target.id === 'gsc-historique') {
      const msg = document.getElementById('gsc-historique-msg');
      e.target.disabled = true;
      const { data: { session } } = await supabase.auth.getSession();
      const r = await fetch('/.netlify/functions/gsc-historique-background', {
        method: 'POST', headers: { authorization: `Bearer ${session?.access_token || ''}` },
      }).catch(() => null);
      msg.textContent = r && r.status === 202
        ? ' Demandé : Google met quelques minutes à tout envoyer. Recharge la page dans 5 minutes.'
        : ' La demande a échoué. Réessaie dans un instant.';
    }
  });
  rendre();
}

/** Toutes les venues d'un visiteur : le lien du mail de contact ouvre ici. */
async function vueVisiteur(id) {
  const vs = rangs(visites(await charger((q) => q.eq('visiteur', id))));
  app.innerHTML = `
    <div class="portal__inner">
      <p class="moteur-retour"><a href="/audience">← Audience</a></p>
      <div class="admin-bar"><h1>Parcours d'un visiteur</h1></div>
      ${vs.length ? `
        <p class="aud-note">${vs.length} venue${vs.length > 1 ? 's' : ''}, du ${esc(date(vs[vs.length - 1].debut))} au ${esc(date(vs[0].debut))}.
          Première arrivée : <b>${esc(vs[vs.length - 1].source.nom)}</b>, sur ${esc(vs[vs.length - 1].entree)}.</p>
        <div class="aud-visits">${vs.map((v) => ligneVisite(v, true)).join('')}</div>`
      : '<div class="empty-state">Aucune visite enregistrée pour ce visiteur (mesure pas encore active, ou plus de 25 mois).</div>'}
    </div>`;
}


/* ── Amorçage ────────────────────────────────────────────────── */

(async function start() {
  try {
    const profile = await getProfile();
    if (!profile) {
      location.href = '/espace-client';
      return;
    }
    if (profile.role !== 'admin') {
      app.innerHTML = `
        <div class="portal__inner portal__inner--narrow">
          <div class="portal-msg portal-msg--err is-visible">Page réservée à l'administrateur. <a href="/espace-client">Espace client</a>.</div>
        </div>`;
      return;
    }
    // Ce navigateur est celui de Greg : il ne compte plus jamais, passé compris.
    exclureCeNavigateur();
    purger().catch(() => {});
    const visiteur = params.get('visiteur');
    if (visiteur && /^[a-z0-9]{8,40}$/.test(visiteur)) await vueVisiteur(visiteur);
    else await vueEnsemble();
  } catch (err) {
    app.innerHTML = `
      <div class="portal__inner portal__inner--narrow">
        <div class="portal-msg portal-msg--err is-visible">${esc(err.message)}${
          /carmine_audience/.test(err.message) ? ' — la table n\'existe pas encore : lancer supabase-audience.sql dans Supabase.' : ''}</div>
      </div>`;
  }
})();
