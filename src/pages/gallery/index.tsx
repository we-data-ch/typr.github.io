// La galerie publique d'exemples (spec W3 ; plan d'exécution
// plans/gallery.md, étapes 5 à 7).
//
// Le manifeste est importé au build : toutes les cartes vivent dans le HTML
// statique, sans fetch client au premier rendu (SEO, lecture hors ligne), et
// les liens fragment vers le playground sont construits par
// buildExampleLink, la même fonction pour toutes les cartes.
//
// Le filtrage par catégorie est un état React local : les données ne
// bougent jamais, seules les cartes affichées changent. Les chips ne listent
// que les catégories qui ont quelque chose à montrer, dérivées du
// manifeste, jamais tenues à la main.

import {useState, type ReactNode} from 'react';
import Layout from '@theme/Layout';
import clsx from 'clsx';
import ExampleCard, {type GalleryExample} from '@site/src/components/ExampleCard';
import examplesData from '@site/static/examples/manifest.json';
import styles from './styles.module.css';

const examples = examplesData as GalleryExample[];

/** Ordre canonique : celui de l'ensemble fermé de la spec (LOCAL/Agent
 *  Spec — Website Gallery.md §2.3). */
const CATEGORY_ORDER = [
  'get-started',
  'packages-tests',
  'apps',
  'data-pipelines',
  'coming-from-r',
  'language-tour',
] as const;

const CATEGORY_LABELS: Record<string, string> = {
  'get-started': 'Get started',
  'packages-tests': 'Packages & tests',
  apps: 'Apps',
  'data-pipelines': 'Data pipelines',
  'coming-from-r': 'Coming from R',
  'language-tour': 'Language tour',
};

/** Les entrées publiées : `verified: false` est la quarantaine (la carte
 *  disparaît, le snippet reste servi au playground). */
const published = examples.filter((entry) => entry.verified === true);

/** Les chips dérivent du manifeste : une catégorie sans exemple publié
 *  n'apparaît pas, une catégorie future apparaît sans toucher cette page. */
const categories = CATEGORY_ORDER.filter((category) =>
  published.some((entry) => entry.category === category),
);

export default function GalleryPage(): ReactNode {
  const [category, setCategory] = useState('all');
  const shown =
    category === 'all'
      ? published
      : published.filter((entry) => entry.category === category);

  return (
    <Layout
      title="Example gallery"
      description="Machine-checked TypR examples from the documentation: run them in the online playground, inspect check-only examples, or watch the compiler reject a call.">
      <main className="container margin-vert--lg">
        <h1>Example gallery</h1>
        <p>
          Every example comes from the documentation and is type-checked in CI
          against the release compiler. Each card opens the playground with the
          example preloaded: run it, inspect it, or watch the compiler reject a
          call.
        </p>

        <fieldset className={styles.chips}>
          <legend className={styles.srOnly}>Filter by category</legend>
          <button
            type="button"
            aria-pressed={category === 'all'}
            className={clsx(
              'button button--sm',
              category === 'all' ? 'button--primary' : 'button--secondary',
            )}
            onClick={() => setCategory('all')}>
            All
          </button>
          {categories.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={category === name}
              className={clsx(
                'button button--sm',
                category === name ? 'button--primary' : 'button--secondary',
              )}
              onClick={() => setCategory(name)}>
              {CATEGORY_LABELS[name] ?? name}
            </button>
          ))}
        </fieldset>

        <div className={styles.grid}>
          {shown.map((entry) => (
            <ExampleCard key={entry.id} entry={entry} />
          ))}
        </div>
      </main>
    </Layout>
  );
}
