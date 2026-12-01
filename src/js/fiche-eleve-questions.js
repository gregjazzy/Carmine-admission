/**
 * Fiche de présentation de l'élève (diagnostic) : la liste des questions.
 * Partagée par la page /fiche-eleve (src/js/fiche-eleve.js), la fonction
 * netlify/functions/fiche-eleve.mjs (qui ne garde que ces clés) et la page
 * Demandes du portail (qui affiche les réponses dans le même ordre).
 *
 * Trois sortes d'éléments :
 *  - champs  : réponses courtes, une ligne chacune ;
 *  - texte   : réponse libre, la case grandit avec le texte ;
 *  - tableau : lignes à remplir, l'élève peut en ajouter.
 * Formulations neutres (fille ou garçon), au tutoiement.
 */
export const SECTIONS = [
  {
    titre: 'Toi, en bref',
    elements: [
      { type: 'champs', champs: [
        ['lycee', 'Lycée'],
        ['classe', 'Classe'],
        ['options', 'Options en seconde'],
        ['specialites', 'Spécialités envisagées pour la première'],
        ['anglais', 'Certificats d\'anglais (lequel, niveau, date)'],
      ] },
      { type: 'texte', cle: 'matieres', libelle: 'Les matières que tu préfères, et celles qui te coûtent le plus. Pourquoi ?' },
      { type: 'texte', cle: 'hesitation', libelle: 'Pour les spécialités de première : ce qui te fait hésiter, s\'il y a une hésitation.' },
    ],
  },
  {
    titre: 'Ton projet principal',
    aide: 'Le projet qui compte le plus pour toi, terminé ou en cours.',
    elements: [
      { type: 'champs', champs: [
        ['projet_nom', 'Nom du projet'],
        ['projet_depuis', 'Depuis quand'],
        ['projet_heures', 'Heures par semaine'],
        ['projet_avec', 'Seul·e ou avec qui'],
        ['projet_lien', 'Lien vers le projet, une vidéo ou des photos'],
      ] },
      { type: 'texte', cle: 'projet_probleme', libelle: 'Le problème qu\'il résout, et comment tu l\'as découvert.' },
      { type: 'texte', cle: 'projet_construit', libelle: 'Ce que tu as construit, concrètement : outils, langage, matériel.' },
      { type: 'texte', cle: 'projet_teste', libelle: 'Qui l\'a testé ou utilisé, et ce qui s\'est passé.' },
      { type: 'texte', cle: 'projet_aide', libelle: 'Ce que tu as fait par toi-même, et ce qui a été fait avec de l\'aide (de qui ?).' },
      { type: 'texte', cle: 'projet_echec', libelle: 'Ce qui n\'a pas marché, et ce que tu as changé.' },
      { type: 'texte', cle: 'projet_suite', libelle: 'Où tu veux l\'emmener, et ce qui te manque pour y arriver.' },
    ],
  },
  {
    titre: 'Tes autres projets',
    aide: 'Tous tes autres projets, en cours, terminés ou abandonnés : code, robotique, sciences, création, associatif, autre.',
    elements: [
      { type: 'tableau', cle: 'autres_projets', ajouter: 'Ajouter un projet', colonnes: [
        ['projet', 'Projet'], ['etat', 'Où il en est'], ['temps', 'Depuis quand, heures par semaine'], ['avec', 'Seul·e ou avec qui'], ['lien', 'Lien'],
      ] },
      { type: 'texte', cle: 'abandon', libelle: 'Si tu as abandonné un projet : pourquoi l\'as-tu arrêté ?' },
    ],
  },
  {
    titre: 'En dehors du lycée',
    elements: [
      { type: 'tableau', cle: 'activites', libelle: 'Tes activités régulières : sport, musique, clubs, bénévolat…', ajouter: 'Ajouter une activité', colonnes: [
        ['activite', 'Activité'], ['depuis', 'Depuis quand'], ['heures', 'Heures par semaine'], ['niveau', 'Niveau ou résultats'],
      ] },
      { type: 'tableau', cle: 'concours', libelle: 'Les concours, prix et compétitions auxquels tu as participé.', ajouter: 'Ajouter un concours', colonnes: [
        ['concours', 'Concours ou compétition'], ['annee', 'Année'], ['resultat', 'Résultat'],
      ] },
      { type: 'texte', cle: 'responsabilites', libelle: 'Tes responsabilités : délégué·e, capitaine, encadrement d\'autres élèves, organisation d\'un événement…' },
      { type: 'texte', cle: 'etranger', libelle: 'Tes séjours, stages ou cours suivis à l\'étranger.' },
    ],
  },
  {
    titre: 'Ce que tu apprends par toi-même',
    elements: [
      { type: 'texte', cle: 'apprend', libelle: 'Ce que tu apprends en dehors des cours : un langage, un domaine des maths ou des sciences, un logiciel. Comment (livres, cours en ligne, vidéos, tutoriels) ?' },
      { type: 'texte', cle: 'marque', libelle: 'Un livre, une vidéo, un article ou une rencontre qui a compté pour toi récemment, et pourquoi.' },
    ],
  },
  {
    titre: 'Tes objectifs',
    elements: [
      { type: 'tableau', cle: 'ecoles', libelle: 'Les écoles ou universités qui t\'attirent.', ajouter: 'Ajouter une école', colonnes: [
        ['ecole', 'École ou université'], ['sait', 'Ce que tu en sais'], ['attire', 'Ce qui t\'attire vraiment'],
      ] },
      { type: 'texte', cle: 'apres', libelle: 'Ce que tu aimerais faire après tes études, même si c\'est encore flou.' },
      { type: 'texte', cle: 'doutes', libelle: 'Ce qui te fait le plus douter, ou te fait peur, dans ce projet.' },
    ],
  },
  {
    titre: 'Ta façon de travailler',
    elements: [
      { type: 'champs', champs: [
        ['travail_semaine', 'Temps de travail par jour en semaine, hors cours'],
        ['travail_weekend', 'Temps de travail le week-end'],
        ['travail_aide', 'Aide ou cours particuliers (dans quelles matières)'],
      ] },
      { type: 'texte', cle: 'methode', libelle: 'Ce qui marche bien dans ta façon de travailler, et ce que tu voudrais améliorer.' },
    ],
  },
  {
    titre: 'Pour finir',
    elements: [
      { type: 'texte', cle: 'a_savoir', libelle: 'Une chose que tu aimerais que je sache sur toi, et qui ne rentre dans aucune case.' },
      { type: 'texte', cle: 'question', libelle: 'Une question que tu aimerais me poser.' },
    ],
  },
];

/** Toutes les clés de réponses simples (champs et textes). */
export const CLES_SIMPLES = SECTIONS.flatMap((s) => s.elements.flatMap((e) => (
  e.type === 'champs' ? e.champs.map(([k]) => k) : e.type === 'texte' ? [e.cle] : [])));

/** Les tableaux : { cle: [clés des colonnes] }. */
export const TABLEAUX = Object.fromEntries(SECTIONS.flatMap((s) => s.elements
  .filter((e) => e.type === 'tableau').map((e) => [e.cle, e.colonnes.map(([k]) => k)])));
