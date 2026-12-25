import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import AddWorkout from '../components/AddWorkout.jsx';
import { setPlus } from '../lib/plusAction.js';
import { useAuth } from '../auth/index.jsx';
import TopBar from '../components/TopBar.jsx';
import Icon from '../components/Icon.jsx';
import { SessionList } from '../components/ScheduleParts.jsx';
import SwipePager from '../components/SwipePager.jsx';
import { iso, monthGrid, slotsOn, useSchedule } from '../lib/schedule.js';
import { useI18n } from '../i18n/index.jsx';
import { DiaryBody } from './Diary.jsx';
import TrainDiaryBody from '../components/TrainDiary.jsx';
import SchedTabsSheet from '../components/SchedTabsSheet.jsx';
import { useSchedTabs } from '../lib/schedTabs.js';

// Широкий екран або телефон набік: дві плитки, як віджет на головній
function useWide() {
  const q = '(min-width: 720px)';
  const [w, setW] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setW(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return w;
}

// Увесь місяць як календар. Угорі перемикач: мій розклад або конкретний тренер. Тап по дню показує заняття.
export default function Schedule() {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const { trainers, studios, classes, slots, mine, myTrainerId, reload } = useSchedule();
  const [adding, setAdding] = useState(false);
  const removeItem = async (s) => {
    await supabase.from('student_plan_items').delete().eq('id', s.pid);
    reload();
  };
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [who, setWho] = useState('mine');
  const [day, setDay] = useState(now);

  const others = trainers.filter((x) => x.id !== myTrainerId); // себе як окрему вкладку не показуємо
  const allTabs = ['mine', 'bzhv', 'tdiary', ...others.map((x) => x.id)];
  const st = useSchedTabs(user && user.id, allTabs);
  const tabs = st.tabs;
  const [editTabs, setEditTabs] = useState(false);
  const tabName = (k) => (k === 'mine' ? t('home.schedule') : k === 'bzhv' ? t('diary.macro') : k === 'tdiary' ? t('td.tab') : (others.find((x) => x.id === k) || {}).name || '');
  const names = Object.fromEntries(allTabs.map((k) => [k, tabName(k)]));
  useEffect(() => { if (!tabs.includes(who)) setWho(tabs[0]); }, [tabs.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const ti = tabs.indexOf(who);
  useEffect(() => {
    const el = document.documentElement;
    if (who === 'bzhv' || who === 'tdiary') el.dataset.schedView = 'bzhv'; else delete el.dataset.schedView;
    return () => { delete el.dataset.schedView; };
  }, [who]);
  const listOf = (k) => (k === 'mine' ? mine : slots.map((x) => ({ ...x, forTrainer: k })));
  const wide = useWide();
  const [trainerId, setTrainerId] = useState(null);
  const othersW = others.filter((x) => !st.off.includes(x.id)); // у широкому вигляді вимкнених тренерів не показуємо
  const activeTr = trainerId && othersW.some((x) => x.id === trainerId) ? trainerId : othersW[0] && othersW[0].id;
  const tri = Math.max(0, othersW.findIndex((x) => x.id === activeTr));

  const cells = monthGrid(ym.y, ym.m);
  const label = new Date(ym.y, ym.m, 1).toLocaleDateString(locale, { month: 'long', year: 'numeric' });
  const move = (delta) => {
    const d = new Date(ym.y, ym.m + delta, 1);
    setYm({ y: d.getFullYear(), m: d.getMonth() });
    setDay(d);
  };
  const dayLabel = day.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' });
  const todayKey = iso(now);

  // місяць-календар для певного списку занять (крапки під днями)
  const calendar = (list) => (
    <>
      <div className="dy-head">
        <button type="button" className="cw-round" onClick={() => move(-1)} aria-label={t('sched.prevMonth')}>
          <Icon name="back" size={20} />
        </button>
        <h2 className="h2 dy-month">{label}</h2>
        <button type="button" className="cw-round" onClick={() => move(1)} aria-label={t('sched.nextMonth')}>
          <Icon name="chevron" size={20} />
        </button>
      </div>
      <div className="dy-grid" aria-hidden="true">
        {[1, 2, 3, 4, 5, 6, 7].map((n) => (
          <span key={n} className="dy-wd">{t(`day.short.${n}`)}</span>
        ))}
      </div>
      <div className="dy-grid">
        {cells.map((d, i) =>
          d ? (
            <button
              key={i}
              type="button"
              className={'dy-day' + (iso(d) === todayKey ? ' today' : '') + (iso(d) === iso(day) ? ' sel' : '')}
              aria-pressed={iso(d) === iso(day)}
              onClick={() => setDay(d)}
            >
              <b>{d.getDate()}</b>
              <span className="dy-bars"><i className="dy-s" style={{ opacity: slotsOn(list, d).length ? 1 : 0.15 }} /></span>
            </button>
          ) : (
            <span key={i} />
          )
        )}
      </div>
    </>
  );
  const sessions = (k, list) =>
    k === 'mine' && !mine.length ? (
      <p className="muted">{t('sched.noMine')}</p>
    ) : (
      <SessionList items={slotsOn(list, day, { cancelled: true }).map((x) => { let o = x; if (x.sub_for) o = { ...o, title: `${t('sub.badge')} · ${x.title}` }; return o; })} trainers={trainers} studios={studios} classes={classes} showStudio={k !== 'mine'} onDelete={removeItem} />
    );

  const tiles = (
    <div className="sched-tiles">
      <section className="card sched-tile">
        <h2 className="h2">{t('home.schedule')}</h2>
        <div className="sched-tile-cal">{calendar(mine)}</div>
        <h3 className="sched-daylabel">{dayLabel}</h3>
        <div className="w-sessions">{sessions('mine', mine)}</div>
      </section>
      <section className="card sched-tile">
        <h2 className="h2">{t('sched.trainers')}</h2>
        {!othersW.length ? (
          <p className="muted small">{t('sched.noTrainers')}</p>
        ) : (
          <>
            <div className="chips">
              {othersW.map((x) => (
                <button key={x.id} type="button" className={'chip' + (x.id === activeTr ? ' active' : '')} onClick={() => setTrainerId(x.id)}>
                  {x.name}
                </button>
              ))}
            </div>
            <SwipePager
              index={tri}
              count={othersW.length}
              onIndex={(i) => setTrainerId(othersW[i].id)}
              renderPanel={(i) => {
                const list = listOf(othersW[i].id);
                return (
                  <>
                    <div className="sched-tile-cal">{calendar(list)}</div>
                    <h3 className="sched-daylabel">{dayLabel}</h3>
                    <div className="w-sessions">{sessions(othersW[i].id, list)}</div>
                  </>
                );
              }}
            />
          </>
        )}
      </section>
    </div>
  );

  // Широкий вигляд: вкладки «Розклад (плитки)», БЖВ і щоденник; тренери лишаються в правій плитці
  const wtabs = (() => { const l = tabs.filter((k) => k === 'mine' || k === 'bzhv' || k === 'tdiary'); return l.length ? l : ['mine']; })();
  const wwho = wtabs.includes(who) ? who : wtabs[0];
  const wi = wtabs.indexOf(wwho);
  // у щоденнику кнопка «+» додає тренування за обраний у календарі день
  const activeKey = wide ? wwho : (ti >= 0 ? who : tabs[0]);
  useEffect(() => {
    if (activeKey !== 'tdiary') return undefined;
    setPlus(() => window.dispatchEvent(new Event('diary:add')));
    return () => setPlus(null);
  }, [activeKey]);
  useEffect(() => {
    if (!wide) return undefined;
    const el = document.documentElement;
    if (wwho === 'bzhv' || wwho === 'tdiary') el.dataset.schedView = 'bzhv'; else delete el.dataset.schedView;
    return () => { delete el.dataset.schedView; };
  }, [wide, wwho]);
  const tabChips = (list) => (
    <div className="chips sched-tabs">
      {list.map((k) => (
        <button key={k} type="button" className={'chip' + ((wide ? wwho : who) === k ? ' active' : '')} onClick={() => setWho(k)}>{tabName(k)}</button>
      ))}
      <button type="button" className="chip chip-edit" aria-label={t('st.edit')} onClick={() => setEditTabs(true)}><Icon name="edit" size={16} /></button>
    </div>
  );

  return (
    <main className="page wide sched-page">
      <TopBar title={t('schedule.title')} />

      {!wide ? (
        <>
          {tabChips(tabs)}
          <SwipePager
            index={Math.max(0, ti)}
            count={tabs.length}
            onIndex={(i) => setWho(tabs[i])}
            renderPanel={(i) => {
              const k = tabs[i];
              if (k === 'bzhv') return <DiaryBody />;
              if (k === 'tdiary') return <TrainDiaryBody />;
              const list = listOf(k);
              return (
                <>
                  <section className="card sched-cal">{calendar(list)}</section>
                  <div className="sched-day">
                    <h2 className="h2 section-title">{dayLabel}</h2>
                    {sessions(k, list)}
                  </div>
                </>
              );
            }}
          />
        </>
      ) : (
        <>
          {tabChips(wtabs)}
          <SwipePager
            index={Math.max(0, wi)}
            count={wtabs.length}
            onIndex={(i) => setWho(wtabs[i])}
            renderPanel={(i) => (wtabs[i] === 'bzhv' ? <div className="sched-wbody"><DiaryBody /></div> : wtabs[i] === 'tdiary' ? <div className="sched-wbody"><TrainDiaryBody /></div> : tiles)}
          />
        </>
      )}
      <SchedTabsSheet open={editTabs} onClose={() => setEditTabs(false)} items={names} ordered={st.ordered} off={st.off} setOff={st.setOff} move={st.move} reset={st.reset} />
      {adding && <AddWorkout onClose={() => setAdding(false)} onSaved={reload} />}
    </main>
  );
}
