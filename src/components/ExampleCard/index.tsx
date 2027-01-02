// Carte d'exemple de la galerie publique (spec W3, LOCAL/Agent Spec — Website
// Gallery.md). Tout ce qui s'affiche dérive du manifeste : titre, badges,
// liens, comportement. Une carte qui s'écarterait de ses données mentirait
// deux fois, sur l'exemple et sur sa vérification ; en retour,
// scripts/validate-manifest.mjs vérifie que chaque guide source porte
// exactement le lien que la carte émet.
//
// Le style est celui d'Infima (card, badge, button) : la galerie
// n'introduit aucune dépendance de style (contrainte spec W3). Le petit
// styles.module.css voisin ne couvre que l'image et l'espacement des titres.

import {type ReactNode} from 'react';
import Link from '@docusaurus/Link';
import useBaseUrl from '@docusaurus/useBaseUrl';
import clsx from 'clsx';
import {buildExampleLink} from '@site/src/playground/url';
import styles from './styles.module.css';

/** Entrée du manifeste, telle que la galerie la consomme. Les champs
 *  facultatifs portent les valeurs par défaut de la spec : `autorun`
 *  (`true`), `expected_failure` (`false`), `expected_output` (requis sauf
 *  pour un exemple check-only sans échec attendu). */
export interface GalleryExample {
  id: string;
  title: string;
  description: string;
  category: string;
  interop: string;
  difficulty: string;
  typr_version: string;
  verified: boolean;
  expected_failure?: boolean;
  autorun?: boolean;
  card_image: string;
  source_doc: string;
  expected_output?: string;
}

const DIFFICULTIES: Record<string, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};

const INTEROPS: Record<string, {label: string; className: string}> = {
  'pure-typr': {label: 'Pure TypR', className: 'badge--success'},
  'typed-boundary': {label: 'Typed boundary', className: 'badge--info'},
};

type Behavior = {
  /** Action principale : ce que fait le lien playground (plan de galerie, D2). */
  action: string;
  badge: string | null;
  badgeClassName: string;
};

/** Le comportement affiché découle du manifeste, jamais d'un champ « badge » :
 *  autorun par défaut, `expected_failure` garde l'autorun (le refus du
 *  compilateur EST la démonstration), `autorun: false` charge sans exécuter. */
function behaviorOf(entry: GalleryExample): Behavior {
  if (entry.expected_failure === true) {
    return {
      action: 'See the compiler error',
      badge: 'Expected compile error',
      badgeClassName: 'badge--danger',
    };
  }
  if (entry.autorun === false) {
    return {
      action: 'Inspect in playground',
      badge: 'Check only',
      badgeClassName: 'badge--warning',
    };
  }
  return {action: 'Run in playground', badge: null, badgeClassName: ''};
}

export default function ExampleCard({entry}: {entry: GalleryExample}): ReactNode {
  const behavior = behaviorOf(entry);
  const imageSrc = useBaseUrl(`/${entry.card_image}`);
  const playgroundHref = buildExampleLink(entry.id, {autorun: entry.autorun ?? true});
  const guideHref = `/docs/${entry.source_doc.replace(/\.md$/, '')}`;
  const difficulty = DIFFICULTIES[entry.difficulty] ?? entry.difficulty;
  const interop = INTEROPS[entry.interop];

  return (
    <article className="card">
      <div className="card__image">
        <img
          className={styles.image}
          src={imageSrc}
          alt={`Code preview: ${entry.title}`}
          loading="lazy"
        />
      </div>
      <div className={clsx('card__body', styles.body)}>
        <h3>{entry.title}</h3>
        <p>{entry.description}</p>
        <div>
          <span className="badge badge--secondary margin-right--xs">{difficulty}</span>
          {interop && (
            <span className={clsx('badge', interop.className, 'margin-right--xs')}>
              {interop.label}
            </span>
          )}
          {behavior.badge && (
            <span className={clsx('badge', behavior.badgeClassName)}>
              {behavior.badge}
            </span>
          )}
        </div>
      </div>
      <div className="card__footer">
        <a
          className="button button--primary button--block"
          href={playgroundHref}
          target="_blank"
          rel="noopener noreferrer">
          {behavior.action}
        </a>
        <div className="margin-top--sm">
          <small>
            <Link to={guideHref}>Read the guide</Link>
            <span aria-hidden="true"> · </span>
            Type-checked with TypR {entry.typr_version}
          </small>
        </div>
      </div>
    </article>
  );
}
