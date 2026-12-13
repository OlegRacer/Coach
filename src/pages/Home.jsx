import { useState } from 'react';
import { Link, useNavigationType } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import EditFab from '../components/EditFab.jsx';
import { useUi } from '../lib/ui.jsx';
import { useWidgets } from '../lib/widgets.js';
import SettingsSheet from '../components/SettingsSheet.jsx';
import useOnline from '../lib/useOnline.js';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import ScheduleWidget from '../components/ScheduleWidget.jsx';
import TrainingWidget from '../components/TrainingWidget.jsx';
import QualityWidget from '../components/QualityWidget.jsx';
import SorenessCard from '../components/SorenessCard.jsx';
import CaloriesWidget from '../components/CaloriesWidget.jsx';
import PushReminder from '../components/PushReminder.jsx';
import WeightPrompt from '../components/WeightPrompt.jsx';
import PackagesBlock from '../components/PackagesBlock.jsx';
import WaterWidget from '../components/WaterWidget.jsx';
import { useContent, useL } from '../lib/content.jsx';
import SectionTile from '../components/SectionIcon.jsx';

export default function Home() {
  const { t, locale } = useI18n();
  const online = useOnline();
  const { isAdmin, access } = useAuth();
  // Повернулись «Назад» зі сторінки, відкритої з налаштувань → налаштування відкриті знову
  const { ui } = useUi();
  const widgets = useWidgets();
  const navType = useNavigationType();
  const [settingsOpen, setSettingsOpen] = useState(() => {
    let back = false;
    try {
      back = navType === 'POP' && sessionStorage.getItem('settings:return') === '1';
      sessionStorage.removeItem('settings:return');
      if (!back) sessionStorage.removeItem('settings:scroll');
    } catch {
      /* без сховища просто не відкриваємо */
    }
    return back;
  });
  const [sorting, setSorting] = useState(false);
  const { sections, setOrder, sectionOpen, openCount, isFreeSection } = useContent();
  const L = useL();
  const move = (i, d) => {
    const ids = sections.map((x) => x.id);
    const j = i + d;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    setOrder(ids);
  };

  const now = new Date();
  const dateLabel = now.toLocaleDateString(locale, { day: 'numeric', month: 'long' });

  return (
    <main className="page wide">
      <div className="head">
        <div>
          <div className="muted small">{t('home.todayDate', { date: dateLabel })}</div>
          <h1 className="title">{t('home.title')}</h1>
        </div>
        {false && <button
          type="button"
          className="icon-btn"
          aria-label={t('settings.title')}
          aria-haspopup="dialog"
          onClick={() => setSettingsOpen(true)}
        >
          <Icon name="settings" size={24} />
        </button>}
      </div>

      {!online && (
        <div className="pill">
          <Icon name="wifiOff" size={16} /> {t('common.offline')}
        </div>
      )}

      <PushReminder />
      <WeightPrompt />
      <SorenessCard />

      <div className="home-grid">
      {!(ui === 'next' && widgets.isHidden('schedule')) && (
      <div className="home-sched">
        <ScheduleWidget />
        <div className="cw-pair">
          {!(ui === 'next' && widgets.isHidden('calories')) && <CaloriesWidget />}
          {!(ui === 'next' && widgets.isHidden('water')) && <WaterWidget />}
        </div>
        {!(ui === 'next' && widgets.isHidden('training')) && <TrainingWidget />}
        {!(ui === 'next' && widgets.isHidden('quality')) && <QualityWidget />}
      </div>
      )}
      <div className="home-sections stack">
      <div className="row between">
        <h2 className="h2 section-title">{t('home.sections')}</h2>
        {sections.length > 1 && (
          <button type="button" className="link-btn" onClick={() => setSorting((v) => !v)}>
            {sorting ? t('content.sortDone') : t('content.sort')}
          </button>
        )}
      </div>
      <div className="tiles">
        <PackagesBlock />
        {sections.filter((x) => sorting || ui !== 'next' || !widgets.isHidden('sec:' + x.id)).map((x, i) => {
          const full = sectionOpen(x.id);
          const partN = !full && x.kind === 'exercises' ? openCount(x.id) : 0;
          const open = full || partN > 0;
          const until = !isAdmin && full && access[x.id]
            ? new Date(access[x.id]).toLocaleDateString(locale, { day: 'numeric', month: 'short' })
            : '';
          const to = x.kind === 'anatomy' ? '/anatomy' : x.kind === 'calories' ? '/calories' : `/section/${x.id}`;
          const hint = L(x.hint);
          const sub = !x.published ? t('content.draft') : partN > 0 ? t('access.partial', { n: partN }) : open ? (until ? t('access.until', { date: until }) : hint) : t('access.closed');
          const body = (
            <>
              <SectionTile section={x} size={32} />
              <span className="tile-text">
                <span className="tile-title">{L(x.title)}</span>
                <span className={'muted small' + (x.published ? '' : ' draft')}>{sub}</span>
              </span>
            </>
          );
          if (sorting) {
            return (
              <div key={x.id} className="tile sorting">
                {body}
                <span className="sort-btns">
                  <button type="button" className="icon-btn" aria-label="↑" disabled={i === 0} onClick={() => move(i, -1)}>
                    <Icon name="up" size={20} />
                  </button>
                  <button type="button" className="icon-btn" aria-label="↓" disabled={i === sections.length - 1} onClick={() => move(i, 1)}>
                    <Icon name="down" size={20} />
                  </button>
                </span>
              </div>
            );
          }
          return (
            <div key={x.id} className="edit-wrap">
              <Link to={to} onClick={(e) => { if (x.draft && !isAdmin) e.preventDefault(); }} className={'tile' + (open ? '' : ' locked-tile')}>
                {body}
                <span className="muted">
                  <Icon name={open ? 'chevron' : 'lock'} size={22} />
                </span>
              </Link>
              {(x.kind === 'exercises' || x.kind === 'anatomy') && <EditFab to={`/admin/content/${x.id}`} />}
            </div>
          );
        })}
      </div>
      </div>
      </div>

      <SettingsSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </main>
  );
}
