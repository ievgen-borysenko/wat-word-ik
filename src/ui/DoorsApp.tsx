import { t, type MessageKey } from '../i18n';
import { AboutDialog } from './AboutDialog';
import { DOOR_WORDS, DoorsSummary, Street } from './Doors';
import { Header } from './Header';
import { openedBy } from './modal';
import { PageNav } from './PageNav';
import { ProfessionCard } from './ProfessionCard';
import { SlidersPanel } from './SlidersPanel';
import { aboutOpen, lang, linkFragment, otherViewHash } from './store';

const ABOUT_TOP: readonly MessageKey[] = ['about.sliders', 'doors.about.doors', 'doors.about.states'];
const ABOUT_BOTTOM: readonly MessageKey[] = ['about.goal', 'about.demo', 'about.privacy'];

/** The doors view (deuren.html): every profession as a door, over the same grades, data and engine as the path page. */
export function DoorsApp() {
  const l = lang.value;
  return (
    <div class="app doors-app">
      <div class="top">
        <Header subtitle="app.subtitle" goal />
        <PageNav page="doors" grades={otherViewHash.value.slice(1)} school={linkFragment.value} />
      </div>
      <main class="layout">
        <div class="col-doors">
          <DoorsSummary />
          <Street />
          <footer class="footer">
            <p class="footer-links">
              <button
                type="button"
                class="link-btn"
                aria-haspopup="dialog"
                onClick={(ev) => {
                  openedBy(ev);
                  aboutOpen.value = true;
                }}
              >
                {t(l, 'about.title')}
              </button>
            </p>
            <p class="footer-privacy">{t(l, 'footer.privacy')}</p>
          </footer>
        </div>
        <aside class="col-sliders">
          <SlidersPanel />
        </aside>
      </main>
      <ProfessionCard words={DOOR_WORDS} />
      <AboutDialog top={ABOUT_TOP} bottom={ABOUT_BOTTOM} />
    </div>
  );
}
