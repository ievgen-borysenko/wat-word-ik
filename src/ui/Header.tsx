import { LANGS } from '../engine/types';
import { t } from '../i18n';
import { openedBy } from './modal';
import { aboutOpen, lang, setLang } from './store';

/** The page header, the same on every page: title, subtitle, "How it works" and the language switch. */
export function Header() {
  const l = lang.value;
  return (
    <header class="header">
      <div class="header-title">
        <h1>{t(l, 'app.title')}</h1>
        <p class="subtitle">{t(l, 'path.subtitle')}</p>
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
      </div>
    </header>
  );
}
