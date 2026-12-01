/**
 * Demandes — le tableau de suivi des demandes reçues par les formulaires
 * des deux sites (page /demandes, administrateur seulement).
 *
 * Les lignes arrivent toutes seules : le relais d'envoi
 * (netlify/functions/envoi-message.mjs) range chaque formulaire dans
 * carmine_demandes (supabase-demandes.sql). Ici Greg change l'état, écrit
 * une note, ou retire une demande du suivi.
 */
import supabase from '../supabase.js';
import { getProfile } from './data.js';
import { ECOLES } from '../ecoles-offre-liste.js';
import { SECTIONS } from '../fiche-eleve-questions.js';
import '../../css/audience.css';
import '../../css/demandes.css';

const app = document.getElementById('portal-app');

const ETATS = [
  ['À répondre', 'rouge'], ['Sans réponse de Greg', 'rouge'], ['En cours', 'orange'], ['Appel fixé', 'bleu'],
  ['Proposition envoyée', 'bleu'], ['Cours fixé', 'vert'], ['Client', 'vert'], ['RETEX entretien envoyé', 'vert'], ['Prestation terminée', 'gris'], ['Perdu', 'gris'], ['Hors offre', 'gris'],
];
const COULEUR = Object.fromEntries(ETATS);
const ALERTE = new Set(['À répondre', 'Sans réponse de Greg']);
const CLOS = new Set(['Client', 'RETEX entretien envoyé', 'Prestation terminée', 'Perdu', 'Hors offre']);

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const jour = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'Europe/Paris' });

let lignes = [];
const vue = { etat: '', site: '', classees: false, ordre: 'desc', ouverts: new Set() };

/** D'où venait la famille, en clair. */
function source(p) {
  if (!p) return '';
  const s = p.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/^utm:/, '').replace(/\/$/, '');
  if (s.startsWith('/')) return 'depuis le site';
  if (/google\./.test(s) && !/gemini/.test(s)) return 'Google';
  if (/chatgpt/.test(s)) return 'ChatGPT';
  if (/gemini/.test(s)) return 'Gemini';
  if (/bing\./.test(s)) return 'Bing';
  if (/perplexity/.test(s)) return 'Perplexity';
  if (/duckduckgo/.test(s)) return 'DuckDuckGo';
  if (/carmine-admission|gregmittelette/.test(s)) return 'depuis l’autre site';
  return s.split('/')[0];
}

const visible = (l) => {
  if (vue.site && l.site !== vue.site) return false;
  if (l.retire) return vue.classees;
  if (vue.etat) return l.statut === vue.etat;
  return vue.classees || !CLOS.has(l.statut);
};

function puces() {
  const base = lignes.filter((l) => !l.retire && (!vue.site || l.site === vue.site));
  const puce = (libelle, n, val) => `<button type="button" class="dm-puce" data-etat="${esc(val)}" aria-pressed="${vue.etat === val}">${esc(libelle)} <b>${n}</b></button>`;
  return puce('À traiter', base.filter((l) => !CLOS.has(l.statut)).length, '')
    + ETATS.map(([e]) => [e, base.filter((l) => l.statut === e).length])
      .filter(([, n]) => n).map(([e, n]) => puce(e, n, e)).join('');
}

function ligne(l) {
  const corps = (l.message || '').trim();
  const court = corps.length > 220 ? `${corps.slice(0, 220)}…` : corps;
  const contact = [l.email, l.telephone].filter(Boolean).map(esc).join(' · ');
  const arrivee = [l.entree, source(l.provenance)].filter(Boolean).map(esc).join(' · ') || 'Inconnue';
  const liens = [
    l.visiteur && /^[a-z0-9]{8,40}$/.test(l.visiteur) ? `<a href="/audience?visiteur=${esc(l.visiteur)}">Son parcours</a>` : '',
    l.fil_gmail && /^[0-9a-f]{10,40}$/.test(l.fil_gmail) ? `<a href="https://mail.google.com/mail/u/0/#all/${esc(l.fil_gmail)}" target="_blank" rel="noopener">Le mail</a>` : '',
  ].filter(Boolean).join(' · ');
  const options = ETATS.map(([e]) => `<option${e === l.statut ? ' selected' : ''}>${esc(e)}</option>`).join('');
  return `
    <article class="dm-ligne${l.retire ? ' is-retiree' : ALERTE.has(l.statut) ? ' is-alerte' : ''}" data-id="${esc(l.id)}">
      <div class="dm-date">${esc(jour(l.cree_le))}</div>
      <div class="dm-qui">
        <div class="dm-nom">${esc(l.nom)} <span class="dm-site dm-site--${l.site === 'Cours' ? 'cours' : 'carmine'}">${esc(l.site)}</span></div>
        <div class="dm-objet">${esc(l.objet || '')}</div>
        ${court ? `<p class="dm-msg" title="${esc(corps)}">${esc(court)}</p>` : ''}
        ${blocFicheEleve(l.id)}
      </div>
      <div class="dm-infos">
        <span class="dm-k">Contact</span><span>${contact || '—'}</span>
        <span class="dm-k">Arrivée</span><span>${arrivee}</span>
        <span class="dm-k">Ta réponse</span><span>${esc(l.reponse || 'Pas encore notée')}</span>
        ${ficheDe(l.id) ? `<span class="dm-k">Fiche élève</span><span class="dm-retex-recu">Reçue le ${esc(jour(ficheDe(l.id).cree_le))}</span>` : ''}
        ${retexDe(l.id) ? `<span class="dm-k">RETEX</span><span class="dm-retex-recu">Reçu le ${esc(jour(retexDe(l.id).cree_le))}, voir « RETEX reçus » en bas</span>` : ''}
        ${liens ? `<span class="dm-liens">${liens}</span>` : ''}
      </div>
      <div class="dm-suivi">
        <select class="dm-etat dm-etat--${COULEUR[l.statut] || 'gris'}" id="etat-${esc(l.id)}" aria-label="État de la demande de ${esc(l.nom)}">${options}</select>
        <textarea class="dm-note" id="note-${esc(l.id)}" rows="2" placeholder="Note : prochaine étape, montant…" aria-label="Note sur ${esc(l.nom)}">${esc(l.note || '')}</textarea>
        <div class="dm-bas">
          <span><button type="button" class="lien-nu dm-fiche-lien" title="Copie le lien de la fiche de présentation à envoyer à l'élève">Lien fiche élève</button> ·
          <button type="button" class="lien-nu dm-retex" title="Copie le lien du formulaire de retour d'expérience à envoyer à la famille">Lien RETEX</button> ·
          <button type="button" class="lien-nu dm-retirer">${l.retire ? 'Remettre dans le suivi' : 'Retirer du suivi'}</button></span>
          <span class="dm-ok" aria-live="polite"></span>
        </div>
      </div>
    </article>`;
}

function rendu() {
  const liste = lignes.filter(visible)
    .sort((a, b) => (vue.ordre === 'asc' ? 1 : -1) * a.cree_le.localeCompare(b.cree_le));
  app.innerHTML = `
    <div class="portal__inner">
      <div class="admin-bar"><h1>Demandes</h1></div>
      <p class="aud-note">Chaque formulaire envoyé sur carmine-admission.com ou gregmittelette.com arrive ici tout seul.
        Change l'état ou la note : c'est enregistré tout de suite. Une demande passée en Client, RETEX entretien envoyé, Prestation terminée, Perdu ou Hors offre,
        ou retirée du suivi, quitte la liste.</p>
      <div class="dm-puces" role="group" aria-label="Filtrer par état">${puces()}</div>
      <div class="dm-filtres">
        <label>Site <select id="dm-site"><option value="">Les deux</option>
          <option${vue.site === 'Carmine' ? ' selected' : ''}>Carmine</option><option${vue.site === 'Cours' ? ' selected' : ''}>Cours</option></select></label>
        <label><input type="checkbox" id="dm-classees"${vue.classees ? ' checked' : ''}> Montrer aussi les demandes classées et retirées</label>
        <label>Ordre <select id="dm-ordre"><option value="desc">Plus récentes d'abord</option>
          <option value="asc"${vue.ordre === 'asc' ? ' selected' : ''}>Plus anciennes d'abord</option></select></label>
      </div>
      <div class="dm-liste">${liste.length ? liste.map(ligne).join('') : '<div class="empty-state">Aucune demande pour ce filtre.</div>'}</div>
      ${blocRetex()}
    </div>`;
}

/* ── Fiche de présentation de l'élève (supabase-fiches-eleve.sql) ── */

let fichesEleve = [];
const ficheDe = (id) => fichesEleve.find((f) => f.demande_id === id);

/** Lien de la fiche : prénom = premier mot du nom de la demande (« Sixtine Blandin » → Sixtine).
 *  Si la demande porte le nom d'un parent, corriger p= dans le lien avant de l'envoyer. */
function lienFiche(l) {
  const u = new URL('https://carmine-admission.com/fiche-eleve');
  u.searchParams.set('d', l.id);
  const mots = String(l.nom || '').trim().split(/\s+/);
  const prenom = mots.length > 1 ? mots[0] : '';
  if (prenom) u.searchParams.set('p', prenom);
  return u.toString();
}

/** Les réponses de la fiche, dans l'ordre des questions, repliées. */
function blocFicheEleve(id) {
  const f = ficheDe(id);
  if (!f) return '';
  const r = f.reponses || {};
  const bloc = (titre, t) => (t ? `<p class="dm-retex-k">${esc(titre)}</p><p class="dm-retex-t">${esc(t)}</p>` : '');
  const corps = SECTIONS.map((s) => {
    const html = s.elements.map((el) => {
      if (el.type === 'champs') return el.champs.map(([k, lib]) => bloc(lib, r.champs?.[k])).join('');
      if (el.type === 'texte') return bloc(el.libelle, r.champs?.[el.cle]);
      const lignesT = r.tableaux?.[el.cle] || [];
      if (!lignesT.length) return '';
      return `<p class="dm-retex-k">${esc(el.libelle || s.titre)}</p>${lignesT.map((x) => `<p class="dm-retex-t">• ${
        el.colonnes.filter(([k]) => x[k]).map(([k, lib]) => `${esc(lib)} : ${esc(x[k])}`).join(' · ')}</p>`).join('')}`;
    }).join('');
    return html ? `<p class="dm-fiche-section">${esc(s.titre)}</p>${html}` : '';
  }).join('');
  return `<details class="dm-fiche"><summary>Fiche de présentation${f.prenom ? ` de ${esc(f.prenom)}` : ''}, reçue le ${esc(jour(f.cree_le))}</summary>${corps}</details>`;
}

/* ── RETEX entretien (supabase-retex.sql) ───────────────────── */

let retex = [];
const EPREUVES = { maths: 'Maths', francais: 'Français', anglais: 'Anglais', raisonnement: 'Raisonnement', entretien: 'Entretien', autre: 'Autre' };

/** Lien du formulaire pour une demande : école devinée d'après l'objet, langue d'après le site. */
function lienRetex(l) {
  const u = new URL('https://carmine-admission.com/retex');
  u.searchParams.set('d', l.id);
  const objet = String(l.objet || '');
  if (objet && !/^(integration scolaire|autre|diagnostic|mathématiques|physique)/i.test(objet)) u.searchParams.set('ecole', objet.replace(/\s*\(.*\)\s*$/, ''));
  // Langue de la famille : anglais si sa demande est en anglais (aucun accent), sinon français.
  u.searchParams.set('lang', /\(anglais\)|EN\b/.test(objet) || /^[\x00-\x7F]*$/.test(l.message || 'é') ? 'en' : 'fr');
  return u.toString();
}

const retexDe = (id) => retex.find((r) => r.demande_id === id);

/* Une même école s'écrit de plusieurs façons (« EJM », « École Jeannine Manuel ») :
   on la reconnaît d'après la liste des écoles de la page des offres. */
const plat = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const ALIAS = { ejm: 'jeannine-manuel', alsacienne: 'ecole-alsacienne', stan: 'stanislas', h4: 'henri-iv', llg: 'louis-le-grand', asp: 'american-school-of-paris', bsp: 'british-school-of-paris', isp: 'international-school-of-paris' };
function codeEcole(nom) {
  const p = `-${plat(nom)}-`;
  for (const [alias, code] of Object.entries(ALIAS)) if (p.includes(`-${alias}-`)) return code;
  for (const [code, e] of Object.entries(ECOLES)) {
    if ([code, ...(e.cles || []), plat(e.en)].some((c) => c && p.includes(`-${c}-`))) return code;
  }
  return plat(nom) || 'sans-nom';
}
const nomEcole = (code, saisi) => ECOLES[code]?.en?.replace(/^the /, '') || saisi;

/* Articles du site sur une école (plan du site), ceux qui parlent du test ou de l'entretien d'abord. */
let plan = null;
async function articlesDe(code) {
  if (!plan) {
    try { plan = [...(await (await fetch('/sitemap.xml')).text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]); }
    catch { plan = []; }
  }
  const cles = ECOLES[code]?.cles?.length ? ECOLES[code].cles : [code];
  return plan.filter((u) => /\/blog\/(?!en\/)/.test(u) && cles.some((c) => `-${u.split('/').pop()}-`.includes(`-${c}-`)))
    .sort((x, y) => Number(/test|entretien|oral|evaluation|admission|integr|prepar/.test(y)) - Number(/test|entretien|oral|evaluation|admission|integr|prepar/.test(x)))
    .slice(0, 6);
}

let fiches = new Map();
const enCours = new Set();
const erreurs = new Map();

function groupes() {
  const g = new Map();
  for (const r of retex) {
    const code = codeEcole(r.ecole);
    if (!g.has(code)) g.set(code, { code, nom: nomEcole(code, r.ecole), rs: [] });
    g.get(code).rs.push(r);
  }
  return [...g.values()].sort((a, b) => a.nom.localeCompare(b.nom));
}
const aJour = (gr) => {
  const f = fiches.get(gr.code);
  return f && f.nb_retex === gr.rs.length && f.dernier_retex >= gr.rs[0].cree_le;
};

/* Markdown simple des fiches : titres ##, puces, gras. */
function md(t) {
  const lignesMd = esc(t).split('\n');
  let html = ''; let liste = false;
  for (const x of lignesMd) {
    const puce = /^\s*[-*] (.*)/.exec(x);
    if (puce && !liste) { html += '<ul>'; liste = true; }
    if (!puce && liste) { html += '</ul>'; liste = false; }
    if (/^#{2,3} /.test(x)) html += `<p class="dm-retex-k">${x.replace(/^#+ /, '')}</p>`;
    else if (puce) html += `<li>${puce[1]}</li>`;
    else if (x.trim()) html += `<p class="dm-fiche-p">${x}</p>`;
  }
  return (html + (liste ? '</ul>' : '')).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
}

function blocFiche(gr) {
  const f = fiches.get(gr.code);
  const etat = enCours.has(gr.code) ? 'Claude rédige la fiche de synthèse… (une à deux minutes)'
    : erreurs.has(gr.code) ? `La fiche n'a pas pu être faite : ${erreurs.get(gr.code)}`
    : f && !aJour(gr) ? 'Un nouveau RETEX est arrivé : la fiche va être refaite.' : '';
  return `
    <div class="dm-fiche">
      ${etat ? `<p class="dm-objet">${esc(etat)}</p>` : ''}
      ${f ? `<p class="dm-objet">Fiche de synthèse de ${f.nb_retex} retour${f.nb_retex > 1 ? 's' : ''}, faite le ${esc(jour(f.maj))} ·
        <button type="button" class="lien-nu dm-refaire" data-code="${esc(gr.code)}">Refaire la fiche</button></p>
        <div class="dm-fiche-corps">${md(f.contenu || '')}</div>
        <details class="dm-pistes"><summary>Pistes pour les articles du site sur cette école</summary>${md(f.pistes_articles || '')}
          <p class="dm-objet">Pour les appliquer, demande-le à Claude : « mets à jour les articles ${esc(gr.nom)} avec les pistes RETEX ».</p></details>`
        : !etat ? `<p class="dm-objet"><button type="button" class="lien-nu dm-refaire" data-code="${esc(gr.code)}">Faire la fiche de synthèse</button></p>` : ''}
    </div>`;
}

function blocRetex() {
  if (!retex.length) {
    return `<h2 class="section-title">RETEX reçus</h2>
      <div class="empty-state">Aucun retour d'expérience pour l'instant. Après l'entretien ou le test d'une famille, clique sur « Lien RETEX » dans sa ligne, envoie-lui le lien, puis passe-la en « RETEX entretien envoyé ».</div>`;
  }
  const bloc = (titre, t) => (t ? `<p class="dm-retex-k">${esc(titre)}</p><p class="dm-retex-t">${esc(t)}</p>` : '');
  return `<h2 class="section-title" id="retex-recus">RETEX reçus</h2>
    <p class="aud-note">Un bloc par école. En tête, la fiche de synthèse que Claude rédige à partir de tous les retours de l'école, refaite toute seule quand un nouveau RETEX arrive ; en dessous, chaque retour tel que la famille l'a écrit.</p>
    <div class="dm-liste">${groupes().map((gr) => `
      <details class="dm-ligne dm-retex-bloc" data-code="${esc(gr.code)}"${vue.ouverts.has(gr.code) ? ' open' : ''}>
        <summary><b>${esc(gr.nom)}</b> — ${gr.rs.length} retour${gr.rs.length > 1 ? 's' : ''}</summary>
        ${blocFiche(gr)}
        <details class="dm-pistes"><summary>Les retours un par un</summary>
        ${gr.rs.map((r) => `
          <div class="dm-retex-un">
            <p class="dm-objet">${esc([r.ecole, r.classe, r.date_epreuve && jour(r.date_epreuve), r.deroule, (r.epreuves || []).map((e) => EPREUVES[e] || e).join(', '),
              r.difficulte && `difficulté ${r.difficulte}/5`, r.resultat, r.famille].filter(Boolean).join(' · '))}</p>
            ${bloc('Récit de la famille', r.recit)}
            ${(r.personnes || []).length ? `<p class="dm-retex-k">Personnes rencontrées</p><p class="dm-retex-t">${(r.personnes || []).map((x) => esc([[x.prenom, x.nom].filter(Boolean).join(' '), x.role].filter(Boolean).join(' — '))).join('<br>')}</p>` : ''}
            ${bloc('Épreuves écrites', r.contenu_epreuves)}${bloc("Questions à l'élève", r.questions_eleve)}
            ${bloc('Questions aux parents', r.questions_parents)}${bloc('Autre', r.commentaire)}
          </div>`).join('')}
        </details>
      </details>`).join('')}</div>`;
}

/* Rédige (ou refait) la fiche d'une école ; les écoles en retard passent une par une. */
async function faireFiche(code) {
  const gr = groupes().find((g) => g.code === code);
  if (!gr || enCours.has(code)) return;
  enCours.add(code); erreurs.delete(code); rendu();
  try {
    const { data, error } = await supabase.functions.invoke('fiche-ecole-retex', {
      body: { ecole_code: code, ecole: gr.nom, retex_ids: gr.rs.map((r) => r.id), articles: await articlesDe(code) },
    });
    if (error) {
      let detail = error.message;
      try { detail = (await error.context.json()).error || detail; } catch { /* corps illisible */ }
      throw new Error(detail);
    }
    fiches.set(code, data.fiche);
  } catch (e) {
    erreurs.set(code, /not found|404|Failed to send/i.test(e.message) ? 'la fonction fiche-ecole-retex n\'est pas encore déployée dans Supabase.' : e.message);
  }
  enCours.delete(code); rendu();
}
async function fichesEnRetard() {
  for (const gr of groupes()) if (!aJour(gr) && !erreurs.has(gr.code)) await faireFiche(gr.code);
}

async function enregistrer(id, champs, ok) {
  ok.textContent = 'Enregistrement…';
  const { error } = await supabase.from('carmine_demandes')
    .update({ ...champs, maj: new Date().toISOString() }).eq('id', id);
  if (error) { ok.textContent = `Pas enregistré : ${error.message}`; return false; }
  Object.assign(lignes.find((l) => l.id === id), champs);
  ok.textContent = 'Enregistré';
  setTimeout(() => { ok.textContent = ''; }, 2000);
  return true;
}

app.addEventListener('click', async (e) => {
  const puce = e.target.closest('.dm-puce');
  if (puce) { vue.etat = vue.etat === puce.dataset.etat ? '' : puce.dataset.etat; rendu(); return; }
  const boutonFiche = e.target.closest('.dm-fiche-lien');
  if (boutonFiche) {
    const art = boutonFiche.closest('.dm-ligne');
    const lien = lienFiche(lignes.find((x) => x.id === art.dataset.id));
    const ok = art.querySelector('.dm-ok');
    try { await navigator.clipboard.writeText(lien); ok.textContent = 'Lien de la fiche copié : colle-le dans ton message'; }
    catch { ok.textContent = lien; }
    setTimeout(() => { ok.textContent = ''; }, 6000);
    return;
  }
  const boutonRetex = e.target.closest('.dm-retex');
  if (boutonRetex) {
    const art = boutonRetex.closest('.dm-ligne');
    const l = lignes.find((x) => x.id === art.dataset.id);
    const lien = lienRetex(l);
    const ok = art.querySelector('.dm-ok');
    try { await navigator.clipboard.writeText(lien); ok.textContent = 'Lien copié : colle-le dans ton message à la famille'; }
    catch { ok.textContent = lien; }
    setTimeout(() => { ok.textContent = ''; }, 6000);
    return;
  }
  const refaire = e.target.closest('.dm-refaire');
  if (refaire) { erreurs.delete(refaire.dataset.code); faireFiche(refaire.dataset.code); return; }
  const retirer = e.target.closest('.dm-retirer');
  if (retirer) {
    const art = retirer.closest('.dm-ligne');
    const l = lignes.find((x) => x.id === art.dataset.id);
    if (await enregistrer(l.id, { retire: !l.retire }, art.querySelector('.dm-ok'))) rendu();
  }
});

// Garde ouverts les blocs d'école d'un rendu à l'autre (la fiche se rafraîchit pendant la lecture).
app.addEventListener('toggle', (e) => {
  const d = e.target;
  if (!d.classList?.contains('dm-retex-bloc')) return;
  if (d.open) vue.ouverts.add(d.dataset.code); else vue.ouverts.delete(d.dataset.code);
}, true);

app.addEventListener('change', async (e) => {
  const t = e.target;
  if (t.id === 'dm-site') { vue.site = t.value; rendu(); return; }
  if (t.id === 'dm-classees') { vue.classees = t.checked; rendu(); return; }
  if (t.id === 'dm-ordre') { vue.ordre = t.value; rendu(); return; }
  const art = t.closest('.dm-ligne');
  if (!art) return;
  const ok = art.querySelector('.dm-ok');
  if (t.classList.contains('dm-etat')) {
    if (await enregistrer(art.dataset.id, { statut: t.value }, ok)) {
      t.className = `dm-etat dm-etat--${COULEUR[t.value] || 'gris'}`;
      art.classList.toggle('is-alerte', ALERTE.has(t.value));
      document.querySelector('.dm-puces').innerHTML = puces();
    }
  } else if (t.classList.contains('dm-note')) {
    await enregistrer(art.dataset.id, { note: t.value.slice(0, 2000) }, ok);
  }
});

/* ── Amorçage ────────────────────────────────────────────────── */

(async function start() {
  try {
    const profile = await getProfile();
    if (!profile) { location.href = '/espace-client'; return; }
    if (profile.role !== 'admin') {
      app.innerHTML = `
        <div class="portal__inner portal__inner--narrow">
          <div class="portal-msg portal-msg--err is-visible">Page réservée à l'administrateur. <a href="/espace-client">Espace client</a>.</div>
        </div>`;
      return;
    }
    const { data, error } = await supabase.from('carmine_demandes')
      .select('id, cree_le, fil_gmail, site, nom, email, telephone, objet, message, visiteur, entree, provenance, statut, reponse, note, retire')
      .order('cree_le', { ascending: false }).limit(2000);
    if (error) throw error;
    lignes = data;
    const r = await supabase.from('carmine_retex').select('*').order('cree_le', { ascending: false }).limit(1000);
    retex = r.error ? [] : r.data;
    const fe = await supabase.from('carmine_fiches_eleve').select('*').order('cree_le', { ascending: false }).limit(1000);
    fichesEleve = fe.error ? [] : fe.data;
    const f = await supabase.from('carmine_retex_fiches').select('*');
    fiches = new Map((f.error ? [] : f.data).map((x) => [x.ecole_code, x]));
    rendu();
    fichesEnRetard();
  } catch (err) {
    app.innerHTML = `
      <div class="portal__inner portal__inner--narrow">
        <div class="portal-msg portal-msg--err is-visible">${esc(err.message)}${
          /carmine_demandes/.test(err.message) ? ' — la table n\'existe pas encore : lancer supabase-demandes.sql dans Supabase.' : ''}</div>
      </div>`;
  }
})();
