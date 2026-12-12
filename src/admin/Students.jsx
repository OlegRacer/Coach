import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import AccessPanel from './AccessPanel.jsx';
import StudentTraining from './StudentTraining.jsx';
import StudentWorkouts from './StudentWorkouts.jsx';
import StudentBody from './StudentBody.jsx';
import StudentSoreness from './StudentSoreness.jsx';
import StudentDiary from './StudentDiary.jsx';
import { TrainerPicker, NotePanel, StudioEditor } from './StudentExtra.jsx';
import TopBar from '../components/TopBar.jsx';
import Icon from '../components/Icon.jsx';
import { supabase } from '../lib/supabase.js';
import { avatarUrl } from '../lib/image.js';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { ConfirmButton } from './ContentCommon.jsx';
import { LEVELS, bodyOf, complete, bmr, round10, readLife, refreshLife } from '../lib/calories.js';

const NEW_DAYS = 3;
const IDLE_DAYS = 60; // не заходив стільки днів і не має чинного доступу → «неактивний'
const DAY = 864e5;

// Список зареєстрованих учнів для тренера. Нові реєстрації з'являються самі (Realtime).
export default function Students() {
  const { t, locale } = useI18n();
  const { ready, isAdmin, user: me } = useAuth();
  const [rows, setRows] = useState(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(null);
  const [isOwner, setIsOwner] = useState(false);
  const [ownerIds, setOwnerIds] = useState([]);
  const [armed, setArmed] = useState(null);
  const [accessRows, setAccessRows] = useState([]);
  const [exAccessRows, setExAccessRows] = useState([]);
  const [delErr, setDelErr] = useState(false);
  const [accessOpen, setAccessOpen] = useState(null);
  const [noteOpen, setNoteOpen] = useState(null);
  const [trainers, setTrainers] = useState([]);
  const [links, setLinks] = useState([]);
  const [notes, setNotes] = useState({});
  const [studios, setStudios] = useState([]);
  const [stLinks, setStLinks] = useState([]);
  const [classLinks, setClassLinks] = useState([]);
  const [classes, setClasses] = useState([]);
  const [studioOpen, setStudioOpen] = useState(null);
  const [filter, setFilter] = useState('all');
  const defSet = useRef(false);
  const [roleErr, setRoleErr] = useState(false);
  const [ownerErr, setOwnerErr] = useState('');
  const [tab, setTab] = useState('profile');
  const [coach, setCoach] = useState({});

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*, student_details(*)')
      .order('created_at', { ascending: false });
    if (error) setFailed(true);
    else {
      setFailed(false);
      setRows(data);
    }
    const acc = await supabase.from('section_access').select('student_id, section, expires_at');
    setAccessRows(acc.error ? [] : acc.data || []);
    const exa = await supabase.from('exercise_access').select('student_id, expires_at');
    setExAccessRows(exa.error ? [] : exa.data || []);
    const [tr, ln, nt] = await Promise.all([
      supabase.from('trainers').select('id, name, user_id').order('sort').order('created_at'),
      supabase.from('student_trainers').select('student_id, trainer_id'),
      supabase.from('student_notes').select('student_id, note')
    ]);
    setTrainers(tr.error ? [] : tr.data || []);
    const mt = !tr.error && (tr.data || []).find((x) => me && x.user_id === me.id);
    if (mt && !defSet.current) { defSet.current = true; setFilter(mt.id); }
    setLinks(ln.error ? [] : ln.data || []);
    setNotes(nt.error ? {} : Object.fromEntries((nt.data || []).map((x) => [x.student_id, x.note])));
    const [gs, gl, sl2, sls] = await Promise.all([
      supabase.from('studios').select('id, name').order('sort').order('created_at'),
      supabase.from('student_studios').select('student_id, studio_id'),
      supabase.from('student_classes').select('student_id, class_id'),
      supabase.from('studio_classes').select('*').order('sort').order('created_at')
    ]);
    setStudios(gs.error ? [] : gs.data || []);
    setStLinks(gl.error ? [] : gl.data || []);
    setClassLinks(sl2.error ? [] : sl2.data || []);
    setClasses(sls.error ? [] : sls.data || []);
    const [own, ids] = await Promise.all([supabase.rpc('is_owner'), supabase.rpc('owner_ids')]);
    setOwnerErr(own.error ? `${own.error.code || ''} ${own.error.message || ''}`.trim() : '');
    setIsOwner(own.data === true);
    setOwnerIds(Array.isArray(ids.data) ? ids.data.map((x) => (typeof x === 'object' && x ? Object.values(x)[0] : x)) : []);
  }, []);

  const setRole = async (id, makeAdmin) => {
    const key = id + (makeAdmin ? ':on' : ':off');
    if (armed !== key) {
      setArmed(key);
      return;
    }
    setArmed(null);
    setRoleErr(false);
    const { error } = await supabase.rpc('set_admin_role', { target: id, make_admin: makeAdmin });
    if (error) setRoleErr(true);
    else load();
  };

  useEffect(() => { refreshLife(); }, []);
  useEffect(() => {
    if (!isAdmin) return undefined;
    load();
    const channel = supabase
      .channel('profiles-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'student_details' }, load)
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [isAdmin, load]);

  useEffect(() => {
    if (!isAdmin) return;
    supabase.from('coaching_access').select('student_id,expires_at').then(({ data, error }) => {
      if (!error) setCoach(Object.fromEntries((data || []).map((r) => [r.student_id, r.expires_at])));
    });
  }, [isAdmin, open]);

  const fmt = (iso) => (iso ? new Date(iso).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' }) : '—');
  const isNew = (iso) => Date.now() - new Date(iso).getTime() < NEW_DAYS * 86400000;

  const myTrainerIds = (sid) => links.filter((l) => l.student_id === sid).map((l) => l.trainer_id);
  const allStudents = (rows || []).filter((r) => r.role !== 'admin');
  const countFor = (f) =>
    f === 'all' ? allStudents.length : f === 'none' ? allStudents.filter((x) => !myTrainerIds(x.id).length).length : allStudents.filter((x) => myTrainerIds(x.id).includes(f)).length;
  // Неактивний: давно не заходив (або ніколи, відлік від реєстрації) і без чинного доступу.
  const hasActiveAccess = (id) =>
    [...accessRows, ...exAccessRows].some((r) => r.student_id === id && new Date(r.expires_at).getTime() > Date.now());
  const idleDays = (x) => Math.floor((Date.now() - new Date(x.last_seen_at || x.created_at).getTime()) / DAY);
  const isIdle = (x) => x.role !== 'admin' && idleDays(x) >= IDLE_DAYS && !hasActiveAccess(x.id);
  const idleList = allStudents.filter(isIdle);

  const removeFiles = async (x) => {
    try {
      const det = Array.isArray(x.student_details) ? x.student_details[0] : x.student_details;
      if (det && det.photo_path) await supabase.storage.from('avatars').remove([det.photo_path]);
      const bp = await supabase.storage.from('body').list(x.id, { limit: 1000 });
      if (bp.data && bp.data.length) await supabase.storage.from('body').remove(bp.data.map((f) => `${x.id}/${f.name}`));
      const { data } = await supabase.storage.from('payments').list(x.id, { limit: 1000 });
      if (data && data.length) await supabase.storage.from('payments').remove(data.map((f) => `${x.id}/${f.name}`));
    } catch {
      /* файли, що лишились, прибере сторінка «Пам'ять» */
    }
  };
  const deleteStudents = async (list) => {
    setDelErr(false);
    for (const x of list) {
      await removeFiles(x);
      const { error } = await supabase.rpc('delete_student', { p_id: x.id });
      if (error) setDelErr(true);
    }
    setOpen(null);
    load();
  };

  const students = allStudents.filter((x) =>
    filter === 'idle' ? isIdle(x) : filter === 'all' ? true : filter === 'none' ? !myTrainerIds(x.id).length : myTrainerIds(x.id).includes(filter)
  );
  const admins = (rows || []).filter((r) => r.role === 'admin');

  // Калорії учня за формулою Міффліна — Сан Жеора (дані з анкети, активність — як обрав сам учень)
  const calOf = (det) => {
    const b = bodyOf(det);
    if (!complete(b)) return null;
    const base = bmr(b);
    const cid = det && det.cal_level;
    const lv = readLife().opts.find((o) => o.id === cid) || LEVELS.find((l) => l.id === cid);
    const tdee = lv ? base * lv.k : 0;
    const goals = (det && det.goals) || [];
    let goal = null;
    if (tdee && goals.includes('lose_weight')) goal = { k: 'lose', v: Math.max(round10(tdee * 0.85), round10(base)) };
    else if (tdee && goals.includes('muscle')) goal = { k: 'gain', v: round10(tdee * 1.1) };
    return { base, lv, tdee, goal, age: new Date().getFullYear() - b.year, b };
  };
  const num = (n) => Math.round(n).toLocaleString(locale);
  const detOf = (s) => (Array.isArray(s.student_details) ? s.student_details[0] : s.student_details);

  if (!ready) return <main className="page" />;

  if (!isAdmin) {
    return (
      <main className="page">
        <TopBar title={t('students.title')} />
        <p className="muted">{t('students.noAccess')}</p>
      </main>
    );
  }

  const current = open ? students.concat(allStudents).find((x) => x.id === open) : null;
  if (current) {
    const s = current;
    const det = detOf(s);
    const filled = det && det.completed_at;
    const fullName = filled ? [det.first_name, det.last_name].filter(Boolean).join(' ') : '';
    const cal = calOf(det);
    const myStudios = studios.filter((g) => stLinks.some((l) => l.student_id === s.id && l.studio_id === g.id));
    const myClasses = classes.filter((x) => classLinks.some((l) => l.student_id === s.id && l.class_id === x.id));
    const coachOn = !!coach[s.id] && new Date(coach[s.id]) > new Date();
    const tabs = [['profile', t('students.tabProfile')], ['cal', t('students.tabCal')], ['train', t('wk.title')], ['body', t('body.title')], ['sore', t('sore.coachTab')], ...(coachOn ? [['coach', t('coach.tab')]] : []), ['manage', t('students.tabManage')]];
    const goalsList = (det && det.goals) || [];
    return (
      <main className="page">
        <TopBar title={t('students.title')} />
        <button type="button" className="btn-ghost btn-small sd-back" onClick={() => { setOpen(null); setTab('profile'); }}>
          <Icon name="back" size={16} /> {t('students.title')}
        </button>
        <div className="card stack sd">
          <div className="sd-top">
            <span className="avatar small-av" aria-hidden="true">
              {(det && det.photo_path) || s.avatar_url ? <img src={det && det.photo_path ? avatarUrl(det.photo_path) : s.avatar_url} alt="" referrerPolicy="no-referrer" /> : <Icon name="user" size={22} />}
            </span>
            <div className="student-main">
              <div className="row">
                <span className="list-title">{fullName || s.full_name || s.email}</span>
                {isNew(s.created_at) && <span className="badge-new">{t('students.new')}</span>}
                {isIdle(s) && <span className="badge-idle">{t('students.idleBadge', { n: idleDays(s) })}</span>}
              </div>
              <span className="muted small">{s.provider}{s.email ? ` · ${s.email}` : ''}</span>
            </div>
          </div>
          <Link to={`/admin/chat/${s.id}`} className="btn-primary sd-msg"><Icon name="chat" size={18} /> {t('students.message')}</Link>
          <div className="sd-tabs" role="tablist">
            {tabs.map(([id, label]) => (
              <button type="button" role="tab" key={id} aria-selected={tab === id} className={'sd-tab' + (tab === id ? ' on' : '')} onClick={() => setTab(id)}>{label}</button>
            ))}
          </div>

          {tab === 'profile' && (
            <>
              {!filled && <p className="muted small">{t('students.noDetails')}</p>}
              {coachOn && det && (cal || det.gender) && (
                <div className="sd-box">
                  <div className="sd-lbl">{t('students.blkForm')}</div>
                  <div className="sd-grid">
                    <div><span className="sd-k">{t('ob.gender.label')}</span><b>{det.gender ? t(`ob.gender.${det.gender}`) : '—'}</b></div>
                    <div><span className="sd-k">{t('ob.height')}</span><b>{det.height_cm ? det.height_cm : '—'}</b></div>
                    <div><span className="sd-k">{t('ob.weight')}</span><b>{det.weight_kg ? det.weight_kg : '—'}</b></div>
                    <div><span className="sd-k">{t('students.age')}</span><b>{det.birth_year ? new Date().getFullYear() - det.birth_year : '—'}</b></div>
                  </div>
                </div>
              )}
              {(goalsList.length > 0 || (det && det.limitations)) && (
                <div className="sd-box">
                  <div className="sd-lbl">{t('students.blkGoals')}</div>
                  {goalsList.length > 0 && <div className="sd-chips">{goalsList.map((g) => <span className="sd-chip" key={g}>{t(`ob.goal.${g}`)}</span>)}</div>}
                  {det.limitations && <p className="small"><b>{t('students.limitations')}:</b> {det.limitations}</p>}
                </div>
              )}
              {(det && (det.studio_other || myStudios.length > 0 || myClasses.length > 0)) && (
                <div className="sd-box">
                  <div className="sd-lbl">{t('students.studios')}</div>
                  <div className="sd-chips">
                    {det.studio_other ? <span className="sd-chip">{t('ob.studio.other')}</span> : myStudios.map((g) => <span className="sd-chip" key={g.id}>{g.name}</span>)}
                    {!det.studio_other && myClasses.map((x) => <span className="sd-chip" key={x.id}>{x.name}</span>)}
                  </div>
                </div>
              )}
              <p className="muted small">{t('students.registered', { date: fmt(s.created_at) })}<br />{t('students.lastSeen', { date: fmt(s.last_seen_at) })}</p>
              {det && det.consent_at && <p className="muted small">{t('students.consent', { date: fmt(det.consent_at) })}</p>}
            </>
          )}

          {tab === 'cal' && (
            <>
              {!cal && <p className="muted small">{t('students.calNoData')}</p>}
              {cal && (
                <>
                  <div className="sd-box">
                    <div className="sd-lbl">{cal.tdee ? t('students.calDay') : t('cal.baseTitle')}</div>
                    <div className="sd-nums">
                      <div><b className="sd-big">{num(cal.tdee || cal.base)}</b><span className="sd-k">{t('cal.unit')} · {cal.tdee ? t('students.calKeep') : t('cal.baseTitle')}</span></div>
                      {cal.goal && <div><b className="sd-big warm">{num(cal.goal.v)}</b><span className="sd-k">{t('cal.unit')} · {t(`students.cal.${cal.goal.k}`)}</span></div>}
                    </div>
                  </div>
                  <div className="sd-box">
                    <div className="sd-lbl">{t('students.calActivity')}{cal.lv && !cal.lv.title ? ` · ${LEVELS.indexOf(cal.lv) + 1} / ${LEVELS.length}` : ''}</div>
                    {cal.lv && cal.lv.title ? null : <div className="sd-steps">{LEVELS.map((l, i) => <i key={l.id} className={cal.lv && i <= LEVELS.indexOf(cal.lv) ? 'on' : ''} />)}</div>}
                    {cal.lv ? (
                      <>
                        <b>{cal.lv.title ? (cal.lv.title[locale] || cal.lv.title.uk) : t(`cal.lv.${cal.lv.id}`)} · ×{cal.lv.k}</b>
                        <span className="muted small">{cal.lv.title ? (cal.lv.hint[locale] || cal.lv.hint.uk) : t(`cal.lv.${cal.lv.id}.d`)}</span>
                        {cal.lv.title && <span className="muted small">{t('students.calBaseOnly')}</span>}
                      </>
                    ) : (
                      <span className="muted small">{t('students.calNoLevel')}</span>
                    )}
                  </div>
                  <div className="sd-box">
                    <div className="sd-lbl">{t('students.calCalc')}</div>
                    <div className="sd-line"><span>{t('cal.base')}</span><b>{num(cal.base)}</b></div>
                    {cal.lv && <div className="sd-line"><span>{t('students.calK')}</span><b>×{cal.lv.k}</b></div>}
                    {cal.goal && <div className="sd-line"><span>{t('students.calGoal')}</span><b>{cal.goal.k === 'lose' ? '−15%' : '+10%'}</b></div>}
                  </div>
                  <p className="muted small">{t('students.calSource')}</p>
                </>
              )}
            </>
          )}

          {tab === 'train' && <><StudentTraining studentId={s.id} coaching={coachOn} /><StudentWorkouts studentId={s.id} coaching={coachOn} /></>}
          {tab === 'body' && <StudentBody studentId={s.id} details={det} coaching={coachOn} />}
          {tab === 'sore' && <StudentSoreness studentId={s.id} />}
          {tab === 'coach' && coachOn && (
            <>
              <p className="muted small">{t('coach.until', { date: new Date(coach[s.id]).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' }) })}</p>
              <StudentDiary studentId={s.id} />
            </>
          )}
          {tab === 'manage' && (
            <div className="stack">
              {armed === s.id + ':on' && <p className="small warn">{t('students.makeAdminConfirm')}</p>}
              <div className="sd-actions">
                <button type="button" className="btn-danger btn-small" onClick={() => setAccessOpen(accessOpen === s.id ? null : s.id)}>{t('students.openAccess')}</button>
                <button type="button" className="btn-ghost btn-small" onClick={() => setStudioOpen(studioOpen === s.id ? null : s.id)}>{t('students.studios')}</button>
                <button type="button" className="btn-ghost btn-small" onClick={() => setNoteOpen(noteOpen === s.id ? null : s.id)}>{t('students.note')}{notes[s.id] ? ' •' : ''}</button>
                {isOwner && (
                  <button type="button" className={'btn-ghost btn-small' + (armed === s.id + ':on' ? ' armed' : '')} onClick={() => setRole(s.id, true)}>
                    <Icon name="shield" size={16} /> {t('students.makeAdmin')}
                  </button>
                )}
              </div>
              {accessOpen === s.id && <AccessPanel student={s} rows={accessRows.filter((r) => r.student_id === s.id)} onChanged={load} />}
              {studioOpen === s.id && <StudioEditor student={s} studios={studios} classes={classes} links={stLinks} classLinks={classLinks} other={det && det.studio_other} onChanged={load} />}
              <TrainerPicker student={s} trainers={trainers} mine={myTrainerIds(s.id)} onChanged={load} />
              {noteOpen === s.id && <NotePanel student={s} note={notes[s.id]} onChanged={load} />}
              <ConfirmButton label={t('students.deleteAccount')} confirmLabel={t('students.deleteConfirm')} onConfirm={() => deleteStudents([s])} />
            </div>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="page">
      <TopBar title={t('students.title')} />
      {(trainers.length > 0 || idleList.length > 0) && (
        <div className="chips filter-row" role="group" aria-label={t('students.trainers')}>
          {[{ id: 'all', name: t('students.filterAll') }, ...trainers, ...(trainers.length ? [{ id: 'none', name: t('students.filterNone') }] : []), ...(idleList.length ? [{ id: 'idle', name: t('students.filterIdle') }] : [])].map((x) => (
            <button type="button" key={x.id} className={'chip' + (filter === x.id ? ' active' : '')} aria-pressed={filter === x.id} onClick={() => setFilter(x.id)}>
              {x.name} · {x.id === 'idle' ? idleList.length : countFor(x.id)}
            </button>
          ))}
        </div>
      )}
      {filter === 'idle' && students.length > 0 && (
        <div className="card stack">
          <span className="muted small">{t('students.idleHint', { n: IDLE_DAYS })}</span>
          <ConfirmButton label={t('students.deleteAllIdle', { n: students.length })} confirmLabel={t('students.deleteConfirm')} onConfirm={() => deleteStudents(students)} />
        </div>
      )}
      {delErr && <p className="err" role="alert">{t('students.deleteError')}</p>}
      {failed && <p className="err">{t('auth.error')}</p>}
      {rows && !allStudents.length && <p className="muted">{t('students.empty')}</p>}
      {rows && allStudents.length > 0 && !students.length && <p className="muted">{t('students.filterEmpty')}</p>}
      {roleErr && <p className="err" role="alert">{t('students.roleError')}</p>}
      {ownerErr && <p className="muted small">{t('students.ownerSetup')} [{ownerErr}]</p>}
      <div className="list">
        {students.map((s) => {
          const raw = s.student_details;
          const det = Array.isArray(raw) ? raw[0] : raw;
          const filled = det && det.completed_at;
          const fullName = filled ? [det.first_name, det.last_name].filter(Boolean).join(' ') : '';
          const cal = calOf(det);
          const tn = trainers.filter((x) => myTrainerIds(s.id).includes(x.id)).map((x) => x.name);
          return (
            <div key={s.id} className="student">
              <button type="button" className="student-head" onClick={() => { setOpen(s.id); setTab('profile'); }}>
                <span className="avatar small-av" aria-hidden="true">
                  {(det && det.photo_path) || s.avatar_url ? <img src={det && det.photo_path ? avatarUrl(det.photo_path) : s.avatar_url} alt="" referrerPolicy="no-referrer" /> : <Icon name="user" size={22} />}
                </span>
                <div className="student-main">
                  <div className="row">
                    <span className="list-title">{fullName || s.full_name || s.email}</span>
                    {isNew(s.created_at) && <span className="badge-new">{t('students.new')}</span>}
                    {isIdle(s) && <span className="badge-idle">{t('students.idleBadge', { n: idleDays(s) })}</span>}
                  </div>
                  <span className="muted small">
                    {s.provider}
                    {s.email ? ` · ${s.email}` : ''}
                  </span>
                  <div className="sd-chips">
                    {cal ? <span className="sd-chip kc">{num(cal.tdee || cal.base)} {t('cal.unit')}</span> : <span className="sd-chip dim">{t('students.calNoData')}</span>}
                    {cal && cal.lv && <span className="sd-chip">{t(`cal.lv.${cal.lv.id}`)}</span>}
                    {tn.map((n) => <span className="sd-chip" key={n}>{n}</span>)}
                  </div>
                </div>
                <Icon name="chevron" size={18} />
              </button>
            </div>
          );
        })}
      </div>

      {admins.length > 0 && (
        <>
          <h2 className="h2 section-title">{t('students.admins')}</h2>
          <div className="list">
            {admins.map((a) => {
              const owner = ownerIds.includes(a.id);
              return (
                <div key={a.id} className="student">
                  <div className="student-head" style={{ cursor: 'default' }}>
                    <span className="avatar small-av" aria-hidden="true">
                      {a.avatar_url ? <img src={a.avatar_url} alt="" referrerPolicy="no-referrer" /> : <Icon name="user" size={22} />}
                    </span>
                    <div className="student-main">
                      <div className="row">
                        <span className="list-title">{a.full_name || a.email}</span>
                        <span className="badge-new">{owner ? t('students.owner') : t('students.adminBadge')}</span>
                      </div>
                      <span className="muted small">{a.email}</span>
                    </div>
                  </div>
                  {isOwner && !owner && (
                    <div className="student-details">
                      <button type="button" className="btn-ghost" onClick={() => setRole(a.id, false)}>
                        {armed === a.id + ':off' ? t('students.removeAdminConfirm') : t('students.removeAdmin')}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </main>
  );
}
