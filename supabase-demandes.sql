-- Demandes reçues par les formulaires de carmine-admission.com et de
-- gregmittelette.com : le tableau de suivi de Greg (page /demandes du portail).
--
-- Chaque envoi du formulaire est rangé ici par le relais d'envoi
-- (netlify/functions/envoi-message.mjs), avec la clé service : aucun
-- navigateur n'écrit dans cette table, seul l'administrateur la lit et la
-- modifie (état, note, retrait du suivi).
--
-- À lancer une fois dans l'éditeur SQL de Supabase. Rejouable sans dégât.

create table if not exists carmine_demandes (
  id          uuid primary key default gen_random_uuid(),
  cree_le     timestamptz not null default now(),
  -- fil Gmail d'origine, pour les demandes reprises de la boîte mail (unique, peut être vide)
  fil_gmail   text unique check (char_length(fil_gmail) <= 40),
  site        text not null default 'Carmine' check (site in ('Carmine', 'Cours')),
  nom         text not null check (char_length(nom) <= 200),
  email       text check (char_length(email) <= 200),
  telephone   text check (char_length(telephone) <= 50),
  objet       text check (char_length(objet) <= 200),
  message     text check (char_length(message) <= 5000),
  visiteur    text check (char_length(visiteur) <= 40),
  entree      text check (char_length(entree) <= 300),
  provenance  text check (char_length(provenance) <= 300),
  statut      text not null default 'À répondre' check (statut in (
                'À répondre', 'Sans réponse de Greg', 'En cours', 'Appel fixé',
                'Proposition envoyée', 'Cours fixé', 'Client', 'Prestation terminée', 'Perdu', 'Hors offre')),
  reponse     text check (char_length(reponse) <= 100),
  note        text check (char_length(note) <= 2000),
  retire      boolean not null default false,
  maj         timestamptz
);

create index if not exists carmine_demandes_cree_le on carmine_demandes (cree_le desc);

alter table carmine_demandes enable row level security;

revoke all on carmine_demandes from anon;
grant select, insert, update, delete on carmine_demandes to authenticated;

drop policy if exists "admin lit les demandes" on carmine_demandes;
create policy "admin lit les demandes" on carmine_demandes
  for select using (carmine_is_admin());

drop policy if exists "admin ajoute des demandes" on carmine_demandes;
create policy "admin ajoute des demandes" on carmine_demandes
  for insert with check (carmine_is_admin());

drop policy if exists "admin suit les demandes" on carmine_demandes;
create policy "admin suit les demandes" on carmine_demandes
  for update using (carmine_is_admin()) with check (carmine_is_admin());

drop policy if exists "admin efface les demandes" on carmine_demandes;
create policy "admin efface les demandes" on carmine_demandes
  for delete using (carmine_is_admin());

-- 29 nov. 2026 : état « Prestation terminée » (client dont l'accompagnement est fini).
alter table carmine_demandes drop constraint if exists carmine_demandes_statut_check;
alter table carmine_demandes add constraint carmine_demandes_statut_check check (statut in (
  'À répondre', 'Sans réponse de Greg', 'En cours', 'Appel fixé',
  'Proposition envoyée', 'Cours fixé', 'Client', 'Prestation terminée', 'Perdu', 'Hors offre'));
