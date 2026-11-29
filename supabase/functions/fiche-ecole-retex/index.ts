/**
 * Fiche de synthèse d'une école à partir des RETEX entretien des familles
 * (tables carmine_retex et carmine_retex_fiches, supabase-retex.sql).
 *
 * Appelée par la page /demandes (session administrateur) avec :
 *   { ecole_code, ecole, retex_ids: [...], articles: [url, ...] }
 * Rend deux textes : la fiche interne (préparer les élèves) et des pistes,
 * générales et anonymes, pour les articles de l'école sur le site.
 *
 * Fichier autonome (pas d'import de _shared) pour pouvoir être collé tel quel
 * dans l'éditeur de fonctions de Supabase.
 */
import Anthropic from 'npm:@anthropic-ai/sdk';
import { createClient } from 'npm:@supabase/supabase-js@2';

const MODELE = 'claude-opus-5-5';
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const CONSIGNE = `Tu rédiges pour Greg Mittelette, fondateur de Carmine Admission, qui prépare des élèves
aux tests et entretiens d'admission des écoles sélectives, deux textes sur UNE école, à partir des
retours d'expérience (RETEX) de familles qu'il a accompagnées. Français direct, tutoiement de Greg,
pas de tirets cadratins, pas de majuscules d'insistance.

RÈGLE ABSOLUE : tu n'écris que ce que les RETEX disent. Rien de ta mémoire, aucun chiffre, aucune date,
aucune règle d'admission qui ne vienne pas d'un RETEX. Quand un seul RETEX dit quelque chose, écris
« une famille » ; quand plusieurs concordent, dis combien. Quand des RETEX se contredisent, dis-le.
Indique la classe visée et l'année quand elles comptent.

Réponds UNIQUEMENT en appelant l'outil rendre_fiche.

fiche : markdown, avec exactement ces sections (omets une section vide) :
## Déroulé type
## Épreuves écrites : ce qui tombe
## Questions posées à l'élève
## Questions posées aux parents
## Personnes rencontrées
(prénom, nom et rôle tels que donnés, en précisant l'année)
## Difficulté et résultats
## Ce qu'il faut travailler avec le prochain élève
(liste concrète, déduite des RETEX)

pistes_articles : markdown. Les articles du site sur cette école sont fournis. Pour chacun de ceux
qu'un RETEX permet d'améliorer : ## suivi de l'adresse de l'article, puis 1 à 4 puces « Ajouter : »
ou « Corriger : » (quand l'article dit autre chose que les RETEX). Strictement général et anonyme :
jamais un nom de famille, d'élève ou de membre du jury, jamais une date précise d'entretien, jamais
un détail qui permettrait de reconnaître une famille, jamais un énoncé recopié mot pour mot. Si
aucun article n'est à améliorer, écris « Rien à ajouter aux articles pour l'instant. »`;

const OUTIL = {
  name: 'rendre_fiche',
  description: 'Rend la fiche interne de l’école et les pistes pour ses articles.',
  input_schema: {
    type: 'object',
    properties: { fiche: { type: 'string' }, pistes_articles: { type: 'string' } },
    required: ['fiche', 'pistes_articles'],
  },
};

const sansHtml = (html: string) => html
  .replace(/<(script|style|nav|header|footer)[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, '’').replace(/&quot;/g, '"')
  .replace(/\s+/g, ' ').trim();

function decrire(r: Record<string, unknown>, i: number): string {
  const personnes = (r.personnes as { prenom?: string; nom?: string; role?: string }[] || [])
    .map((p) => [[p.prenom, p.nom].filter(Boolean).join(' '), p.role].filter(Boolean).join(', ')).join(' ; ');
  return [
    `### RETEX ${i + 1}`,
    `Reçu le ${String(r.cree_le).slice(0, 10)} · école saisie : ${r.ecole} · classe visée : ${r.classe ?? '?'} · date de l'épreuve : ${r.date_epreuve ?? '?'} · déroulé : ${r.deroule ?? '?'}`,
    `Épreuves cochées : ${(r.epreuves as string[] || []).join(', ') || '?'} · difficulté : ${r.difficulte ?? '?'}/5 · résultat : ${r.resultat ?? '?'}`,
    r.recit ? `Récit : ${r.recit}` : '',
    r.contenu_epreuves ? `Épreuves écrites : ${r.contenu_epreuves}` : '',
    r.questions_eleve ? `Questions à l'élève : ${r.questions_eleve}` : '',
    r.questions_parents ? `Questions aux parents : ${r.questions_parents}` : '',
    personnes ? `Personnes rencontrées : ${personnes}` : '',
    r.commentaire ? `Autre : ${r.commentaire}` : '',
  ].filter(Boolean).join('\n');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const cle = Deno.env.get('ANTHROPIC_API_KEY');
    if (!cle) return json({ error: 'ANTHROPIC_API_KEY absente des secrets.' }, 500);
    const autorisation = req.headers.get('Authorization');
    if (!autorisation) return json({ error: 'Authentification requise.' }, 401);
    const url = Deno.env.get('SUPABASE_URL')!;
    const appelant = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: autorisation } } });
    const { data: { user } } = await appelant.auth.getUser();
    if (!user) return json({ error: 'Session invalide.' }, 401);
    const { data: profil } = await appelant.from('carmine_profiles').select('role').eq('id', user.id).single();
    if (profil?.role !== 'admin') return json({ error: 'Réservé à l’administration.' }, 403);
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    const corps = await req.json();
    const code = String(corps.ecole_code ?? '').slice(0, 120);
    const ecole = String(corps.ecole ?? '').slice(0, 200);
    const ids = (Array.isArray(corps.retex_ids) ? corps.retex_ids : []).filter((x: unknown) => /^[0-9a-f-]{36}$/.test(String(x))).slice(0, 200);
    if (!code || !ecole || !ids.length) return json({ error: 'ecole_code, ecole et retex_ids requis.' }, 400);

    const { data: retex, error } = await admin.from('carmine_retex').select('*').in('id', ids).order('cree_le');
    if (error) return json({ error: error.message }, 500);
    if (!retex?.length) return json({ error: 'Aucun RETEX trouvé.' }, 404);

    // Articles publiés de l'école (adresses fournies par la page, limitées au site).
    const adresses = (Array.isArray(corps.articles) ? corps.articles : [])
      .map(String).filter((a: string) => a.startsWith('https://carmine-admission.com/blog/')).slice(0, 6);
    const articles = await Promise.all(adresses.map(async (a: string) => {
      try {
        const r = await fetch(a);
        return r.ok ? `### ${a}\n${sansHtml(await r.text()).slice(0, 7000)}` : '';
      } catch { return ''; }
    }));

    const anthropic = new Anthropic({ apiKey: cle });
    const message = await anthropic.messages.create({
      model: MODELE,
      max_tokens: 8000,
      system: CONSIGNE,
      tools: [OUTIL],
      tool_choice: { type: 'auto' },
      messages: [{
        role: 'user',
        content: `# École : ${ecole}\n\n## Les RETEX (${retex.length})\n\n${retex.map(decrire).join('\n\n')}\n\n## Articles du site sur cette école\n\n${articles.filter(Boolean).join('\n\n') || 'Aucun article fourni.'}\n\nAppelle rendre_fiche.`,
      }],
    });
    const outil = message.content.find((b) => b.type === 'tool_use') as { input?: { fiche?: string; pistes_articles?: string } } | undefined;
    if (!outil?.input?.fiche) return json({ error: 'Réponse inattendue du modèle, relancer.' }, 502);

    const ligne = {
      ecole_code: code, ecole,
      contenu: outil.input.fiche.trim(),
      pistes_articles: (outil.input.pistes_articles ?? '').trim(),
      nb_retex: retex.length,
      dernier_retex: retex[retex.length - 1].cree_le,
      maj: new Date().toISOString(),
      modele: message.model,
    };
    const { data, error: e2 } = await admin.from('carmine_retex_fiches').upsert(ligne, { onConflict: 'ecole_code' }).select().single();
    if (e2) return json({ error: e2.message }, 500);
    return json({ fiche: data });
  } catch (e) {
    console.error(e);
    return json({ error: (e instanceof Error ? e.message : String(e)).slice(0, 300) }, 500);
  }
});
