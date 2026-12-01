/**
 * Fiche de présentation de l'élève, avant le diagnostic (page /fiche-eleve,
 * non indexée). Lien copié par Greg depuis la page Demandes :
 * /fiche-eleve?d=<id de la demande>&p=<prénom>.
 * Brouillon gardé sur l'appareil (localStorage) pour s'arrêter et reprendre.
 * Envoi vers /api/fiche-eleve (netlify/functions/fiche-eleve.mjs).
 */
import '../css/fiche-eleve.css';
import { SECTIONS } from './fiche-eleve-questions.js';

const app = document.getElementById('fiche-app');
const params = new URLSearchParams(location.search);
const demande = /^[0-9a-f-]{36}$/.test(params.get('d') || '') ? params.get('d') : '';
const prenom = String(params.get('p') || '').slice(0, 60).trim();
const CLE_BROUILLON = `carmine-fiche-eleve:${demande || 'sans-lien'}`;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const stockage = {
  lire() { try { return JSON.parse(localStorage.getItem(CLE_BROUILLON) || 'null'); } catch { return null; } },
  ecrire(v) { try { localStorage.setItem(CLE_BROUILLON, JSON.stringify(v)); return true; } catch { return false; } },
  effacer() { try { localStorage.removeItem(CLE_BROUILLON); } catch { /* rien */ } },
};

if (!demande) {
  app.innerHTML = `<div class="fe-merci"><p>Ce lien n'est pas complet. Utilisez le lien exact reçu par message, ou écrivez à <a href="mailto:contact@carmine-admission.com">contact@carmine-admission.com</a>.</p></div>`;
  throw new Error('fiche-eleve : lien sans demande');
}

let n = 0;
const id = (k) => `fe-${k}-${++n}`;

function ligneTableau(el, valeurs = {}) {
  return `<div class="fe-ligne" style="--nb:${el.colonnes.length}">${el.colonnes.map(([k, l]) => {
    const i = id(`${el.cle}-${k}`);
    return `<label class="fe-cellule" for="${i}"><span>${esc(l)}</span><input type="text" id="${i}" data-col="${k}" maxlength="500" value="${esc(valeurs[k] || '')}"></label>`;
  }).join('')}</div>`;
}

function element(el, brouillon) {
  if (el.type === 'champs') {
    return `<div class="fe-champs">${el.champs.map(([k, l]) => {
      const i = id(k);
      return `<label class="fe-champ" for="${i}"><span>${esc(l)}</span><input type="text" id="${i}" name="${k}" maxlength="500" value="${esc(brouillon.champs?.[k] || '')}"></label>`;
    }).join('')}</div>`;
  }
  if (el.type === 'texte') {
    const i = id(el.cle);
    return `<div class="fe-texte"><label for="${i}">${esc(el.libelle)}</label>
      <textarea id="${i}" name="${el.cle}" rows="3" maxlength="6000">${esc(brouillon.champs?.[el.cle] || '')}</textarea></div>`;
  }
  const lignes = brouillon.tableaux?.[el.cle]?.length ? brouillon.tableaux[el.cle] : [{}, {}];
  return `<div class="fe-tableau" data-tableau="${el.cle}">
    ${el.libelle ? `<p class="fe-libelle">${esc(el.libelle)}</p>` : ''}
    <div class="fe-lignes">${lignes.map((v) => ligneTableau(el, v)).join('')}</div>
    <button type="button" class="fe-ajouter" data-ajouter="${el.cle}">+ ${esc(el.ajouter)}</button>
  </div>`;
}

const brouillon = stockage.lire() || {};

app.innerHTML = `
  <p class="fe-surtitre">Diagnostic Carmine Admission</p>
  <h1 class="section__title fe-titre">${prenom ? `${esc(prenom)}, ta` : 'Ta'} fiche de présentation</h1>
  <div class="fe-intro">
    <p>Cette fiche me permet de te connaître avant notre entretien, pour qu'on passe l'heure sur l'essentiel.
      <strong>Remplis-la sans l'aide de tes parents</strong> : ce qui m'intéresse, c'est ta façon de voir les choses, pas une belle copie.</p>
    <p>Sois concrète ou concret : des faits, des chiffres, des exemples. Si une question ne te concerne pas, écris-le simplement.
      Compte environ une heure. Tu peux t'arrêter et reprendre plus tard sur le même appareil : tes réponses sont gardées au fur et à mesure.</p>
    <p class="fe-signe">Greg Mittelette</p>
  </div>
  <form id="ficheForm" novalidate>
    ${SECTIONS.map((s, i) => `
      <section class="fe-section">
        <h2><span>${i + 1}</span>${esc(s.titre)}</h2>
        ${s.aide ? `<p class="fe-aide">${esc(s.aide)}</p>` : ''}
        ${s.elements.map((el) => element(el, brouillon)).join('')}
      </section>`).join('')}
    <input type="text" name="site_web" class="fe-pot" tabindex="-1" autocomplete="off" aria-hidden="true">
    <div class="fe-envoi">
      <p>Quand tout est rempli, envoie ta fiche. Tu ne pourras plus la modifier ensuite.</p>
      <button type="submit" class="btn btn--primary btn--lg">Envoyer ma fiche</button>
      <p class="fe-statut" role="status" aria-live="polite"></p>
    </div>
  </form>
  <p class="fe-brouillon" aria-live="polite"></p>`;

const form = document.getElementById('ficheForm');
const statut = form.querySelector('.fe-statut');
const noteBrouillon = app.querySelector('.fe-brouillon');

function ajuster(t) { t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 2}px`; }
form.querySelectorAll('textarea').forEach(ajuster);

function lire() {
  const champs = {};
  form.querySelectorAll('input[name]:not(.fe-pot), textarea[name]').forEach((x) => { if (x.value.trim()) champs[x.name] = x.value.trim(); });
  const tableaux = {};
  form.querySelectorAll('.fe-tableau').forEach((t) => {
    tableaux[t.dataset.tableau] = [...t.querySelectorAll('.fe-ligne')].map((l) => Object.fromEntries(
      [...l.querySelectorAll('input[data-col]')].map((x) => [x.dataset.col, x.value.trim()]).filter(([, v]) => v),
    )).filter((o) => Object.keys(o).length);
  });
  return { champs, tableaux };
}

let minuterie;
form.addEventListener('input', (e) => {
  if (e.target.tagName === 'TEXTAREA') ajuster(e.target);
  clearTimeout(minuterie);
  minuterie = setTimeout(() => {
    if (stockage.ecrire(lire())) noteBrouillon.textContent = 'Brouillon enregistré sur cet appareil';
  }, 600);
});

form.addEventListener('click', (e) => {
  const b = e.target.closest('[data-ajouter]');
  if (!b) return;
  const el = SECTIONS.flatMap((s) => s.elements).find((x) => x.cle === b.dataset.ajouter);
  const zone = b.parentElement.querySelector('.fe-lignes');
  if (zone.children.length >= 15) return;
  zone.insertAdjacentHTML('beforeend', ligneTableau(el));
  zone.lastElementChild.querySelector('input').focus();
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const reponses = lire();
  const nb = Object.keys(reponses.champs).length + Object.values(reponses.tableaux).reduce((a, t) => a + t.length, 0);
  if (nb < 5) { statut.textContent = 'Ta fiche est presque vide : réponds à quelques questions avant de l\'envoyer.'; return; }
  const bouton = form.querySelector('button[type="submit"]');
  bouton.disabled = true;
  bouton.textContent = 'Envoi…';
  statut.textContent = '';
  try {
    const r = await fetch('/api/fiche-eleve', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ demande, prenom, reponses, site_web: form.site_web.value }),
    });
    if (!r.ok) throw new Error(String(r.status));
    stockage.effacer();
    app.innerHTML = `<div class="fe-merci"><div class="fe-coche">✓</div>
      <p>Merci${prenom ? ` ${esc(prenom)}` : ''} ! Ta fiche est bien arrivée.</p>
      <p>Je la lis avant notre entretien. À très vite.</p></div>`;
    scrollTo({ top: 0 });
  } catch {
    statut.textContent = 'L\'envoi a échoué. Tes réponses sont gardées sur cet appareil : réessaie dans un instant, ou écris à contact@carmine-admission.com.';
    bouton.disabled = false;
    bouton.textContent = 'Envoyer ma fiche';
  }
});
