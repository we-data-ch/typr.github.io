#!/usr/bin/env node
/**
 * Valide `static/examples/manifest.json` — la galerie, le playground et la CI
 * consomment ce manifeste ; une erreur silencieuse ici casse trois
 * consommateurs à la fois.
 *
 * Contrôles :
 *   - schéma : champs requis, types, ensembles fermés (catégories, interop,
 *     difficulté), typr_version en semver nu ;
 *   - ids kebab-case et uniques ;
 *   - existence de chaque fichier référencé : src/<id>.typr, card_image
 *     (sous static/, convention img/gallery/<id>.svg), source_doc (sous
 *     docs/) ;
 *   - entrées projet (type: "project", protocole LOCAL/GALLERY.md §3b) :
 *     `files` (1 à 50 chemins relatifs, aucun `..`, tous présents sous
 *     src/<id>/), `open` facultatif mais doit figurer dans `files` ;
 *   - liens playground : chaque guide source porte le lien #example= exact
 *     que la carte émet, et aucun lien #example= de la doc ne désigne un id
 *     absent du manifeste ou avec le mauvais drapeau d'autorun ;
 *   - aucun fichier orphelin dans src/ (un .typr sans entrée de manifeste
 *     serait un exemple que plus personne ne voit).
 *
 * Messages d'erreur préfixés [FAIL] et actionnables (format demandé par la
 * spec W2 : `[FAIL] id "foo" has category "misc", allowed: [list]`).
 *
 * Usage :
 *   node scripts/validate-manifest.mjs [options]
 *   --root <dir>          racine de test (défaut : racine du dépôt) ; doit
 *                         contenir static/examples, static/ et docs/
 *   --typr-version <ver>  version du compilateur oracle : chaque entrée
 *                         dont typr_version diffère reçoit un
 *                         avertissement (jamais un échec — préavis, pas
 *                         garde-fou, même philosophie que
 *                         examples-develop.yml)
 *   --list                lister les entrées sans valider
 *
 * Sortie : 0 si tout passe, 1 si au moins un échec, 2 si le script
 * lui-même ne peut pas s'exécuter (manifeste illisible, par exemple).
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT_DEFAULT = path.resolve(import.meta.dirname, '..');

/** Ensembles fermés, détenus par la spec (LOCAL/Agent Spec — Website
 *  Gallery.md §2.3). La difficulté n'y est pas contrainte : le site la fixe
 *  ici à beginner|intermediate|advanced, que les badges de la galerie
 *  dérivent du manifeste. */
const CATEGORIES = [
  'get-started',
  'packages-tests',
  'apps',
  'data-pipelines',
  'coming-from-r',
  'language-tour',
];
const INTEROP = ['pure-typr', 'typed-boundary'];
const DIFFICULTY = ['beginner', 'intermediate', 'advanced'];
const REQUIRED = [
  'id',
  'title',
  'description',
  'category',
  'interop',
  'difficulty',
  'typr_version',
  'verified',
  'card_image',
  'source_doc',
];
// expected_output is required unless the entry is check-only (autorun: false
// without expected_failure). See the per-entry check below.
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SEMVER = /^\d+\.\d+\.\d+$/;

/** Fichiers Markdown de la doc, du blog et des pages : là où un lien
 *  fragment peut apparaître. Un dossier absent n'est pas une erreur (un
 *  --root de test peut ne pas les avoir tous). */
function* walkMarkdown(dir) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walkMarkdown(full);
    else if (/\.(md|mdx)$/.test(entry.name)) yield full;
  }
}

const IN_CI = Boolean(process.env.GITHUB_ACTIONS);
const RED = IN_CI || process.stdout.isTTY ? '\u001b[31m' : '';
const GREEN = IN_CI || process.stdout.isTTY ? '\u001b[32m' : '';
const RESET = RED ? '\u001b[0m' : '';

const HELP = `Usage: node scripts/validate-manifest.mjs [options]

  --root <dir>          racine contenant static/examples, static/ et docs/
                        (défaut : racine du dépôt, utile pour les fixtures de test)
  --typr-version <ver>  version du compilateur oracle ; avertit (sans
                        échouer) pour chaque entrée dont typr_version diffère
  --list                lister les entrées sans valider
  -h, --help            cette aide
`;

// --- arguments ---------------------------------------------------------------

function failUsage(message) {
  process.stderr.write(`${message}\n\n${HELP}`);
  process.exit(2);
}

function parseArgs(argv) {
  const opts = {root: ROOT_DEFAULT, list: false, typrVersion: null};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = () => {
      const v = argv[++i];
      if (v === undefined) failUsage(`l'option ${arg} attend une valeur`);
      return v;
    };
    switch (arg) {
      case '--root': opts.root = path.resolve(value()); break;
      case '--typr-version': opts.typrVersion = value(); break;
      case '--list': opts.list = true; break;
      case '-h':
      case '--help':
        process.stdout.write(HELP);
        process.exit(0);
        break;
      default:
        failUsage(`option inconnue : ${arg}`);
    }
  }
  return opts;
}

// --- validation --------------------------------------------------------------

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const examplesDir = path.join(opts.root, 'static', 'examples');
  const staticDir = path.join(opts.root, 'static');
  const docsDir = path.join(opts.root, 'docs');
  const manifestPath = path.join(examplesDir, 'manifest.json');
  const srcDir = path.join(examplesDir, 'src');

  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (err) {
    process.stderr.write(
      `${RED}[FAIL]${RESET} manifest.json: illisible ou JSON invalide (${err.message})\n`,
    );
    process.exit(2);
  }

  if (!Array.isArray(manifest) || manifest.length === 0) {
    process.stdout.write(
      `${RED}[FAIL]${RESET} manifest.json: doit être un tableau JSON non vide\n`,
    );
    process.exit(1);
  }

  if (opts.list) {
    for (const entry of manifest) {
      process.stdout.write(`${entry.id ?? '?'}  ${entry.title ?? ''}\n`);
    }
    process.exit(0);
  }

  const errors = [];
  const seen = new Map();
  manifest.forEach((entry, index) => {
    const label = entry.id ? `id "${entry.id}"` : `entry ${index + 1} (no id)`;

    if (typeof entry !== 'object' || entry === null) {
      errors.push(`${label}: l'entrée doit être un objet`);
      return;
    }

    const missing = REQUIRED.filter(
      (field) => entry[field] === undefined || entry[field] === null,
    );
    if (missing.length > 0) {
      errors.push(`${label}: missing required field(s): ${missing.join(', ')}`);
    }

    if (entry.id !== undefined) {
      if (typeof entry.id !== 'string' || !KEBAB.test(entry.id)) {
        errors.push(`${label}: id must be kebab-case (a-z, 0-9, hyphens)`);
      }
      if (seen.has(entry.id)) {
        errors.push(
          `${label}: duplicate id (also entry ${seen.get(entry.id) + 1})`,
        );
      } else {
        seen.set(entry.id, index);
      }
    }

    for (const field of ['title', 'description', 'expected_output']) {
      const value = entry[field];
      if (
        value !== undefined &&
        (typeof value !== 'string' || value.trim() === '')
      ) {
        errors.push(`${label}: "${field}" must be a non-empty string`);
      }
    }

    const closedSet = (field, allowed) => {
      const value = entry[field];
      if (
        value !== undefined &&
        (typeof value !== 'string' || !allowed.includes(value))
      ) {
        errors.push(
          `${label}: ${field} ${JSON.stringify(value)} is not allowed. Allowed: [${allowed.join(', ')}]`,
        );
      }
    };
    closedSet('category', CATEGORIES);
    closedSet('interop', INTEROP);
    closedSet('difficulty', DIFFICULTY);

    if (
      entry.typr_version !== undefined &&
      (typeof entry.typr_version !== 'string' || !SEMVER.test(entry.typr_version))
    ) {
      errors.push(
        `${label}: typr_version ${JSON.stringify(entry.typr_version)} must be plain semver (e.g. "0.7.0")`,
      );
    }

    for (const field of ['verified', 'expected_failure', 'autorun']) {
      const value = entry[field];
      if (value !== undefined && typeof value !== 'boolean') {
        errors.push(`${label}: "${field}" must be a boolean`);
      }
    }

    // expected_output is required for autorun examples (the thumbnail and
    // the playground compare against it). Check-only examples (autorun:
    // false, no expected_failure) may omit it; the thumbnail then shows a
    // "type check verified" banner instead of program output.
    const isCheckOnly = entry.autorun === false && entry.expected_failure !== true;
    if (!isCheckOnly && (entry.expected_output === undefined || entry.expected_output === null)) {
      errors.push(`${label}: expected_output is required (autorun example)`);
    }

    const isProject = entry.type === 'project';
    if (entry.type !== undefined && !isProject) {
      errors.push(
        `${label}: type ${JSON.stringify(entry.type)} is not allowed. Allowed: absent (single file) or "project"`,
      );
    }

    if (entry.id !== undefined && KEBAB.test(entry.id)) {
      if (isProject) {
        // Entrée projet (GALLERY.md §3b) : les fichiers vivent sous
        // src/<id>/<chemin> et sont fetchés un par un, jamais archivés.
        const files = entry.files;
        if (
          !Array.isArray(files) ||
          files.length < 1 ||
          files.length > 50 ||
          !files.every((f) => typeof f === 'string' && f.length > 0)
        ) {
          errors.push(
            `${label}: "files" must be an array of 1 to 50 non-empty path strings (project example)`,
          );
        } else {
          for (const rel of files) {
            const normalized = rel.replaceAll('\\', '/');
            if (
              normalized.startsWith('/') ||
              normalized.split('/').includes('..')
            ) {
              errors.push(
                `${label}: file path ${JSON.stringify(rel)} escapes the example folder`,
              );
              continue;
            }
            if (!fs.existsSync(path.join(srcDir, entry.id, normalized))) {
              errors.push(
                `${label}: file "${normalized}" not found at static/examples/src/${entry.id}/${normalized}`,
              );
            }
          }
          if (
            entry.open !== undefined &&
            !files.includes(entry.open.replaceAll('\\', '/'))
          ) {
            errors.push(
              `${label}: "open" ${JSON.stringify(entry.open)} is not listed in "files"`,
            );
          }
        }
      } else {
        const snippet = path.join(srcDir, `${entry.id}.typr`);
        if (!fs.existsSync(snippet)) {
          errors.push(
            `${label}: snippet not found at static/examples/src/${entry.id}.typr`,
          );
        }
      }

      const expectedImage = `img/gallery/${entry.id}.svg`;
      if (entry.card_image !== undefined && entry.card_image !== expectedImage) {
        errors.push(
          `${label}: card_image must be "${expectedImage}" (convention), got ${JSON.stringify(entry.card_image)}`,
        );
      }
      if (
        entry.card_image !== undefined &&
        !fs.existsSync(path.join(staticDir, entry.card_image))
      ) {
        errors.push(
          `${label}: card_image "${entry.card_image}" does not exist under static/`,
        );
      }
    }

    if (entry.source_doc !== undefined) {
      const doc = path.join(docsDir, entry.source_doc);
      if (!fs.existsSync(doc)) {
        errors.push(
          `${label}: source_doc "${entry.source_doc}" not found under docs/`,
        );
      } else if (entry.id !== undefined && KEBAB.test(entry.id)) {
        // Le guide source doit porter le lien fragment exact que la carte
        // émet : même id, même drapeau d'autorun (sections « Try these
        // examples »). Un lien absent ou différent serait une carte qui ment
        // sur son propre guide.
        const flag = entry.autorun === false ? '+noautorun' : '';
        const expectedLink = `#example=${entry.id}${flag}`;
        if (!fs.readFileSync(doc, 'utf8').includes(expectedLink)) {
          errors.push(
            `${label}: source_doc "${entry.source_doc}" lacks the playground link "${expectedLink}"`,
          );
        }
      }
    }
  });

  if (fs.existsSync(srcDir)) {
    const orphans = fs
      .readdirSync(srcDir)
      .filter((f) => f.endsWith('.typr'))
      .filter((f) => !manifest.some((e) => e && e.id === f.slice(0, -'.typr'.length)));
    for (const orphan of orphans) {
      errors.push(`src/${orphan}: no manifest entry (orphan snippet)`);
    }
  } else {
    errors.push('src/ directory not found under static/examples/');
  }

  // Réciproque : tout lien `#example=` de la doc (guides, blog, pages) doit
  // désigner une entrée du manifeste, avec le même comportement d'autorun.
  // Un id inconnu produit « Unknown example » dans le playground ; un
  // drapeau faux fait mentir le lien sur ce que la carte affiche.
  const byId = new Map(
    manifest
      .filter((e) => e && typeof e === 'object' && typeof e.id === 'string')
      .map((e) => [e.id, e]),
  );
  const FRAGMENT = /#example=([a-z0-9]+(?:-[a-z0-9]+)*)(\+(?:autorun|noautorun))?/g;
  for (const source of ['docs', 'blog', 'src/pages']) {
    for (const file of walkMarkdown(path.join(opts.root, source))) {
      const rel = path.relative(opts.root, file).replaceAll(path.sep, '/');
      for (const match of fs.readFileSync(file, 'utf8').matchAll(FRAGMENT)) {
        const id = match[1];
        const flag = match[2] ?? '';
        const entry = byId.get(id);
        if (entry === undefined) {
          errors.push(
            `${rel}: "#example=${id}" has no manifest entry (Unknown example in the playground)`,
          );
          continue;
        }
        // `+autorun` explicite est accepté : même comportement que l'absence
        // de drapeau, forme valide du protocole.
        const expected = entry.autorun === false ? '+noautorun' : '';
        if (expected === '' && flag === '+noautorun') {
          errors.push(
            `${rel}: "#example=${id}+noautorun" loads without running, but the manifest autoruns "${id}"`,
          );
        } else if (expected === '+noautorun' && flag !== '+noautorun') {
          errors.push(
            `${rel}: "#example=${id}${flag}" autoruns, but the manifest marks "${id}" as check-only`,
          );
        }
      }
    }
  }

  if (errors.length > 0) {
    for (const error of errors) {
      process.stdout.write(`${RED}[FAIL]${RESET} ${error}\n`);
    }
    process.stdout.write(
      `\n${errors.length} error(s) in manifest.json\n`,
    );
    process.exit(1);
  }

  // Préavis de péremption, jamais un échec : entre deux releases, un
  // exemple vérifié sous 0.7.0 reste légitime ; le signal dit seulement
  // « re-vérifie et mets le champ à jour » (spec W6 : warn, pas fail).
  if (opts.typrVersion) {
    for (const entry of manifest) {
      if (
        entry &&
        typeof entry === 'object' &&
        entry.typr_version !== opts.typrVersion
      ) {
        const line = `manifest: id "${entry.id ?? '?'}" was last verified against typr ${entry.typr_version ?? 'unknown'}; the oracle is ${opts.typrVersion} — re-verify and bump typr_version`;
        if (IN_CI) {
          process.stdout.write(
            `::warning title=typr_version stale::${line.replaceAll('\n', ' ')}\n`,
          );
        } else {
          process.stdout.write(`[WARN] ${line}\n`);
        }
      }
    }
  }

  const verifiedCount = manifest.filter((e) => e.verified === true).length;
  const failureCount = manifest.filter((e) => e.expected_failure === true).length;
  process.stdout.write(
    `${GREEN}[OK]${RESET} manifest.json: ${manifest.length} entries, ${verifiedCount} verified, ${failureCount} expected_failure, no orphans, playground links consistent\n`,
  );
}

main();
