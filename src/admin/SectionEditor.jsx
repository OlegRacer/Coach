import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import TopBar from '../components/TopBar.jsx';
import Icon from '../components/Icon.jsx';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { useContent, useL, mediaUrl } from '../lib/content.jsx';
import { GROUPS } from '../lib/muscles.js';
import PlanPicker from './PlanPicker.jsx';
import { Thumb } from '../pages/Section.jsx';
import AudiencePicker from './AudiencePicker.jsx';
import { ConfirmButton, COLORS, LangField } from './ContentCommon.jsx';
import Fold from './Fold.jsx';
import { useUi } from '../lib/ui.jsx';
import { SECTION_ICONS, iconKey, iconUrl } from '../components/SectionIcon.jsx';

// Редактор розділу: назва, підпис, іконка, колір, публікація, а також вправи розділу.
export default function SectionEditor() {
  const { light } = useUi();
  const { sid } = useParams();
  const { t } = useI18n();
  const L = useL();
  const nav = useNavigate();
  const { ready, isAdmin } = useAuth();
  const { section, exercisesOf, exercise, childrenOf, chainOf, reload } = useContent();
  const sec = section(sid);
  const [f, setF] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [pickOpen, setPickOpen] = useState(false);

  useEffect(() => {
    if (sec && !f) setF({ title: sec.title, hint: sec.hint, icon: sec.icon, color: sec.color, published: sec.published, audience: sec.audience || [], free: !!sec.free, is_program: !!sec.is_program, zones: sec.zones || [], program_level: sec.program_level || null, program_exercises: sec.program_exercises || [], program_sets: sec.program_sets || {}, days_per_week: sec.days_per_week || '' });
  }, [sec, f]);

  if (!ready) return <main className="page" />;
  if (!isAdmin) return <main className="page"><TopBar title={t('content.title')} to="/admin/content" /><p className="muted">{t('students.noAccess')}</p></main>;
  if (!sec || !f) return <main className="page"><TopBar title={t('content.title')} to="/admin/content" /><p className="muted">{t('section.empty')}</p></main>;

  const items = exercisesOf(sid);
  const subs = childrenOf(sid);
  const parent = chainOf(sid).slice(-2, -1)[0];
  const back = '/';
  const fail = (e) => setErr(e ? `${e.code || ''} ${e.message || ''}`.trim() : '');
  const set = (k, v) => {
    setSaved(false);
    setF((x) => ({ ...x, [k]: v }));
  };

  const save = async () => {
    setBusy(true);
    const { error } = await supabase.from('content_sections').update({ ...f, days_per_week: f.is_program && f.days_per_week ? Math.min(7, Math.max(1, parseInt(f.days_per_week, 10) || 1)) : null, updated_at: new Date().toISOString() }).eq('id', sid);
    setBusy(false);
    fail(error);
    if (!error) {
      setSaved(true);
      reload();
    }
  };

  const del = async () => {
    const { error } = await supabase.from('content_sections').delete().eq('id', sid);
    if (error) return fail(error);
    await reload();
    nav(parent ? `/section/${parent.id}` : '/');
  };

  return (
    <main className="page">
      <TopBar title={L(sec.title) || t('content.title')} to={back} />
      {parent && (
        <p className="muted small crumbs">
          {chainOf(sid).slice(0, -1).map((a) => (
            <Link key={a.id} to={`/admin/content/${a.id}`} className="link-btn">{L(a.title) || a.id} ›</Link>
          ))}
        </p>
      )}
      {err && <p className="err" role="alert">{err}</p>}

      <Fold title={t('content.fieldTitle')} summary={L(f.title)}>
          <LangField label={t('content.fieldTitle')} value={f.title} onChange={(v) => set('title', v)} maxLength={80} />
          <LangField label={t('content.fieldHint')} value={f.hint} onChange={(v) => set('hint', v)} maxLength={120} />

      </Fold>
      <Fold title={t('content.icon')} defaultOpen={false}>
          <span className="muted small">{t('content.icon')}</span>
          <div className="chips">
            {SECTION_ICONS.map((n) => (
              <button type="button" key={n} className={'chip icon-chip' + (iconKey(f.icon) === n ? ' active' : '')} aria-label={n} aria-pressed={iconKey(f.icon) === n} onClick={() => set('icon', n)}>
                <img className="sec-ic" src={iconUrl(n, light)} alt="" width="44" height="44" draggable={false} />
              </button>
            ))}
          </div>
          {!iconKey(f.icon) && <span className="muted small">{t('content.color')}</span>}
          {!iconKey(f.icon) && <div className="chips">
            {COLORS.map((c) => (
              <button type="button" key={c} className={'swatch' + (f.color === c ? ' on' : '')} style={{ background: c }} aria-label={c} aria-pressed={f.color === c} onClick={() => set('color', c)} />
            ))}
          </div>}

      </Fold>
      <Fold title={t('content.published')} summary={f.published ? t('content.publishedOn') : t('content.publishedOff')} defaultOpen={false}>
          <label className="access-row">
            <input type="checkbox" checked={f.published} onChange={(e) => set('published', e.target.checked)} />
            <span>
              {t('content.published')}
              <small>{f.published ? t('content.publishedOn') : t('content.publishedOff')}</small>
            </span>
          </label>
          {f.published && <AudiencePicker value={f.audience} onChange={(v) => set('audience', v)} />}
          <label className="access-row">
            <input type="checkbox" checked={f.free} onChange={(e) => set('free', e.target.checked)} />
            <span>
              {t('content.free')}
              <small>{t('content.freeSectionHint')}</small>
            </span>
          </label>
      </Fold>
      <Fold title={t('content.program')} summary={f.is_program ? '✓' : ''} defaultOpen={false}>
          <label className="access-row">
            <input type="checkbox" checked={f.is_program} onChange={(e) => set('is_program', e.target.checked)} />
            <span>
              {t('content.program')}
              <small>{t('content.programHint')}</small>
            </span>
          </label>
          {f.is_program && (
            <div className="stack">
              <span className="muted small">{t('content.programExercises')}{f.program_exercises.length > 0 ? ` · ${f.program_exercises.length}` : ''}</span>
              <button type="button" className="btn-ghost" aria-expanded={pickOpen} onClick={() => setPickOpen(!pickOpen)}>{pickOpen ? t('wp.hidePick') : '+ ' + t('content.programAdd')}</button>
              {pickOpen && (
                <div className="wp-pick">
                  <PlanPicker
                    hideEmpty
                    onPick={(e) => set('program_exercises', [...f.program_exercises, e.id])}
                    canSection={(x) => (chainOf(x.id)[0] || {}).id === (chainOf(sid)[0] || {}).id}
                    canExercise={(e) => e.section_id !== sid && !f.program_exercises.includes(e.id)}
                  />
                </div>
              )}
              {f.program_exercises.map((id, i) => {
                const e = exercise(id);
                const move = (d) => {
                  const a = [...f.program_exercises];
                  const j = i + d;
                  if (j < 0 || j >= a.length) return;
                  [a[i], a[j]] = [a[j], a[i]];
                  set('program_exercises', a);
                };
                const cfg = (f.program_sets && f.program_sets.__cfg) || {};
                const ps = f.program_sets[id] || {};
                const timed = ps.m === 't';
                const patch = (q) => set('program_sets', { ...f.program_sets, [id]: { ...ps, ...q } });
                return (
                  <div key={id} className="wp-prog">
                    <div className="wp-prog-head">
                      <span className="wp-prog-th ex-thumb">{e && e.preview && <Thumb src={mediaUrl(e.preview)} preview={e.preview} crop={e.preview_crop} />}</span>
                      <span className="wp-prog-title">{e ? L(e.title) : id}</span>
                      <button type="button" className="icon-btn" aria-label="↑" disabled={i === 0} onClick={() => move(-1)}>
                        <span style={{ display: 'inline-flex', transform: 'rotate(-90deg)' }}><Icon name="arrow" size={18} /></span>
                      </button>
                      <button type="button" className="icon-btn" aria-label="↓" disabled={i === f.program_exercises.length - 1} onClick={() => move(1)}>
                        <span style={{ display: 'inline-flex', transform: 'rotate(90deg)' }}><Icon name="arrow" size={18} /></span>
                      </button>
                      <button type="button" className="icon-btn trash-btn" aria-label={t('sa.delete')} onClick={() => { set('program_exercises', f.program_exercises.filter((x) => x !== id)); const { [id]: _d, ...rest } = f.program_sets; set('program_sets', rest); }}>
                        <Icon name="trash" size={20} />
                      </button>
                    </div>
                    <div className="wp-seg">
                      <button type="button" className={!timed ? 'on' : ''} aria-pressed={!timed} onClick={() => patch({ m: 'r' })}>{t('content.progModeReps')}</button>
                      <button type="button" className={timed ? 'on' : ''} aria-pressed={timed} onClick={() => patch({ m: 't' })}>{t('content.progModeTime')}</button>
                    </div>
                    <div className="wp-prog-in tri">
                      <label><span>{t('content.progSets')}</span><input className="field" inputMode="numeric" value={ps.s ?? ''} onChange={(ev) => patch({ s: ev.target.value.replace(/\D/g, '').slice(0, 2) })} /></label>
                      {timed ? (
                        <label><span>{t('content.progTime')}</span><input className="field" inputMode="numeric" value={ps.t ?? ''} onChange={(ev) => patch({ t: ev.target.value.replace(/\D/g, '').slice(0, 4) })} /></label>
                      ) : (
                        <label><span>{t('content.progReps')}</span><input className="field" maxLength={12} value={ps.r ?? ''} onChange={(ev) => patch({ r: ev.target.value })} /></label>
                      )}
                      <label><span>{t('tp.restLabel')}</span><input className="field" inputMode="numeric" placeholder={String(cfg.rest != null ? cfg.rest : 45)} value={ps.rest ?? ''} onChange={(ev) => patch({ rest: ev.target.value.replace(/\D/g, '').slice(0, 3) })} /></label>
                    </div>
                  </div>
                );
              })}
              {(() => {
                const cfg = (f.program_sets && f.program_sets.__cfg) || {};
                const setCfg = (q) => set('program_sets', { ...f.program_sets, __cfg: { ...cfg, ...q } });
                return (
                <div className="wp-prog">
                  <div className="row between">
                    <span><b>{t('wp.auto')}</b><br /><small className="muted">{t('tp.autoDefault')}</small></span>
                    <button type="button" className={'wp-sw' + (cfg.auto ? ' on' : '')} role="switch" aria-checked={!!cfg.auto} aria-label={t('wp.auto')} onClick={() => setCfg({ auto: !cfg.auto })} />
                  </div>
                  <label className="stack"><span className="muted small">{t('tp.restAll')}</span>
                    <input className="field" inputMode="numeric" placeholder="45" value={cfg.rest ?? ''} onChange={(ev) => setCfg({ rest: ev.target.value.replace(/\D/g, '').slice(0, 3) })} />
                  </label>
                </div>
                );
              })()}
              <small className="muted">{t('content.programExercisesHint')}</small>
            </div>
          )}
          {f.is_program && (
            <div className="stack">
              <span className="muted small">{t('tp.zonesLabel')}</span>
              <div className="chips">
                {GROUPS.map((g) => {
                  const on = (f.zones || []).includes(g.id);
                  return <button key={g.id} type="button" className={'chip' + (on ? ' active' : '')} aria-pressed={on} onClick={() => set('zones', on ? f.zones.filter((z) => z !== g.id) : [...(f.zones || []), g.id])}>{t('muscle.' + g.id)}</button>;
                })}
              </div>
              <small className="muted">{t('tp.zonesSecHint')}</small>
              <span className="muted small">{t('tp.levelLabel')}</span>
              <div className="chips">
                {['light', 'mid', 'hard'].map((lv) => <button key={lv} type="button" className={'chip' + (f.program_level === lv ? ' active' : '')} aria-pressed={f.program_level === lv} onClick={() => set('program_level', f.program_level === lv ? null : lv)}>{t('tp.lv.' + lv)}</button>)}
              </div>
            </div>
          )}
          {f.is_program && (
            <label className="stack">
              <span className="muted small">{t('content.daysPerWeek')}</span>
              <div className="chips">
                {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                  <button type="button" key={n} className={'chip' + (Number(f.days_per_week) === n ? ' active' : '')} aria-pressed={Number(f.days_per_week) === n} onClick={() => set('days_per_week', Number(f.days_per_week) === n ? '' : n)}>
                    {n}
                  </button>
                ))}
              </div>
              <small className="muted">{t('content.daysPerWeekHint')}</small>
            </label>
          )}
      </Fold>
      <button type="button" className="btn-primary" disabled={busy} onClick={save}>
          {saved ? t('content.saved') : t('content.save')}
      </button>

      <ConfirmButton label={t('content.deleteSection')} confirmLabel={t('content.deleteSectionSure', { n: items.length + subs.length })} onConfirm={del} />
    </main>
  );
}
