#!/usr/bin/env node
/**
 * Compare les RFC du compilateur (`typr/rfcs/`) au registre du site
 * (`rfcs/applied.json`) et dit, pour chacune, ce que la documentation doit en
 * faire. Ne modifie rien : c'est l'entrée de la skill `sync-rfcs`.
 *
 * États possibles :
 *   - new         éligible, jamais appliquée au site
 *   - changed     éligible, le fichier a changé depuis son application
 *   - up-to-date  appliquée, inchangée
 *   - pending     pas encore éligible (brouillon, pas de version, ou version
 *                 plus récente que le compilateur disponible)
 *   - superseded  remplacée, alors qu'elle figure au registre : à relire
 *   - orphan      au registre, mais plus aucun fichier RFC de ce slug
 *
 * Éligible = statut ni `draft` ni `superseded`, et `Implemented in:` porte une
 * version (`0.8.0` ou `v0.8.0`) inférieure ou égale à celle de `typr --version`.
 * Le CI du site compile chaque bloc ```typr avec le vrai binaire : documenter
 * une RFC que ce binaire n'implémente pas casserait le build.
 *
 * Usage :
 *   node scripts/rfc-status.mjs [--rfcs <dossier>] [--typr <binaire>] [--json]
 *     --rfcs   dossier des RFC (défaut : $TYPR_RFCS, sinon ../typr/rfcs)
 *     --typr   binaire typr (défaut : $TYPR_BIN, sinon « typr »)
 *     --json   sortie machine
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REGISTRY = join(ROOT, 'rfcs', 'applied.json');

function parseArgs(argv) {
  const opts = {
    rfcs: process.env.TYPR_RFCS || resolve(ROOT, '..', 'typr', 'rfcs'),
    typr: process.env.TYPR_BIN || 'typr',
    json: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--rfcs') opts.rfcs = resolve(argv[++i]);
    else if (a === '--typr') opts.typr = argv[++i];
    else if (a === '--json') opts.json = true;
    else {
      console.error(`Option inconnue : ${a}`);
      process.exit(2);
    }
  }
  return opts;
}

const SEMVER = /^v?(\d+)\.(\d+)\.(\d+)\b/;

function parseVersion(text) {
  const m = SEMVER.exec((text || '').trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

function cmpVersion(a, b) {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

function compilerVersion(bin) {
  try {
    const out = execFileSync(bin, ['--version'], { encoding: 'utf8' });
    const m = /(\d+\.\d+\.\d+)/.exec(out);
    return m ? parseVersion(m[1]) : null;
  } catch {
    return null;
  }
}

function header(text, field) {
  const re = new RegExp(`^- \\*\\*${field}:\\*\\*\\s*(.*)$`, 'm');
  const m = re.exec(text);
  return m ? m[1].replace(/<!--.*?-->/g, '').trim() : '';
}

function readRfcs(dir) {
  return readdirSync(dir)
    .filter((f) => /^\d{4}-.+\.md$/.test(f) && f !== '0000-template.md')
    .sort()
    .map((file) => {
      const text = readFileSync(join(dir, file), 'utf8');
      const title = (/^# (.+)$/m.exec(text) || [])[1] || '';
      return {
        file,
        slug: file.replace(/^\d{4}-/, '').replace(/\.md$/, ''),
        title: title.trim(),
        status: header(text, 'Status'),
        implemented_in: header(text, 'Implemented in'),
        source_hash: 'sha256:' + createHash('sha256').update(text).digest('hex'),
      };
    });
}

function classify(rfc, entry, compiler) {
  const status = rfc.status.toLowerCase();
  if (status.startsWith('superseded')) {
    return entry ? ['superseded', 'remplacée : retirer ou corriger ce que le site en dit'] : ['pending', 'remplacée'];
  }
  if (status.startsWith('draft')) return ['pending', 'brouillon'];
  const version = parseVersion(rfc.implemented_in);
  if (!version) return ['pending', `pas de version publiée (« ${rfc.implemented_in || '—'} »)`];
  if (!compiler) return ['pending', 'version du compilateur inconnue (typr --version a échoué)'];
  if (cmpVersion(version, compiler) > 0) {
    return ['pending', `implémentée en ${version.join('.')}, compilateur en ${compiler.join('.')}`];
  }
  if (!entry) return ['new', `implémentée en ${version.join('.')}`];
  if (entry.source_hash !== rfc.source_hash) return ['changed', 'le fichier a changé depuis son application'];
  return ['up-to-date', `appliquée le ${entry.applied}`];
}

const opts = parseArgs(process.argv.slice(2));
if (!existsSync(opts.rfcs)) {
  console.error(
    `Dossier des RFC introuvable : ${opts.rfcs}\n` +
      `  Clone we-data-ch/typr à côté du site, ou passe le dossier avec --rfcs / TYPR_RFCS.`,
  );
  process.exit(2);
}

const registry = JSON.parse(readFileSync(REGISTRY, 'utf8'));
const bySlug = new Map(registry.rfcs.map((e) => [e.slug, e]));
const compiler = compilerVersion(opts.typr);
const rfcs = readRfcs(opts.rfcs);

const rows = rfcs.map((rfc) => {
  const [state, reason] = classify(rfc, bySlug.get(rfc.slug), compiler);
  return { ...rfc, state, reason };
});
const known = new Set(rfcs.map((r) => r.slug));
for (const entry of registry.rfcs) {
  if (!known.has(entry.slug)) {
    rows.push({ ...entry, file: null, state: 'orphan', reason: 'plus de fichier RFC pour ce slug' });
  }
}

if (opts.json) {
  console.log(
    JSON.stringify({ rfcs_dir: opts.rfcs, compiler: compiler && compiler.join('.'), rfcs: rows }, null, 2),
  );
} else {
  const ORDER = ['new', 'changed', 'superseded', 'orphan', 'up-to-date', 'pending'];
  console.log(`RFC : ${opts.rfcs}`);
  console.log(`Compilateur : ${compiler ? compiler.join('.') : 'introuvable'}\n`);
  for (const state of ORDER) {
    const group = rows.filter((r) => r.state === state);
    if (!group.length) continue;
    console.log(`${state} (${group.length})`);
    for (const r of group) console.log(`  ${r.slug.padEnd(44)} ${r.reason}`);
    console.log('');
  }
  const todo = rows.filter((r) => ['new', 'changed', 'superseded', 'orphan'].includes(r.state)).length;
  console.log(todo ? `${todo} RFC à traiter.` : 'Le site est à jour avec les RFC éligibles.');
}
