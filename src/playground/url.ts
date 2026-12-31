// Contrat d'URL avec le playground.
//
// L'autorité sur le format est `src/lib/share.ts` du dépôt
// we-data-ch/typr-playground.github.io (résumé dans son INTEGRATION.md) : la
// documentation ne partage aucun code avec le playground, elle se contente de
// produire des liens conformes. Toute évolution du format se fait donc là-bas
// d'abord, ici ensuite.

export const PLAYGROUND_URL =
  'https://we-data-ch.github.io/typr-playground.github.io/';

/** Au-delà, les navigateurs et les proxies commencent à tronquer l'URL. */
export const MAX_URL_CODE_LENGTH = 8000;

export type PlaygroundTheme = 'light' | 'dark';

export interface PlaygroundLinkOptions {
  /** Compile et exécute dès que le compilateur et WebR sont prêts (`?run=1`). */
  autorun?: boolean;
  /** Ouvre le playground dans le thème de la page (`?theme=`), sans écraser
   *  la préférence enregistrée du visiteur. */
  theme?: PlaygroundTheme;
  /** Ouvre l'onglet Graph plutôt qu'Output (`?view=graph`), spec
   *  visualization_graph_v2.md §11 "Documentation (G)". */
  view?: 'graph';
  /** Bloc affiché à l'ouverture du graphe (`?focus=<BlockKey>`). Ignoré sans
   *  `view: 'graph'`. */
  focus?: string;
}

/**
 * base64url : le base64 standard dont les `+` et `/` deviennent `-` et `_`,
 * sans padding. Ce n'est pas une coquetterie — `URLSearchParams` transforme les
 * `+` en espaces, un base64 standard se retrouverait corrompu au décodage.
 */
export function encodeCode(code: string): string {
  const bytes = new TextEncoder().encode(code);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/**
 * `null` quand le bloc est trop long pour tenir dans une URL : l'appelant
 * n'affiche alors pas de bouton, plutôt que d'ouvrir un playground avec un
 * code tronqué. (Le plus long bloc du site fait aujourd'hui ~460 caractères,
 * la garde est là pour la page qui ne l'est pas encore.)
 */
export function buildPlaygroundUrl(
  code: string,
  options: PlaygroundLinkOptions = {},
): string | null {
  const encoded = encodeCode(code);
  if (encoded.length > MAX_URL_CODE_LENGTH) {
    return null;
  }

  const url = new URL(PLAYGROUND_URL);
  url.searchParams.set('code', encoded);
  if (options.autorun) {
    url.searchParams.set('run', '1');
  }
  if (options.theme) {
    url.searchParams.set('theme', options.theme);
  }
  if (options.view) {
    url.searchParams.set('view', options.view);
    if (options.focus) {
      url.searchParams.set('focus', options.focus);
    }
  }

  return url.toString();
}

export interface ExampleLinkOptions {
  /** `false` charge l'exemple sans le compiler ni l'exécuter (`+noautorun`). */
  autorun?: boolean;
}

/** Ids kebab-case, comme le manifeste de la galerie : un id hors ensemble
 *  casserait le fragment (`#`, `&`, `=`, `+` y sont significatifs) ou le fetch
 *  `src/<id>.typr` côté playground. Échouer au build vaut mieux qu'émettre
 *  un lien « Unknown example » silencieux. */
const EXAMPLE_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * Lien fragment vers un exemple publié de la galerie (protocole du handoff
 * LOCAL/Playground-Links-Handoff.md §1) : `#example=<id>` suffit, le code ne
 * voyage pas dans l'URL. Le playground va chercher le manifeste et le
 * snippet sur raw.githubusercontent ; c'est la forme canonique des cartes de
 * la galerie et des sections « Try these examples » des guides.
 *
 * L'autorun est activé par défaut côté playground ; `autorun: false` émet le
 * drapeau `+noautorun` et le code est chargé sans être exécuté.
 */
export function buildExampleLink(
  id: string,
  options: ExampleLinkOptions = {},
): string {
  if (!EXAMPLE_ID.test(id)) {
    throw new Error(
      `buildExampleLink: id ${JSON.stringify(id)} is not kebab-case (see static/examples/manifest.json)`,
    );
  }
  const flag = options.autorun === false ? '+noautorun' : '';
  return `${PLAYGROUND_URL}#example=${id}${flag}`;
}
