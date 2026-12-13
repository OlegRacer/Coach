import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import TopBar from '../components/TopBar.jsx';
import WorkoutEditor from '../components/WorkoutEditor.jsx';
import ProgramEditor from '../components/ProgramEditor.jsx';
import PlanPicker from './PlanPicker.jsx';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { useContent, useL } from '../lib/content.jsx';
import { GROUPS } from '../lib/muscles.js';
import { supabase } from '../lib/supabase.js';
import { hasItems, hasProgram, normProgram } from '../lib/workoutPlan.js';
import { LEVELS, singleBody, summaryOf } from '../lib/wk.js';

// ---------- Бібліотека програм тренувань (тренер) ----------
function Library() {
  const { t } = useI18n();
  const L = useL();
  const { section } = useContent();
  const [rows, setRows] = useState(null);
  const [stu, setStu] = useState({});
  const [f, setF] = useState('all');
  const load = useCallback(async () => {
    const [a, b] = await Promise.all([
      supabase.from('wk_programs').select('*').order('created_at', { ascending: false }),
      supabase.from('wk_program_students').select('program_id, student_id')
    ]);
    setRows(a.error ? [] : a.data || []);
    const m = {};
    ((b.data) || []).forEach((x) => { m[x.program_id] = (m[x.program_id] || 0) + 1; });
    setStu(m);
  }, []);
  useEffect(() => { load(); }, [load]);
  const list = (rows || []).filter((p) => f === 'all' || (f === 'sec' ? !!p.section_id : !p.section_id));
  return (
    <main className="page wide">
      <TopBar title={t('tp.libTitle')} />
      <div className="wp-seg">
        {[['all', t('tp.fAll')], ['sec', t('tp.fSections')], ['ind', t('tp.fIndividual')]].map(([k, lb]) => <button key={k} type="button" className={f === k ? 'on' : ''} onClick={() => setF(k)}>{lb}</button>)}
      </div>
      <Link to="/admin/wk/new" className="btn-primary" style={{ textAlign: 'center' }}>+ {t('tp.newProgram')}</Link>
      {rows === null && <p className="muted">…</p>}
      {list.map((p) => {
        const sec = p.section_id ? section(p.section_id) : null;
        return (
          <div key={p.id} className="wp-glass wk-card">
            <div className="wk-top">
              <span className={'wk-lv ' + p.level}>{t('tp.lv.' + p.level)}</span>
              {!p.published && <span className="wk-tag">{t('content.draft')}</span>}
              <span className="wk-sp" />
              <span className="muted small">{p.kind === 'plan' ? `${t('tp.weeksN', { n: p.n_weeks })} · ${t('tp.workoutsN', { n: p.n_workouts })}` : p.est_min ? t('wp.minAbout', { n: p.est_min }) : ''}</span>
            </div>
            <b className="wk-title">{p.title}</b>
            <div className="chips">{(p.zones || []).map((z) => <span key={z} className="chip wk-zchip">{t('muscle.' + z)}</span>)}</div>
            <span className="muted small">{p.section_id ? `${t('tp.inSectionShort')}: ${sec ? L(sec.title) : '—'}` : `🔒 ${t('tp.onlyStudents', { n: stu[p.id] || 0 })}`}</span>
            <Link to={`/admin/wk/${p.id}`} className="btn-ghost wk-btn">{t('tp.edit')}</Link>
          </div>
        );
      })}
      {rows && !list.length && <p className="muted">{t('tp.libEmpty')}</p>}
    </main>
  );
}

// ---------- Редактор програми ----------
function Editor({ id }) {
  const { t } = useI18n();
  const nav = useNavigate();
  const { user } = useAuth();
  const isNew = id === 'new';
  const [title, setTitle] = useState('');
  const [level, setLevel] = useState('mid');
  const [zones, setZones] = useState([]);
  const [kind, setKind] = useState('single');
  const [pub, setPub] = useState(true);
  const [who, setWho] = useState('section');
  const [sid, setSid] = useState('');
  const [stu, setStu] = useState([]);
  const [people, setPeople] = useState([]);
  const [q, setQ] = useState('');
  const [w, setW] = useState({ items: [] });
  const [pg, setPg] = useState(normProgram(null));
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(isNew);
  useEffect(() => {
    supabase.from('profiles').select('id, full_name, email, role').order('full_name').then(({ data }) => setPeople((data || []).filter((x) => x.role !== 'admin')));
  }, []);
  useEffect(() => {
    if (isNew) return;
    (async () => {
      const [a, b, c] = await Promise.all([
        supabase.from('wk_programs').select('*').eq('id', id).maybeSingle(),
        supabase.from('wk_program_bodies').select('body').eq('program_id', id).maybeSingle(),
        supabase.from('wk_program_students').select('student_id').eq('program_id', id)
      ]);
      const p = a.data;
      if (!p) { setMsg(t('tp.notFound')); setReady(true); return; }
      setTitle(p.title); setLevel(p.level); setZones(p.zones || []); setPub(p.published !== false);
      setWho(p.section_id ? 'section' : ((c.data || []).length ? 'students' : 'section')); setSid(p.section_id || '');
      setStu((c.data || []).map((x) => x.student_id));
      const body = normProgram(b.data && b.data.body);
      if (p.kind === 'plan') { setKind('plan'); setPg(body); }
      else { setKind('single'); setW({ items: (body.workouts[0] && body.workouts[0].items) || [] }); }
      setReady(true);
    })();
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const flip = (list, x) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);
  const body = useMemo(() => (kind === 'plan' ? normProgram(pg) : singleBody(title.trim(), w.items)), [kind, pg, w, title]);
  const hasBody = kind === 'plan' ? hasProgram(pg) : hasItems(w);
  const okWho = who === 'section' ? !!sid : stu.length > 0;
  const ok = title.trim() && hasBody && okWho && !busy;
  const save = async () => {
    setBusy(true); setMsg('');
    const sm = summaryOf(body);
    const row = { title: title.trim().slice(0, 120), level, zones, section_id: who === 'section' ? sid : null, published: pub, ...sm, updated_at: new Date().toISOString() };
    let pid = isNew ? null : id;
    if (isNew) {
      const r = await supabase.from('wk_programs').insert({ ...row, created_by: user && user.id }).select('id').single();
      if (r.error) { setBusy(false); setMsg(`${r.error.code || ''} ${r.error.message}`); return; }
      pid = r.data.id;
    } else {
      const r = await supabase.from('wk_programs').update(row).eq('id', pid);
      if (r.error) { setBusy(false); setMsg(`${r.error.code || ''} ${r.error.message}`); return; }
    }
    const b = await supabase.from('wk_program_bodies').upsert({ program_id: pid, body, updated_at: new Date().toISOString() });
    if (b.error) { setBusy(false); setMsg(`${b.error.code || ''} ${b.error.message}`); return; }
    await supabase.from('wk_program_students').delete().eq('program_id', pid);
    if (who === 'students' && stu.length) {
      const s = await supabase.from('wk_program_students').insert(stu.map((sidv) => ({ program_id: pid, student_id: sidv })));
      if (s.error) { setBusy(false); setMsg(`${s.error.code || ''} ${s.error.message}`); return; }
    }
    setBusy(false);
    nav('/admin/wk', { replace: true });
  };
  const del = async () => {
    if (!window.confirm(t('tp.deleteAsk'))) return;
    setBusy(true);
    const { error } = await supabase.from('wk_programs').delete().eq('id', id);
    setBusy(false);
    if (error) { setMsg(error.message); return; }
    nav('/admin/wk', { replace: true });
  };
  if (!ready) return <main className="page"><TopBar title="" to="/admin/wk" /></main>;
  const shown = people.filter((p) => !q.trim() || `${p.full_name || ''} ${p.email || ''}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <main className="page wide">
      <TopBar title={isNew ? t('tp.newProgram') : t('tp.editProgram')} to="/admin/wk" />
      <section className="card stack">
        <input className="field" maxLength={120} placeholder={t('wp.titlePh')} value={title} onChange={(e) => setTitle(e.target.value)} />
        <label className="muted small">{t('tp.level')}</label>
        <div className="wp-seg">{LEVELS.map((l) => <button key={l} type="button" className={level === l ? 'on' : ''} onClick={() => setLevel(l)}>{t('tp.lv.' + l)}</button>)}</div>
        <label className="muted small">{t('tp.zonesLabel')}</label>
        <div className="chips">{GROUPS.map((g) => <button key={g.id} type="button" className={'chip' + (zones.includes(g.id) ? ' active' : '')} aria-pressed={zones.includes(g.id)} onClick={() => setZones(flip(zones, g.id))}>{t('muscle.' + g.id)}</button>)}</div>
        <label className="muted small">{t('tp.consistsOf')}</label>
        <div className="wp-seg">
          <button type="button" className={kind === 'single' ? 'on' : ''} onClick={() => setKind('single')}>{t('wp.kindWorkout')}</button>
          <button type="button" className={kind === 'plan' ? 'on' : ''} onClick={() => setKind('plan')}>{t('tp.kindWeeks')}</button>
        </div>
      </section>
      <section className="card stack">
        <b>{t('tp.whoSees')}</b>
        <div className="wp-seg">
          <button type="button" className={who === 'section' ? 'on' : ''} onClick={() => setWho('section')}>{t('tp.whoSection')}</button>
          <button type="button" className={who === 'students' ? 'on' : ''} onClick={() => setWho('students')}>{t('tp.whoStudents')}</button>
        </div>
        {who === 'section' ? (
          <>
            <p className="muted small">{t('tp.whoSectionHint')}</p>
            <PlanPicker onlySections cascade={false} sections={sid ? [sid] : []} onChange={(v) => setSid(v.sections.filter((x) => x !== sid).pop() || '')} />
          </>
        ) : (
          <>
            <p className="muted small">{t('tp.whoStudentsHint')}</p>
            <input className="field" value={q} placeholder={t('tp.searchStudent')} onChange={(e) => setQ(e.target.value)} />
            <div className="wk-strips">
              {shown.map((p) => {
                const on = stu.includes(p.id);
                return (
                  <button key={p.id} type="button" className={'wk-strip' + (on ? ' on' : '')} aria-pressed={on} onClick={() => setStu(flip(stu, p.id))}>
                    <span className="wk-strip-n">{p.full_name || p.email}<small>{p.full_name ? p.email : ''}</small></span>
                    <span className="wk-strip-ck">{on ? '✓' : ''}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </section>
      {kind === 'single' ? <WorkoutEditor value={w} onChange={setW} /> : <ProgramEditor value={pg} onChange={setPg} />}
      <label className="access-row"><input type="checkbox" checked={pub} onChange={(e) => setPub(e.target.checked)} /><span>{t('tp.published')}</span></label>
      {msg && <p className="tw-warn">{msg}</p>}
      <button type="button" className="btn-primary" disabled={!ok} onClick={save}>{t('wp.save')}</button>
      {!isNew && <button type="button" className="btn-danger" disabled={busy} onClick={del}>{t('tp.delete')}</button>}
    </main>
  );
}

export default function AdminWk() {
  const { id } = useParams();
  const { t } = useI18n();
  const { isAdmin } = useAuth();
  if (!isAdmin) return <main className="page"><TopBar title={t('tp.libTitle')} /></main>;
  return id ? <Editor key={id} id={id} /> : <Library />;
}
