import { LANGS } from '../engine/types';
import { t, type MessageKey } from '../i18n';
import { openedBy } from './modal';
import { aboutOpen, lang, setLang } from './store';

/**
 * The page header: title, subtitle, "How it works", language switch and demo badge.
 * The pages for groep 6-8 have the badge's words in their footer instead (`badge`), where
 * they have room at a readable size.
 */
export function Header({ subtitle, badge = true }: { subtitle: MessageKey; badge?: boolean }) {
  const l = lang.value;
  return (
    <header class="header">
      <div class="header-title">
        <h1>{t(l, 'app.title')}</h1>
        <p class="subtitle">{t(l, subtitle)}</p>
      </div>
      <div class="header-side">
        <button
          type="button"
          class="help-btn"
          aria-haspopup="dialog"
          onClick={(ev) => {
            openedBy(ev);
            aboutOpen.value = true;
          }}
        >
          <span class="help-icon" aria-hidden="true">
            ?
          </span>
          <span class="help-text">{t(l, 'about.title')}</span>
        </button>
        <div class="lang-switch" role="group" aria-label={t(l, 'lang.label')}>
          {LANGS.map((code) => (
            <button
              key={code}
              type="button"
              class="lang-btn"
              aria-pressed={code === l}
              onClick={() => setLang(code)}
            >
              {code.toUpperCase()}
            </button>
          ))}
        </div>
        {badge && (
          <span class="demo-badge" title={t(l, 'app.demoBadge')}>
            <span class="demo-long">{t(l, 'app.demoBadge')}</span>
            <span class="demo-short" aria-hidden="true">
              {t(l, 'app.demoShort')}
            </span>
          </span>
        )}
      </div>
    </header>
  );
}
