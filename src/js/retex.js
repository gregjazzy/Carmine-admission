/**
 * RETEX entretien — formulaire de retour d'expérience après l'entretien ou le
 * test d'admission (page /retex, non indexée). Lien envoyé par Greg depuis la
 * page Demandes : /retex?d=<id de la demande>&ecole=<école>&lang=en.
 * Envoi vers /api/retex (netlify/functions/retex.mjs).
 */
import '../css/retex.css';

const app = document.getElementById('retex-app');
const params = new URLSearchParams(location.search);
const langue = params.get('lang') === 'en'
  || (!params.get('lang') && ((() => { try { return localStorage.getItem('i18nextLng'); } catch { return ''; } })() || navigator.language || '').startsWith('en')) ? 'en' : 'fr';

const T = {
  fr: {
    titre: 'Votre retour d’expérience',
    intro: 'Merci de prendre quelques minutes pour raconter l’entretien ou le test d’admission, tant que c’est frais. Ces informations servent uniquement à préparer les futurs candidats : elles ne seront jamais publiées ni associées à votre nom.',
    famille: 'Votre nom (facultatif)',
    ecole: 'École',
    classe: 'Classe visée',
    date: 'Date de l’entretien ou du test',
    deroule: 'Comment cela s’est-il passé ?',
    derouleOptions: ['Sur place', 'En visio', 'En ligne (test sur ordinateur)', 'Mixte'],
    epreuves: 'Quelles épreuves ?',
    epreuvesOptions: { maths: 'Mathématiques', francais: 'Français', anglais: 'Anglais', raisonnement: 'Raisonnement / logique', entretien: 'Entretien', autre: 'Autre' },
    contenu: 'Contenu des épreuves écrites',
    contenuAide: 'Types d’exercices, notions, durée, calculatrice ou non, ce qui a semblé difficile…',
    questionsEleve: 'Questions posées à votre enfant pendant l’entretien',
    questionsParents: 'Questions posées aux parents',
    difficulte: 'Difficulté ressentie',
    difficulteOptions: ['1 — facile', '2', '3 — moyen', '4', '5 — très difficile'],
    resultat: 'Résultat (si vous le connaissez)',
    resultatOptions: ['En attente', 'Admis', 'Liste d’attente', 'Refusé'],
    commentaire: 'Autre chose à signaler ?',
    envoyer: 'Envoyer mon retour',
    envoi: 'Envoi…',
    merci: 'Merci beaucoup ! Votre retour a bien été enregistré.',
    erreur: 'L’envoi a échoué. Réessayez dans un instant, ou envoyez vos réponses par WhatsApp.',
    obligatoire: 'Indiquez au moins le nom de l’école.',
  },
  en: {
    titre: 'Your interview feedback',
    intro: 'Thank you for taking a few minutes to describe the admission interview or test while it is still fresh. This is used only to prepare future candidates: it will never be published or linked to your name.',
    famille: 'Your name (optional)',
    ecole: 'School',
    classe: 'Grade / year applied for',
    date: 'Date of the interview or test',
    deroule: 'How did it take place?',
    derouleOptions: ['On site', 'Video call', 'Online (computer-based test)', 'Mixed'],
    epreuves: 'Which assessments?',
    epreuvesOptions: { maths: 'Mathematics', francais: 'French', anglais: 'English', raisonnement: 'Reasoning / logic', entretien: 'Interview', autre: 'Other' },
    contenu: 'Content of the written tests',
    contenuAide: 'Types of exercises, topics, length, calculator or not, what felt hard…',
    questionsEleve: 'Questions asked to your child during the interview',
    questionsParents: 'Questions asked to the parents',
    difficulte: 'How difficult did it feel?',
    difficulteOptions: ['1 — easy', '2', '3 — medium', '4', '5 — very hard'],
    resultat: 'Outcome (if known)',
    resultatOptions: ['Waiting', 'Admitted', 'Waiting list', 'Not admitted'],
    commentaire: 'Anything else worth mentioning?',
    envoyer: 'Send my feedback',
    envoi: 'Sending…',
    merci: 'Thank you very much! Your feedback has been saved.',
    erreur: 'Sending failed. Please try again in a moment, or send your answers by WhatsApp.',
    obligatoire: 'Please enter at least the school name.',
  },
}[langue];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const champ = (id, libelle, html, aide = '') => `
  <div class="form-group">
    <label for="${id}">${esc(libelle)}</label>
    ${aide ? `<p class="retex__aide">${esc(aide)}</p>` : ''}
    ${html}
  </div>`;
const choix = (id, options) => `<select id="${id}" name="${id}"><option value="">—</option>${options.map((o) => `<option>${esc(o)}</option>`).join('')}</select>`;

document.title = `${T.titre} | Carmine Admission`;
document.documentElement.lang = langue;

app.innerHTML = `
  <h1 class="section__title retex__titre">${esc(T.titre)}</h1>
  <p class="retex__intro">${esc(T.intro)}</p>
  <form id="retexForm" class="contact-form retex__form" novalidate>
    <div class="form-row">
      ${champ('ecole', T.ecole, `<input type="text" id="ecole" name="ecole" required value="${esc(params.get('ecole') || '')}">`)}
      ${champ('classe', T.classe, '<input type="text" id="classe" name="classe">')}
    </div>
    <div class="form-row">
      ${champ('date_epreuve', T.date, '<input type="date" id="date_epreuve" name="date_epreuve">')}
      ${champ('deroule', T.deroule, choix('deroule', T.derouleOptions))}
    </div>
    <fieldset class="form-group retex__epreuves">
      <legend>${esc(T.epreuves)}</legend>
      ${Object.entries(T.epreuvesOptions).map(([v, l]) => `<label class="retex__case"><input type="checkbox" name="epreuves" value="${v}"> ${esc(l)}</label>`).join('')}
    </fieldset>
    ${champ('contenu_epreuves', T.contenu, '<textarea id="contenu_epreuves" name="contenu_epreuves" rows="5"></textarea>', T.contenuAide)}
    ${champ('questions_eleve', T.questionsEleve, '<textarea id="questions_eleve" name="questions_eleve" rows="4"></textarea>')}
    ${champ('questions_parents', T.questionsParents, '<textarea id="questions_parents" name="questions_parents" rows="3"></textarea>')}
    <div class="form-row">
      ${champ('difficulte', T.difficulte, `<select id="difficulte" name="difficulte"><option value="">—</option>${T.difficulteOptions.map((o, i) => `<option value="${i + 1}">${esc(o)}</option>`).join('')}</select>`)}
      ${champ('resultat', T.resultat, choix('resultat', T.resultatOptions))}
    </div>
    ${champ('commentaire', T.commentaire, '<textarea id="commentaire" name="commentaire" rows="3"></textarea>')}
    ${champ('famille', T.famille, '<input type="text" id="famille" name="famille">')}
    <input type="text" name="site_web" class="retex__pot" tabindex="-1" autocomplete="off" aria-hidden="true">
    <button type="submit" class="btn btn--primary btn--lg">${esc(T.envoyer)}</button>
    <div class="form-status retex__statut" role="status" aria-live="polite"></div>
  </form>`;

const form = document.getElementById('retexForm');
const statut = form.querySelector('.retex__statut');
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = new FormData(form);
  if (!String(f.get('ecole') || '').trim()) { statut.textContent = T.obligatoire; return; }
  const bouton = form.querySelector('button[type="submit"]');
  bouton.disabled = true;
  bouton.textContent = T.envoi;
  const corps = Object.fromEntries([...f.entries()].filter(([k]) => k !== 'epreuves'));
  corps.epreuves = f.getAll('epreuves');
  corps.demande = params.get('d') || '';
  corps.langue = langue;
  try {
    const r = await fetch('/api/retex', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corps) });
    if (!r.ok) throw new Error(String(r.status));
    app.innerHTML = `<div class="retex__merci"><div class="retex__coche">✓</div><p>${esc(T.merci)}</p></div>`;
  } catch {
    statut.textContent = T.erreur;
    bouton.disabled = false;
    bouton.textContent = T.envoyer;
  }
});
