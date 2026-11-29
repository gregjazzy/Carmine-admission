-- RETEX entretien : le retour d'expérience des familles après l'entretien ou
-- le test d'admission d'une école (page publique /retex, non indexée).
--
-- Sert à préparer les candidats suivants : questions posées, contenu des
-- épreuves, déroulé. Rangé ici par la fonction netlify/functions/retex.mjs
-- (clé service) ; aucun navigateur n'écrit directement. Seul l'administrateur
-- lit (page /demandes, section « RETEX reçus »).
--
-- À lancer une fois dans l'éditeur SQL de Supabase. Rejouable sans dégât.

create table if not exists carmine_retex (
  id                 uuid primary key default gen_random_uuid(),
  cree_le            timestamptz not null default now(),
  demande_id         uuid references carmine_demandes(id) on delete set null,
  langue             text check (langue in ('fr', 'en')),
  famille            text check (char_length(famille) <= 200),
  ecole              text not null check (char_length(ecole) <= 200),
  classe             text check (char_length(classe) <= 100),
  date_epreuve       date,
  deroule            text check (char_length(deroule) <= 200),
  epreuves           text[] not null default '{}',
  contenu_epreuves   text check (char_length(contenu_epreuves) <= 8000),
  questions_eleve    text check (char_length(questions_eleve) <= 8000),
  questions_parents  text check (char_length(questions_parents) <= 8000),
  difficulte         smallint check (difficulte between 1 and 5),
  resultat           text check (char_length(resultat) <= 100),
  commentaire        text check (char_length(commentaire) <= 4000),
  recit              text check (char_length(recit) <= 12000),
  -- [{prenom, nom, role}] : les personnes rencontrées (jury, directeur, admissions…)
  personnes          jsonb not null default '[]'
);

-- Rejouable sur une table créée avant la colonne personnes.
alter table carmine_retex add column if not exists personnes jsonb not null default '[]';
alter table carmine_retex add column if not exists recit text check (char_length(recit) <= 12000);

create index if not exists carmine_retex_ecole on carmine_retex (ecole);

alter table carmine_retex enable row level security;

revoke all on carmine_retex from anon;
grant select, update, delete on carmine_retex to authenticated;

drop policy if exists "admin lit les retex" on carmine_retex;
create policy "admin lit les retex" on carmine_retex
  for select using (carmine_is_admin());

drop policy if exists "admin corrige les retex" on carmine_retex;
create policy "admin corrige les retex" on carmine_retex
  for update using (carmine_is_admin()) with check (carmine_is_admin());

drop policy if exists "admin efface les retex" on carmine_retex;
create policy "admin efface les retex" on carmine_retex
  for delete using (carmine_is_admin());

-- État « RETEX entretien envoyé » dans le tableau des demandes.
alter table carmine_demandes drop constraint if exists carmine_demandes_statut_check;
alter table carmine_demandes add constraint carmine_demandes_statut_check check (statut in (
  'À répondre', 'Sans réponse de Greg', 'En cours', 'Appel fixé',
  'Proposition envoyée', 'Cours fixé', 'Client', 'RETEX entretien envoyé',
  'Prestation terminée', 'Perdu', 'Hors offre'));

-- Fiche de synthèse par école, rédigée par Claude à partir de tous les RETEX
-- de l'école (fonction Edge fiche-ecole-retex). Refaite quand un RETEX arrive.
create table if not exists carmine_retex_fiches (
  ecole_code     text primary key,
  ecole          text not null,
  contenu        text,
  pistes_articles text,
  nb_retex       int not null default 0,
  dernier_retex  timestamptz,
  maj            timestamptz not null default now(),
  modele         text
);
alter table carmine_retex_fiches enable row level security;
revoke all on carmine_retex_fiches from anon;
grant select, delete on carmine_retex_fiches to authenticated;
drop policy if exists "admin lit les fiches retex" on carmine_retex_fiches;
create policy "admin lit les fiches retex" on carmine_retex_fiches for select using (carmine_is_admin());
drop policy if exists "admin efface les fiches retex" on carmine_retex_fiches;
create policy "admin efface les fiches retex" on carmine_retex_fiches for delete using (carmine_is_admin());
