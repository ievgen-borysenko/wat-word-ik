import { LEVELS } from '../engine/types';
import { t, type MessageKey } from '../i18n';
import { floorLabel } from './format';
import { useModalDialog } from './modal';
import { aboutOpen, lang } from './store';

/**
 * "How it works" of every page, for children and parents: the paragraphs `top`, the five
 * levels of education (`levels`, on the pages that speak of them), then `bottom`. No links
 * to raw files.
 */
export function AboutDialog({
  top,
  bottom,
  levels = true,
}: {
  top: readonly MessageKey[];
  bottom: readonly MessageKey[];
  levels?: boolean;
}) {
  const l = lang.value;
  const modal = useModalDialog(aboutOpen.value, {
    focusSelector: '.about-close',
    onDismiss: () => {
      if (aboutOpen.value) aboutOpen.value = false;
    },
  });
  return (
    <dialog
      ref={modal.ref}
      class="about-dialog"
      aria-labelledby="about-title"
      onClose={modal.onClose}
      onPointerDown={modal.onPointerDown}
      onClick={modal.onClick}
    >
      <div class="about">
        <header class="about-head">
          <h2 id="about-title">{t(l, 'about.title')}</h2>
          <button
            type="button"
            class="about-close"
            aria-label={t(l, 'card.close')}
            onClick={() => (aboutOpen.value = false)}
          >
            ×
          </button>
        </header>
        {top.map((key) => (
          <p key={key}>{t(l, key)}</p>
        ))}
        {levels && (
          <>
            <p>{t(l, 'doors.about.levels')}</p>
            <ul class="about-floors">
              {LEVELS.map((lv) => (
                <li key={lv}>
                  <strong>{floorLabel(lv, l)}</strong> - {t(l, `about.floor.${lv}`)}
                </li>
              ))}
            </ul>
          </>
        )}
        {bottom.map((key) => (
          <p key={key}>{t(l, key)}</p>
        ))}
      </div>
    </dialog>
  );
}
