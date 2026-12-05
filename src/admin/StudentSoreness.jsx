import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { useI18n } from '../i18n/index.jsx';
import BodyZones from '../components/BodyZones.jsx';
import { ZONES, levelColor } from '../lib/soreness.js';

// Тренер: крепатура учня (все тіло і зони на моделі), історія оцінок.
export default function StudentSoreness({ studentId }) {
  const { t, locale } = useI18n();
  const [list, setList] = useState(null);
  const [err, setErr] = useState('');
  const [pick, setPick] = useState(0);
  useEffect(() => {
    let off = false;
    supabase.from('soreness_log').select('day,level,zones,wd').eq('user_id', studentId).order('day', { ascending: false }).limit(30).then(({ data, error }) => {
      if (off) return;
      if (error) { setErr(error.message + ' — ' + t('wk.runSql')); setList([]); return; }
      setList(data || []);
    });
    return () => { off = true; };
  }, [studentId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!list) return <p className="muted">…</p>;
  const fmt = (d) => new Date(d + 'T00:00:00').toLocaleDateString(locale, { day: 'numeric', month: 'short' });
  const cur = list[pick];
  return (
    <div className="stack bd-page">
      {err && <p className="err" role="alert">{err}</p>}
      {!list.length && !err && <p className="muted">{t('sore.empty')}</p>}
      {cur && (
        <section className="card stack">
          <div className="row between"><b>{fmt(cur.day)}</b><span className="sore-chip" style={{ '--c': levelColor(cur.level) }}>{t('sore.whole')} {cur.level}</span></div>
          <div className="sore-zrow">
            <BodyZones values={cur.zones || {}} active="" onPick={() => {}} />
            <div className="sore-list" style={{ flex: 1 }}>
              {ZONES.filter((g) => cur.zones && cur.zones[g]).map((g) => (
                <div key={g} className="sore-li"><span><span className="sore-dot" style={{ background: levelColor(cur.zones[g]) }} />{t(`muscle.${g}`)}</span><b>{cur.zones[g]}</b></div>
              ))}
              {!(cur.zones && Object.keys(cur.zones).length) && <span className="muted small">{t('sore.notSet')}</span>}
            </div>
          </div>
        </section>
      )}
      {list.length > 1 && (
        <section className="card stack">
          {list.map((x, i) => (
            <button key={x.day} type="button" className="sore-li" onClick={() => setPick(i)} aria-pressed={i === pick}>
              <span>{fmt(x.day)}</span><span className="sore-chip" style={{ '--c': levelColor(x.level) }}>{x.level}</span>
            </button>
          ))}
        </section>
      )}
    </div>
  );
}
