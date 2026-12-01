-- Fiche de présentation de l'élève, remplie avant le diagnostic (page
-- publique /fiche-eleve, non indexée, lien copié depuis la page Demandes).
--
-- Rangée ici par la fonction netlify/functions/fiche-eleve.mjs (clé service) ;
-- aucun navigateur n'écrit directement. Seul l'administrateur lit (page
-- /demandes, sur la ligne de la famille).
--
-- À lancer une fois dans l'éditeur SQL de Supabase. Rejouable sans dégât.

create table if not exists carmine_fiches_eleve (
  id          uuid primary key default gen_random_uuid(),
  cree_le     timestamptz not null default now(),
  demande_id  uuid not null references carmine_demandes(id) on delete cascade,
  prenom      text check (char_length(prenom) <= 60),
  -- { champs: {clé: texte}, tableaux: {clé: [{colonne: texte}]} }
  -- clés : src/js/fiche-eleve-questions.js
  reponses    jsonb not null default '{}'
    check (pg_column_size(reponses) <= 200000)
);

create index if not exists carmine_fiches_eleve_demande on carmine_fiches_eleve (demande_id);

alter table carmine_fiches_eleve enable row level security;

revoke all on carmine_fiches_eleve from anon;
grant select, delete on carmine_fiches_eleve to authenticated;

drop policy if exists "admin lit les fiches eleve" on carmine_fiches_eleve;
create policy "admin lit les fiches eleve" on carmine_fiches_eleve
  for select using (carmine_is_admin());

drop policy if exists "admin efface les fiches eleve" on carmine_fiches_eleve;
create policy "admin efface les fiches eleve" on carmine_fiches_eleve
  for delete using (carmine_is_admin());
