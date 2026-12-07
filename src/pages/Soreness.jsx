import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import TopBar from '../components/TopBar.jsx';
import LevelSwipe from '../components/LevelSwipe.jsx';
import BodyZones from '../components/BodyZones.jsx';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { useTraining } from '../lib/workouts.js';
import { ZONES, levelColor, levelWord, pendingSore, pullSore, removeSore, saveSore, soreList, useSore } from '../lib/soreness.js';
import { dayStr } from '../lib/diary.js';

// Крепатура (учень): шкала 1-10 на все тіло; у режимі ведення ще й по зонах на моделі.
export default function Soreness() {
  const { t, locale } = useI18n();
  const { user, isAdmin } = useAuth();
  useSore();
  const coachOn = useTraining(user).coachOn || !!isAdmin;
  const today = dayStr();
  const mine = soreList().find((x) => x.day === today);
  const [level, setLevel] = useState((mine && mine.level) || 5);
  const [zones, setZones] = useState((mine && mine.zones) || {});
  const [tab, setTab] = useState('all');
  const [zone, setZone] = useState(ZONES[0]);
  const [saved, setSaved] = useState(false);
  const [fatigue, setFatigue] = useState((mine && mine.fatigue) || 5);
  const [sp] = useSearchParams();
  useEffect(() => { pullSore(user, sp.get('ask') === '1'); }, [user]); // eslint-disable-line react-hooks/exhaustive-deps
  const pend = pendingSore();
  const fmt = (d) => new Date(d + 'T00:00:00').toLocaleDateString(locale, { day: 'numeric', month: 'short' });
  const setZ = (v) => { setZones((z) => ({ ...z, [zone]: v })); setSaved(false); };
  const clearZ = () => setZones((z) => { const n = { ...z }; delete n[zone]; return n; });
  const save = async () => {
    await saveSore(user, level, coachOn ? zones : {}, pend && !pend.ask ? pend.wd : mine ? mine.wd : null, dayStr(), fatigue);
    setSaved(true);
  };
  const list = soreList().slice().reverse();
  const zv = zones[zone];
  return (
    <main className="page wide bd-page">
      <TopBar title={t('sore.title')} />
      {pend && <p className="muted small">{pend.ask ? t('sore.askSurvey') : t('sore.ask', { n: pend.ago })}</p>}
      <section className="card stack">
        {coachOn && (
          <div className="sore-tabs" role="tablist">
            {[['all', t('sore.tabAll')], ['zones', t('sore.tabZones')]].map(([id, l]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} className={'sore-tab' + (tab === id ? ' on' : '')} onClick={() => setTab(id)}>{l}</button>
            ))}
          </div>
        )}
        {(!coachOn || tab === 'all') && (
          <>
            <b>{t('sore.now')}</b>
            <span className="muted small">{t('sore.swipe')}</span>
            <LevelSwipe value={level} onChange={(v) => { setLevel(v); setSaved(false); }} label={t('sore.now')} />
            <div className="row between ls-ends muted small"><span>{t('sore.none')}</span><span>{t('sore.hard')}</span></div>
            <span className="sore-chip" style={{ '--c': levelColor(level) }}>{level} · {t(`sore.${levelWord(level)}`)}</span>
            <b>{t('fat.now')}</b>
            <span className="muted small">{t('fat.hint')}</span>
            <LevelSwipe value={fatigue} onChange={(v) => { setFatigue(v); setSaved(false); }} label={t('fat.now')} />
            <div className="row between ls-ends muted small"><span>{t('fat.none')}</span><span>{t('fat.hard')}</span></div>
            <span className="sore-chip" style={{ '--c': levelColor(fatigue) }}>{fatigue}</span>
          </>
        )}
        {coachOn && tab === 'zones' && (
          <>
            <div className="sore-zrow">
              <BodyZones values={zones} active={zone} onPick={(g) => setZone(g)} />
              <div className="stack sore-zctl">
                <b>{t(`muscle.${zone}`)}</b>
                <span className="muted small">{t('sore.zoneHint')}</span>
                <LevelSwipe size={44} value={zv || 5} onChange={setZ} label={t(`muscle.${zone}`)} />
                {zv ? <button type="button" className="link-btn" onClick={clearZ}>{t('sore.clearZone')}</button> : <span className="muted small">{t('sore.notSet')}</span>}
              </div>
            </div>
            <div className="sore-list">
              {ZONES.filter((g) => zones[g]).map((g) => (
                <button key={g} type="button" className="sore-li" onClick={() => setZone(g)}>
                  <span><span className="sore-dot" style={{ background: levelColor(zones[g]) }} />{t(`muscle.${g}`)}</span><b>{zones[g]}</b>
                </button>
              ))}
            </div>
          </>
        )}
        <button type="button" className="btn-primary" onClick={save}>{saved ? t('sore.saved') : t('sore.save')}</button>
      </section>
      {list.length > 0 && (
        <section className="stack">
          <h2 className="h2 section-title">{t('sore.history')}</h2>
          <div className="card stack">
            {list.slice(0, 12).map((x) => (
              <div key={x.day} className="row between sore-h">
                <span>{fmt(x.day)}</span>
                <span className="sore-chip" style={{ '--c': levelColor(x.level) }}>{x.level}</span>
                {x.fatigue ? <span className="sore-chip" style={{ '--c': levelColor(x.fatigue) }} title={t('fat.now')}>{t('fat.short')} {x.fatigue}</span> : null}
                <span className="muted small sore-hz">{ZONES.filter((g) => x.zones && x.zones[g]).map((g) => `${t(`muscle.${g}`)} ${x.zones[g]}`).join(' · ')}</span>
                <button type="button" className="sore-x" aria-label={t('sa.delete')} onClick={() => removeSore(user, x.day)}>×</button>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
