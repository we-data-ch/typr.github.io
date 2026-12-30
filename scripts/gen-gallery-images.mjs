#!/usr/bin/env node
/**
 * Vignettes SVG de la galerie d'exemples (600×400, 3:2).
 *
 * Chaque vignette montre le code réel de static/examples/src/<id>.typr,
 * coloré, plus une bannière de sortie attendue. Elle est *générée* — jamais
 * dessinée à la main — pour rester régénérable quand le thème ou les
 * exemples changent (spec W5).
 *
 * Choix techniques :
 *   - même grammaire générée (syntaxes/typr.tmLanguage.json) et même thème
 *     (github-dark) que les blocs du site (src/syntax/shiki.ts) : la vignette
 *     colore le TypR exactement comme la documentation ;
 *   - SVG plutôt que PNG (amendement de la spec, performance) : plus léger,
 *     net à toute densité, aucune dépendance de rastérisation ;
 *   - grille monospace déterministe en <text>/<tspan>, sans <foreignObject>
 *     (Safari ne le rend pas de façon fiable via <img>).
 *
 * Usage :
 *   node scripts/gen-gallery-images.mjs [options]
 *   --root <dir>     racine (défaut : racine du dépôt)
 *   --only <motif>   ne générer que les ids contenant <motif>
 *   --list           lister les ids sans rien écrire
 */

import fs from 'node:fs';
import path from 'node:path';
import {createHighlighterCoreSync} from 'shiki/core';
import {createJavaScriptRegexEngine} from 'shiki/engine/javascript';
import githubDark from '@shikijs/themes/github-dark';

const ROOT_DEFAULT = path.resolve(import.meta.dirname, '..');

/** Palette reprise de github-dark : les vignettes sont autoportantes, sans
 *  variables CSS, et affichent le mode sombre par défaut du site. */
const BG = '#24292e';
const PANEL = '#161b22';
const BORDER = '#30363d';
const FG = '#e1e4e8';
const MUTED = '#8b949e';
const ERROR = '#f85149';

const MONO = 'ui-monospace, Menlo, Consolas, monospace';
const SANS = 'system-ui, sans-serif';

/** Dimensions (viewBox = unités = pixels). */
const W = 600;
const H = 400;
const PAD = 20;
const TITLE_H = 44;
const BANNER_H = 68;

const HELP = `Usage: node scripts/gen-gallery-images.mjs [options]

  --root <dir>    racine contenant static/examples et static/img (défaut :
                  racine du dépôt)
  --only <motif>  ne générer que les ids contenant <motif>
  --list          lister les ids sans rien écrire
  -h, --help      cette aide
`;

function failUsage(message) {
  process.stderr.write(`${message}\n\n${HELP}`);
  process.exit(2);
}

function parseArgs(argv) {
  const opts = {root: ROOT_DEFAULT, only: null, list: false, check: false};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = () => {
      const v = argv[++i];
      if (v === undefined) failUsage(`l'option ${arg} attend une valeur`);
      return v;
    };
    switch (arg) {
      case '--root': opts.root = path.resolve(value()); break;
      case '--only': opts.only = value(); break;
      case '--list': opts.list = true; break;
      case '--check': opts.check = true; break;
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

function escapeXml(text) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

/** Découpe une ligne en segments (texte, couleur) qui tiennent dans le budget
 *  de caractères. Le monospace est rendu par grille : le budget de colonnes
 *  suffit, pas besoin de mesurer les glyphes. */
function fitSegments(segments, maxChars) {
  const out = [];
  let used = 0;
  for (const seg of segments) {
    if (used >= maxChars) break;
    const take = Math.min(seg.content.length, maxChars - used);
    if (take > 0) {
      out.push({content: seg.content.slice(0, take), color: seg.color});
      used += take;
    }
  }
  if (used >= maxChars && segments.reduce((n, s) => n + s.content.length, 0) > maxChars) {
    out.push({content: ' …', color: MUTED});
  }
  return out;
}

function svgFor(entry, tokensLines, hasError) {
  const lines = tokensLines;
  const codeTop = TITLE_H + 8;
  const codeBottom = H - BANNER_H - 8;

  // Police autoajustée : 30 lignes tiennent à 9-10 px, 8 lignes à 15 px.
  const rawLineHeight = (codeBottom - codeTop - 12) / Math.max(1, lines.length);
  const lineHeight = Math.min(20, rawLineHeight);
  const fontSize = Math.max(6.5, Math.min(14, lineHeight * 0.72));
  const charWidth = fontSize * 0.6;
  const maxChars = Math.floor((W - 2 * PAD) / charWidth);

  const parts = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeXml(entry.title)}">`,
  );
  parts.push(`<rect width="${W}" height="${H}" rx="12" fill="${BG}"/>`);
  parts.push(`<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="12" fill="none" stroke="${BORDER}"/>`);

  // Bandeau titre.
  parts.push(`<rect x="1" y="1" width="${W - 2}" height="${TITLE_H - 2}" rx="11" fill="${PANEL}"/>`);
  parts.push(
    `<text x="${PAD}" y="28" font-family="${SANS}" font-size="15" font-weight="600" fill="${FG}">${escapeXml(entry.title)}</text>`,
  );
  parts.push(
    `<text x="${W - PAD}" y="28" text-anchor="end" font-family="${SANS}" font-size="11" fill="${MUTED}">${escapeXml(entry.category)}</text>`,
  );
  parts.push(`<rect x="1" y="${TITLE_H - 1}" width="${W - 2}" height="1" fill="${BORDER}"/>`);

  // Code, une ligne par <text>, un <tspan> par segment coloré.
  let y = codeTop + 12;
  for (const line of lines) {
    const segs = fitSegments(line, maxChars);
    if (segs.length > 0) {
      parts.push(
        `<text x="${PAD}" y="${y.toFixed(1)}" xml:space="preserve" font-family="${MONO}" font-size="${fontSize.toFixed(1)}">` +
          segs
            .map(
              (s) =>
                `<tspan fill="${s.color ?? FG}">${escapeXml(s.content)}</tspan>`,
            )
            .join('') +
          `</text>`,
      );
    }
    y += lineHeight;
  }

  // Bannière de sortie : la sortie attendue du manifeste, rouge si
  // l'exemple est un échec de compilation volontaire. Les exemples
  // check-only (autorun: false, pas d'expected_failure) n'ont pas de
  // expected_output : la bannière affiche alors la version du compilateur.
  const isCheckOnly = entry.autorun === false && !hasError;
  const bannerTop = H - BANNER_H;
  const bannerFill = hasError ? '#2d1116' : PANEL;
  const label = hasError ? 'TYPR CHECK' : isCheckOnly ? 'TYPR CHECK' : 'OUTPUT';
  const labelFill = hasError ? ERROR : MUTED;
  const outputColor = hasError ? ERROR : FG;
  parts.push(`<rect x="1" y="${bannerTop}" width="${W - 2}" height="${BANNER_H - 1}" fill="${bannerFill}"/>`);
  parts.push(`<rect x="1" y="${bannerTop}" width="${W - 2}" height="1" fill="${BORDER}"/>`);
  parts.push(
    `<text x="${PAD}" y="${bannerTop + 22}" font-family="${SANS}" font-size="10" letter-spacing="1.5" fill="${labelFill}">${label}</text>`,
  );

  const outMaxChars = Math.floor((W - 2 * PAD) / (12 * 0.6));
  const outLines = isCheckOnly
    ? [`Type check verified with TypR ${entry.typr_version}`]
    : entry.expected_output
      .split(/\r?\n/)
      .flatMap((l) => l.length > outMaxChars ? [l.slice(0, outMaxChars - 1), l.slice(outMaxChars - 1, 2 * outMaxChars - 3)] : [l])
      .filter((l) => l.trim() !== '')
      .slice(0, 2);
  let outY = bannerTop + 42;
  for (const line of outLines) {
    parts.push(
      `<text x="${PAD}" y="${outY}" xml:space="preserve" font-family="${MONO}" font-size="12" fill="${outputColor}">${escapeXml(line)}</text>`,
    );
    outY += 16;
  }

  parts.push('</svg>');
  return parts.join('\n');
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const examplesDir = path.join(opts.root, 'static', 'examples');
  const srcDir = path.join(examplesDir, 'src');
  const outDir = path.join(opts.root, 'static', 'img', 'gallery');
  const manifestPath = path.join(examplesDir, 'manifest.json');

  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (err) {
    process.stderr.write(`[FAIL] manifest.json illisible : ${err.message}\n`);
    process.exit(2);
  }

  // Même grammaire générée et même thème que src/syntax/shiki.ts : la
  // grammaire est chargée depuis syntaxes/, pas recopiée ici.
  const grammar = JSON.parse(
    fs.readFileSync(path.join(opts.root, 'syntaxes', 'typr.tmLanguage.json'), 'utf8'),
  );
  const highlighter = createHighlighterCoreSync({
    themes: [githubDark],
    langs: [{...grammar, name: 'typr'}],
    engine: createJavaScriptRegexEngine(),
  });

  if (opts.list) {
    for (const entry of manifest) process.stdout.write(`${entry.id}\n`);
    process.exit(0);
  }

  if (!opts.check) fs.mkdirSync(outDir, {recursive: true});
  let generated = 0;
  let stale = 0;
  for (const entry of manifest) {
    if (opts.only && !entry.id.includes(opts.only)) continue;
    const code = fs.readFileSync(path.join(srcDir, `${entry.id}.typr`), 'utf8');
    const result = highlighter.codeToTokens(code, {lang: 'typr', theme: 'github-dark'});
    const svg = svgFor(entry, result.tokens, entry.expected_failure === true);
    const outPath = path.join(outDir, `${entry.id}.svg`);
    if (opts.check) {
      // Non-mutating freshness check: compare generated SVG with what is on disk.
      let existing = null;
      try { existing = fs.readFileSync(outPath, 'utf8'); } catch {}
      if (existing !== svg + '\n') {
        process.stdout.write(`[STALE] ${path.relative(opts.root, outPath)}\n`);
        stale++;
      } else {
        process.stdout.write(`[FRESH] ${path.relative(opts.root, outPath)}\n`);
      }
    } else {
      fs.writeFileSync(outPath, svg + '\n', 'utf8');
      process.stdout.write(`[OK] ${path.relative(opts.root, outPath)}\n`);
    }
    generated++;
  }
  if (opts.check) {
    if (stale > 0) {
      process.stdout.write(`${stale} stale thumbnail(s) out of ${generated}. Run: node scripts/gen-gallery-images.mjs\n`);
      process.exit(1);
    } else {
      process.stdout.write(`All ${generated} thumbnail(s) are fresh.\n`);
    }
  } else {
    process.stdout.write(`${generated} vignette(s) générée(s) dans ${path.relative(opts.root, outDir)}\n`);
  }
}

main();
