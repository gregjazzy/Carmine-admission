-- Chiffres de Google (Search Console) par page et par jour, pour les deux
-- sites : impressions, clics, position moyenne. Ils alimentent la section
-- « Pages dans Google » de la page Audience.
--
-- Remplie par les fonctions Netlify gsc-quotidien (chaque nuit, les 5 derniers
-- jours) et gsc-historique-background (une fois, l'historique), avec la clé
-- service. Seul l'administrateur lit.
--
-- La clé du compte de service Google n'est jamais dans le dépôt : c'est un
-- fichier JSON déposé par Greg dans le coffre privé Supabase (bucket
-- « ressources », chemin google/search-console.json).
--
-- À lancer une fois dans l'éditeur SQL de Supabase. Rejouable sans dégât.

create table if not exists carmine_gsc (
  jour         date not null,
  page         text not null check (char_length(page) <= 400),
  impressions  integer not null default 0,
  clics        integer not null default 0,
  position     real,
  primary key (jour, page)
);

create index if not exists carmine_gsc_jour on carmine_gsc (jour);

alter table carmine_gsc enable row level security;

revoke all on carmine_gsc from anon;
grant select on carmine_gsc to authenticated;

drop policy if exists "admin lit google" on carmine_gsc;
create policy "admin lit google" on carmine_gsc
  for select using (carmine_is_admin());
