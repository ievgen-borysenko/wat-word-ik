import type { ComponentChildren } from 'preact';
import { t, type MessageKey } from '../i18n';
import { lang, writeHashNow } from './store';

/** The four pages: the path page (index), all professions as cards (deuren.html), the onderbouw view and the bovenbouw view. */
export type PageId = 'index' | 'cards' | 'onderbouw' | 'bovenbouw';

/**
 * A plain link to another page of the site, named after where it goes. `fragment` is
 * what goes after the `#` (without it).
 *
 * Each address is written as a literal page, a literal `#` and the fragment, one
 * template per page: that is the only `href` shape check:dist accepts in the built
 * script (VIEW_LINK_HREF_RE in scripts/check-dist.mjs), once per page, because after
 * a literal `#` nothing can reach the host. Every link on every page renders through
 * this one component, so the build holds exactly four such templates.
 */
export function PageLink({ to, fragment, cls, children }: { to: PageId; fragment: string; cls: string; children: ComponentChildren }) {
  return to === 'cards' ? (
    <a class={cls} href={`deuren.html#${fragment}`} onClick={writeHashNow}>
      {children}
    </a>
  ) : to === 'onderbouw' ? (
    <a class={cls} href={`onderbouw.html#${fragment}`} onClick={writeHashNow}>
      {children}
    </a>
  ) : to === 'bovenbouw' ? (
    <a class={cls} href={`bovenbouw.html#${fragment}`} onClick={writeHashNow}>
      {children}
    </a>
  ) : (
    <a class={cls} href={`./#${fragment}`} onClick={writeHashNow}>
      {children}
    </a>
  );
}

interface NavItem {
  readonly to: PageId;
  readonly label: MessageKey;
  /** The page the child is on, or the age group it belongs to: shown as such, not a link. */
  readonly current?: 'page' | 'true' | undefined;
}

function NavRow({ items, cls, fragmentOf }: { items: readonly NavItem[]; cls: string; fragmentOf: (to: PageId) => string }) {
  const l = lang.value;
  return (
    <ul class={`nav-row ${cls}`}>
      {items.map(({ to, label, current }) => (
        <li key={label}>
          {current ? (
            <span class="nav-item is-current" aria-current={current}>
              {t(l, label)}
            </span>
          ) : (
            <PageLink to={to} fragment={fragmentOf(to)} cls="nav-item">
              {t(l, label)}
            </PageLink>
          )}
        </li>
      ))}
    </ul>
  );
}

/**
 * The switcher at the top of every page: the age first (groep 6-8, klas 1-3, bovenbouw)
 * and, for groep 6-8, its two pages. The state in the address goes along where the other
 * page reads the same keys: `grades` is the fragment for the two pages of groep 6-8,
 * `school` the one for the two secondary school pages.
 */
export function PageNav({ page, grades, school }: { page: PageId; grades: string; school: string }) {
  const primary = page === 'index' || page === 'cards';
  const at = (to: PageId) => (to === page ? 'page' : undefined);
  const fragmentOf = (to: PageId) => (to === 'index' || to === 'cards' ? grades : school);
  return (
    <nav class="page-nav" aria-label={t(lang.value, 'nav.label')}>
      <NavRow
        cls="nav-ages"
        fragmentOf={fragmentOf}
        items={[
          { to: 'index', label: 'nav.primary', current: primary ? 'true' : undefined },
          { to: 'onderbouw', label: 'nav.onderbouw', current: at('onderbouw') },
          { to: 'bovenbouw', label: 'nav.bovenbouw', current: at('bovenbouw') },
        ]}
      />
      {primary && (
        <NavRow
          cls="nav-views"
          fragmentOf={fragmentOf}
          items={[
            { to: 'index', label: 'nav.mine', current: at('index') },
            { to: 'cards', label: 'nav.all', current: at('cards') },
          ]}
        />
      )}
    </nav>
  );
}
