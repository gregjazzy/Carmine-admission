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
    intro: 'Merci de prendre quelques minutes pour nous raconter l’entretien ou le test d’admission, tant que c’est frais. Votre retour permettra aux familles qui passeront après vous de s’y préparer, comme vous avez pu le faire. Il ne sera jamais publié ni associé à votre nom.',
    recit: 'Dites-nous comment cela s’est passé',
    recitAide: 'Le déroulé, ce qui a été demandé à votre enfant, les exercices, les questions, l’ambiance, ce qui vous a surpris… Toute information utile aux futures familles.',
    details: 'Si vous avez un peu plus de temps, quelques précisions (facultatif)',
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
    personnes: 'Personnes rencontrées',
    personnesAide: 'Jury, directeur, responsable des admissions, professeur… Indiquez le nom si vous le connaissez.',
    prenom: 'Prénom', nom: 'Nom', role: 'Rôle',
    roles: ['Directeur / directrice', 'Responsable des admissions', 'Professeur', 'Psychologue', 'Élève ambassadeur', 'Autre'],
    ajouterPersonne: '+ Ajouter une personne',
    envoyer: 'Envoyer mon retour',
    envoi: 'Envoi…',
    merci: 'Merci beaucoup ! Votre retour a bien été enregistré.',
    erreur: 'L’envoi a échoué. Réessayez dans un instant, ou envoyez vos réponses par WhatsApp.',
    obligatoire: 'Indiquez au moins le nom de l’école.',
  },
  en: {
    titre: 'Your interview feedback',
    intro: 'Thank you for taking a few minutes to tell us about the admission interview or test while it is still fresh. Your feedback will help the families who come after you prepare, just as you were able to. It will never be published or linked to your name.',
    recit: 'Tell us how it went',
    recitAide: 'How it unfolded, what your child was asked, the exercises, the questions, the atmosphere, anything that surprised you… Anything that would help future families.',
    details: 'If you have a little more time, a few details (optional)',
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
    personnes: 'People you met',
    personnesAide: 'Panel, head of school, admissions officer, teacher… Add names if you know them.',
    prenom: 'First name', nom: 'Last name', role: 'Role',
    roles: ['Head of school', 'Admissions officer', 'Teacher', 'Psychologist', 'Student ambassador', 'Other'],
    ajouterPersonne: '+ Add a person',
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
    ${champ('recit', T.recit, '<textarea id="recit" name="recit" rows="9"></textarea>', T.recitAide)}
    <h2 class="retex__details">${esc(T.details)}</h2>
    <fieldset class="form-group retex__epreuves">
      <legend>${esc(T.epreuves)}</legend>
      ${Object.entries(T.epreuvesOptions).map(([v, l]) => `<label class="retex__case"><input type="checkbox" name="epreuves" value="${v}"> ${esc(l)}</label>`).join('')}
    </fieldset>
    ${champ('contenu_epreuves', T.contenu, '<textarea id="contenu_epreuves" name="contenu_epreuves" rows="5"></textarea>', T.contenuAide)}
    ${champ('questions_eleve', T.questionsEleve, '<textarea id="questions_eleve" name="questions_eleve" rows="4"></textarea>')}
    ${champ('questions_parents', T.questionsParents, '<textarea id="questions_parents" name="questions_parents" rows="3"></textarea>')}
    <fieldset class="form-group retex__personnes">
      <legend>${esc(T.personnes)}</legend>
      <p class="retex__aide">${esc(T.personnesAide)}</p>
      <datalist id="retex-roles">${T.roles.map((r) => `<option value="${esc(r)}">`).join('')}</datalist>
      <div id="retex-personnes"></div>
      <button type="button" class="lien-nu retex__ajouter" id="retex-ajouter">${esc(T.ajouterPersonne)}</button>
    </fieldset>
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

let nPersonnes = 0;
function ajouterPersonne() {
  if (nPersonnes >= 10) return;
  nPersonnes += 1;
  const i = nPersonnes;
  document.getElementById('retex-personnes').insertAdjacentHTML('beforeend', `
    <div class="retex__personne">
      <input type="text" id="p-prenom-${i}" aria-label="${esc(T.prenom)} ${i}" placeholder="${esc(T.prenom)}" data-p="prenom">
      <input type="text" id="p-nom-${i}" aria-label="${esc(T.nom)} ${i}" placeholder="${esc(T.nom)}" data-p="nom">
      <input type="text" id="p-role-${i}" aria-label="${esc(T.role)} ${i}" placeholder="${esc(T.role)}" data-p="role" list="retex-roles">
    </div>`);
}
ajouterPersonne();
document.getElementById('retex-ajouter').addEventListener('click', ajouterPersonne);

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
  corps.personnes = [...form.querySelectorAll('.retex__personne')].map((ligne) => Object.fromEntries(
    [...ligne.querySelectorAll('input[data-p]')].map((x) => [x.dataset.p, x.value.trim()]),
  )).filter((x) => x.prenom || x.nom || x.role);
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
