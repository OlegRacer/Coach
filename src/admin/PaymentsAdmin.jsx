import { useCallback, useEffect, useRef, useState } from 'react';
import { DETAILS, displayName } from '../lib/names.js';
import AudiencePicker from './AudiencePicker.jsx';
import { useSearchParams } from 'react-router-dom';
import TopBar from '../components/TopBar.jsx';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { useContent, useL, mediaUrl } from '../lib/content.jsx';
import { formatMoney } from '../lib/money.js';
import { useStudioData } from '../lib/studios.js';
import { ConfirmButton, LangField } from './ContentCommon.jsx';
import SectionTile from '../components/SectionIcon.jsx';
import Icon from '../components/Icon.jsx';
import { Thumb } from '../pages/Section.jsx';

const errText = (e) => (e ? `${e.code || ''} ${e.message || ''}`.trim() : '');

// Адмінка оплат: заявки «Я оплатив», пакети доступу, реквізити для переказу.
export default function PaymentsAdmin() {
  const { t } = useI18n();
  const { ready, isAdmin } = useAuth();
  const [params] = useSearchParams();
  const [tab, setTab] = useState(['requests', 'plans', 'settings'].includes(params.get('tab')) ? params.get('tab') : 'requests');
  const wantTab = params.get('tab');
  useEffect(() => {
    if (['requests', 'plans', 'settings'].includes(wantTab)) setTab(wantTab);
  }, [wantTab, params]);
  if (!ready) return <main className="page" />;
  if (!isAdmin) return <main className="page"><TopBar title={t('pay.admin')} /><p className="muted">{t('students.noAccess')}</p></main>;
  return (
    <main className="page">
      <TopBar title={t('pay.admin')} />
      <div className="chips">
        {['requests', 'plans', 'settings'].map((k) => (
          <button type="button" key={k} className={'chip' + (tab === k ? ' active' : '')} aria-pressed={tab === k} onClick={() => setTab(k)}>
            {t(`pay.tab.${k}`)}
          </button>
        ))}
      </div>
      {tab === 'requests' && <Requests />}
      {tab === 'plans' && <Plans />}
      {tab === 'settings' && <Settings />}
    </main>
  );
}

function Requests() {
  const { t, locale } = useI18n();
  const [sp] = useSearchParams();
  const focusId = sp.get('id') || '';
  const [flash, setFlash] = useState('');
  const L = useL();
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  const [reason, setReason] = useState({});
  const [proof, setProof] = useState({});

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('payment_requests')
      .select('*, student:profiles!payment_requests_student_id_fkey(full_name, email, ' + DETAILS + ')')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) setErr(errText(error));
    setRows(data || []);
  }, []);
  useEffect(() => {
    load();
  }, [load, focusId]);
  // Перехід із пуша: прокрутити до потрібної заявки й підсвітити її
  useEffect(() => {
    if (!focusId || !rows) return undefined;
    const el = document.getElementById('pay-' + focusId);
    if (!el) return undefined;
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    setFlash(focusId);
    const tm = setTimeout(() => setFlash(''), 3500);
    return () => clearTimeout(tm);
  }, [focusId, rows]);

  const approve = async (id) => {
    const { error } = await supabase.rpc('approve_payment', { request_id: id });
    setErr(errText(error));
    load();
  };
  const reject = async (id) => {
    const { error } = await supabase.rpc('reject_payment', { request_id: id, reason: reason[id] || '' });
    setErr(errText(error));
    load();
  };
  // Повне видалення: спершу файл зі сховища, потім запис. Видалення запису не чіпає вже виданий доступ.
  const removeAll = async (r) => {
    if (r.proof_path) {
      const { error } = await supabase.storage.from('payments').remove([r.proof_path]);
      if (error) return setErr(errText(error));
    }
    const { error } = await supabase.from('payment_requests').delete().eq('id', r.id);
    setErr(errText(error));
    load();
  };
  const removeProof = async (r) => {
    const { error } = await supabase.storage.from('payments').remove([r.proof_path]);
    if (error) return setErr(errText(error));
    const { error: e2 } = await supabase.from('payment_requests').update({ proof_path: '' }).eq('id', r.id);
    setErr(errText(e2));
    setProof((x) => ({ ...x, [r.id]: undefined }));
    load();
  };
  const showProof = async (r) => {
    const { data, error } = await supabase.storage.from('payments').createSignedUrl(r.proof_path, 600);
    if (error) return setErr(errText(error));
    setProof((x) => ({ ...x, [r.id]: data.signedUrl }));
  };

  if (!rows) return <p className="muted">…</p>;
  const pending = rows.filter((r) => r.status === 'pending');
  const done = rows.filter((r) => r.status !== 'pending');
  const card = (r) => (
    <div key={r.id} id={'pay-' + r.id} className={'card stack' + (flash === r.id ? ' pay-flash' : '')}>
      <div className="row between">
        <b>{displayName(r.student) || r.student_id}</b>
        <span className={'badge-status ' + r.status}>{t(`pay.status.${r.status}`)}</span>
      </div>
      <span className="muted small">
        {L(r.plan.title)} · {r.plan.challenge_id ? t('chal.title') : t('pay.days', { n: r.plan.days })} · {formatMoney(r.plan.price, r.plan.currency, locale)} · {new Date(r.created_at).toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
      </span>
      {r.note && <p className="body pre">{r.note}</p>}
      {r.proof_path && (proof[r.id] ? <img className="pay-proof" src={proof[r.id]} alt="" /> : <button type="button" className="btn-ghost" onClick={() => showProof(r)}>{t('pay.showProof')}</button>)}
      {r.status === 'rejected' && r.reject_reason && <span className="muted small">{r.reject_reason}</span>}
      {r.status !== 'pending' && r.proof_path && <ConfirmButton label={t('pay.delProof')} confirmLabel={t('pay.delConfirm')} className="btn-ghost" onConfirm={() => removeProof(r)} />}
      {r.status !== 'pending' && <ConfirmButton label={t('pay.delPayment')} confirmLabel={t('pay.delConfirm')} onConfirm={() => removeAll(r)} />}
      {r.status === 'pending' && (
        <>
          <input className="field" maxLength={500} placeholder={t('pay.rejectReason')} value={reason[r.id] || ''} onChange={(e) => setReason((x) => ({ ...x, [r.id]: e.target.value }))} />
          <button type="button" className="btn-primary" onClick={() => approve(r.id)}>{t('pay.approve')}</button>
          <ConfirmButton label={t('pay.reject')} onConfirm={() => reject(r.id)} />
        </>
      )}
    </div>
  );
  return (
    <div className="stack">
      {err && <p className="err" role="alert">{err}</p>}
      {!pending.length && <p className="muted">{t('pay.noPending')}</p>}
      {pending.map(card)}
      {done.length > 0 && <h2 className="h2 section-title">{t('pay.history')}</h2>}
      {done.map(card)}
    </div>
  );
}

const emptyPlan = () => ({ title: {}, description: {}, sections: [], exercises: [], studios: [], classes: [], days: '30', price: '', currency: 'TWD', active: false, audience: [], coaching: false, ai_food: false, ai_body: false, dyn: false });

// Вибір розділів і вправ для пакета: ті самі плитки, що в додатку, але з галочкою замість олівця.
// Галочка на розділі відкриває весь розділ; усередині можна відмітити окремі вправи.
function PlanPicker({ sections, exercises, onChange }) {
  const { t } = useI18n();
  const L = useL();
  const { rawSections, exercises: allEx } = useContent();
  const [cur, setCur] = useState(null);
  const byPos = (a, b) => (a.position || 0) - (b.position || 0);
  const kids = (id) => rawSections.filter((x) => (x.parent_id || null) === id).sort(byPos);
  const own = (id) => allEx.filter((e) => e.section_id === id).sort(byPos);
  const leaves = (id) => [...own(id), ...kids(id).flatMap((k) => leaves(k.id))];
  const chosenIn = (id) => leaves(id).filter((e) => exercises.includes(e.id)).length;
  const byId = Object.fromEntries(rawSections.map((x) => [x.id, x]));
  const covered = (id) => { for (let x = byId[id]; x; x = x.parent_id ? byId[x.parent_id] : null) if (sections.includes(x.id)) return true; return false; };
  const sec = cur ? byId[cur] : null;
  const flip = (list, id) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const tick = (on, dim) => <span className={'plan-tick' + (on ? ' on' : '') + (dim ? ' dim' : '')} aria-hidden="true">{on ? '✓' : ''}</span>;
  const lv = cur ? leaves(cur) : [];
  const allOn = lv.length > 0 && lv.every((e) => exercises.includes(e.id));
  const setAll = () => {
    const ids = lv.map((e) => e.id);
    onChange({ sections, exercises: allOn ? exercises.filter((x) => !ids.includes(x)) : [...new Set([...exercises, ...ids])] });
  };
  return (
    <div className="stack plan-pick">
      {sec && (
        <div className="row" style={{ alignItems: 'center', gap: 10 }}>
          <button type="button" className="btn-ghost btn-small" aria-label={t('signin.cancel')} onClick={() => setCur(sec.parent_id || null)}><Icon name="back" size={16} /></button>
          <b>{L(sec.title)}</b>
        </div>
      )}
      {cur && lv.length > 0 && !covered(cur) && (
        <div className="list-item" role="button" tabIndex={0} onClick={setAll}>
          <span className="list-main"><span className="muted small">{t('pay.selAll')}</span></span>
          {tick(allOn)}
        </div>
      )}
      <div className="list">
        {kids(cur).map((s) => {
          const n = chosenIn(s.id);
          const drill = kids(s.id).length > 0 || own(s.id).length > 0;
          const on = covered(s.id);
          return (
            <div key={s.id} className="list-item" role="button" tabIndex={0} onClick={() => drill && setCur(s.id)}>
              <SectionTile section={s} size={22} className="small-icon" />
              <span className="list-main">
                <span className="list-title">{L(s.title)}</span>
                {on ? <span className="muted small">{t('pay.wholeSection')}</span> : n > 0 && <span className="muted small">{t('pay.selected', { n })}</span>}
              </span>
              <span className="plan-tick-hit" onClick={(e) => { e.stopPropagation(); onChange({ sections: flip(sections, s.id), exercises }); }}>{tick(sections.includes(s.id), !sections.includes(s.id) && on)}</span>
              {drill ? <span className="muted"><Icon name="chevron" size={20} /></span> : null}
            </div>
          );
        })}
        {own(cur).map((e) => {
          const cov = cur ? covered(cur) : false;
          return (
            <div key={e.id} className="list-item" role="button" tabIndex={0} onClick={() => { if (!cov) onChange({ sections, exercises: flip(exercises, e.id) }); }}>
              <span className="ex-thumb">{e.preview && <Thumb src={mediaUrl(e.preview)} preview={e.preview} crop={e.preview_crop} />}</span>
              <span className="list-main"><span className="list-title">{L(e.title) || e.id}</span></span>
              {tick(cov || exercises.includes(e.id), cov)}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Plans() {
  const { t, locale } = useI18n();
  const [params] = useSearchParams();
  const L = useL();
  const sd = useStudioData(null);
  const [info, setInfo] = useState('');
  const [audOpen, setAudOpen] = useState(null);
  const [plans, setPlans] = useState(null);
  const [edit, setEdit] = useState(() => (params.get('new') ? emptyPlan() : null)); // {id|null, ...поля}
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const opened = useRef(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('access_plans').select('*').order('position').order('created_at');
    if (error) setErr(errText(error));
    setPlans(data || []);
    const eid = params.get('edit');
    const p = eid && !opened.current && (data || []).find((x) => x.id === eid);
    if (p) {
      opened.current = true;
      setEdit({ ...p, days: String(p.days), price: String(p.price) });
    }
  }, [params]);
  useEffect(() => {
    load();
  }, [load]);

  const save = async () => {
    const days = parseInt(edit.days, 10);
    const price = parseFloat(String(edit.price).replace(',', '.'));
    if ((!edit.sections.length && !(edit.exercises || []).length && !edit.coaching && !edit.ai_food && !edit.ai_body && !edit.dyn) || !(days > 0) || !(price >= 0)) return setErr(t('pay.planInvalid'));
    setBusy(true);
    setErr('');
    const row = { title: edit.title, description: edit.description, sections: edit.sections, exercises: edit.exercises || [], studios: edit.studios || [], classes: edit.classes || [], days, price, currency: (edit.currency || 'TWD').toUpperCase().slice(0, 3), active: edit.active, coaching: !!edit.coaching, ai_food: !!edit.ai_food, ai_body: !!edit.ai_body, dyn: !!edit.dyn, audience: edit.active ? edit.audience || [] : [] };
    const q = edit.id ? supabase.from('access_plans').update(row).eq('id', edit.id) : supabase.from('access_plans').insert({ ...row, position: (plans || []).length });
    const { error } = await q;
    setBusy(false);
    if (error) return setErr(errText(error));
    setEdit(null);
    load();
  };
  const del = async (id) => {
    const { error } = await supabase.from('access_plans').delete().eq('id', id);
    setErr(errText(error));
    setEdit(null);
    load();
  };
  const toggleIn = (key, id) =>
    setEdit((x) => ({ ...x, [key]: (x[key] || []).includes(id) ? x[key].filter((e) => e !== id) : [...(x[key] || []), id] }));
  const grantAudience = async (id) => {
    setErr('');
    setInfo('');
    const { data, error } = await supabase.rpc('grant_plan_audience', { p_plan: id });
    if (error) return setErr(errText(error));
    setInfo(t('pay.audienceGranted', { n: data }));
  };

  if (!plans) return <p className="muted">…</p>;
  if (edit) {
    return (
      <section className="card stack">
        {err && <p className="err" role="alert">{err}</p>}
        <LangField label={t('content.fieldTitle')} value={edit.title} onChange={(v) => setEdit({ ...edit, title: v })} maxLength={80} />
        <LangField label={t('content.fieldDescription')} value={edit.description} onChange={(v) => setEdit({ ...edit, description: v })} multiline maxLength={500} />
        <label className="access-row">
          <input type="checkbox" checked={!!edit.coaching} onChange={(e) => setEdit({ ...edit, coaching: e.target.checked })} />
          <span>{t('coach.planOpt')}<small>{t('coach.planOptHint')}</small></span>
        </label>
        {['ai_food', 'ai_body', 'dyn'].map((k) => (
          <label className="access-row" key={k}>
            <input type="checkbox" checked={!!edit[k]} onChange={(e) => setEdit({ ...edit, [k]: e.target.checked })} />
            <span>{t('feat.' + k)}<small>{t('feat.' + k + 'Hint')}</small></span>
          </label>
        ))}
        <details className="ex-pick ex-top">
          <summary>{t('pay.planPick')}{edit.sections.length + (edit.exercises || []).length > 0 ? ` · ${edit.sections.length + (edit.exercises || []).length}` : ''}</summary>
          <PlanPicker sections={edit.sections} exercises={edit.exercises || []} onChange={(v) => setEdit((x) => ({ ...x, ...v }))} />
        </details>
        {(sd.studios.length > 0) && (
          <>
            <span className="muted small">{t('pay.planAudience')}</span>
            <span className="muted small">{t('pay.planAudienceHint')}</span>
            <div className="chips">
              {sd.studios.map((g) => {
                const n = (edit.classes || []).filter((id) => sd.classes.some((c) => c.id === id && c.studio_id === g.id)).length;
                const on = (edit.studios || []).includes(g.id) || n > 0;
                return (
                  <button type="button" key={g.id} className={'chip' + (on ? ' active' : '')} aria-expanded={audOpen === g.id} onClick={() => setAudOpen(audOpen === g.id ? null : g.id)}>
                    {g.name}{n > 0 ? ` · ${n}` : ''} {audOpen === g.id ? '▴' : '▾'}
                  </button>
                );
              })}
            </div>
            {sd.studios.filter((g) => g.id === audOpen).map((g) => (
              <div key={g.id} className="chips">
                <button type="button" className={'chip chip-sub' + ((edit.studios || []).includes(g.id) ? ' active' : '')} aria-pressed={(edit.studios || []).includes(g.id)} onClick={() => toggleIn('studios', g.id)}>
                  {t('pay.allClasses')}
                </button>
                {sd.classes.filter((c) => c.studio_id === g.id).map((c) => (
                  <button type="button" key={c.id} className={'chip chip-sub' + ((edit.classes || []).includes(c.id) ? ' active' : '')} aria-pressed={(edit.classes || []).includes(c.id)} onClick={() => toggleIn('classes', c.id)}>
                    {c.name}
                  </button>
                ))}
              </div>
            ))}
          </>
        )}
        <div className="grid2">
          <label className="stack"><span className="muted small">{t('pay.planDays')}</span>
            <input className="field" inputMode="numeric" value={edit.days} onChange={(e) => setEdit({ ...edit, days: e.target.value.replace(/\D/g, '') })} /></label>
          <label className="stack"><span className="muted small">{t('pay.planPrice')}</span>
            <input className="field" inputMode="decimal" value={edit.price} onChange={(e) => setEdit({ ...edit, price: e.target.value.replace(/[^\d.,]/g, '') })} /></label>
          <label className="stack"><span className="muted small">{t('pay.planCurrency')}</span>
            <input className="field" maxLength={3} value={edit.currency} onChange={(e) => setEdit({ ...edit, currency: e.target.value.toUpperCase() })} /></label>
        </div>
        <label className="access-row">
          <input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} />
          <span>{t('pay.planActive')}<small>{edit.active ? t('pay.planActiveOn') : t('pay.planActiveOff')}</small></span>
        </label>
        {edit.active && <AudiencePicker value={edit.audience} onChange={(v) => setEdit({ ...edit, audience: v })} />}
        <button type="button" className="btn-primary" disabled={busy} onClick={save}>{t('content.save')}</button>
        <button type="button" className="btn-ghost" onClick={() => { setEdit(null); setErr(''); }}>{t('signin.cancel')}</button>
        {info && <p className="small" role="status">{info}</p>}
        {edit.id && ((edit.studios || []).length > 0 || (edit.classes || []).length > 0) && (
          <ConfirmButton label={t('pay.audienceGrant')} confirmLabel={t('pay.audienceConfirm')} className="btn-ghost" onConfirm={() => grantAudience(edit.id)} />
        )}
        {edit.id && <ConfirmButton label={t('pay.planDelete')} onConfirm={() => del(edit.id)} />}
      </section>
    );
  }
  return (
    <div className="stack">
      {err && <p className="err" role="alert">{err}</p>}
      <div className="list">
        {plans.map((p) => (
          <button type="button" key={p.id} className="list-item plan-row" onClick={() => setEdit({ ...p, days: String(p.days), price: String(p.price) })}>
            <span className="list-main">
              <span className="list-title">{L(p.title) || '—'}{!p.active && <span className="badge-draft">{t('content.draft')}</span>}</span>
              <span className="muted small">{t('pay.days', { n: p.days })} · {formatMoney(p.price, p.currency, locale)}</span>
            </span>
          </button>
        ))}
      </div>
      <button type="button" className="btn-primary" onClick={() => setEdit(emptyPlan())}>{t('pay.addPlan')}</button>
    </div>
  );
}

function Settings() {
  const { t } = useI18n();
  const [f, setF] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    supabase.from('payment_settings').select('*').eq('id', 1).maybeSingle().then(({ data, error }) => {
      if (error) setErr(errText(error));
      setF(data || { line_id: '', qr_path: '', instructions: {} });
    });
  }, []);

  const upload = async (file) => {
    if (!file) return;
    setBusy(true);
    const ext = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '');
    const path = `payment/qr-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from('content').upload(path, file, { contentType: file.type, cacheControl: '31536000' });
    setBusy(false);
    if (error) return setErr(errText(error));
    setSaved(false);
    setF((x) => ({ ...x, qr_path: path }));
  };
  const save = async () => {
    setBusy(true);
    const { error } = await supabase.from('payment_settings').upsert({ id: 1, line_id: f.line_id.trim(), qr_path: f.qr_path, instructions: f.instructions, updated_at: new Date().toISOString() });
    setBusy(false);
    setErr(errText(error));
    setSaved(!error);
  };
  if (!f) return <p className="muted">…</p>;
  return (
    <section className="card stack">
      {err && <p className="err" role="alert">{err}</p>}
      <label className="stack">
        <span className="muted small">LINE ID</span>
        <input className="field" maxLength={100} value={f.line_id} onChange={(e) => { setSaved(false); setF({ ...f, line_id: e.target.value }); }} />
      </label>
      <span className="muted small">{t('pay.qr')}</span>
      {f.qr_path && <img className="pay-qr" src={mediaUrl(f.qr_path)} alt="QR" />}
      <label className="btn-ghost file-btn">
        {busy ? t('content.uploading') : f.qr_path ? t('content.replaceFile') : t('content.uploadFile')}
        <input type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={busy} onChange={(e) => upload(e.target.files[0])} />
      </label>
      {f.qr_path && <button type="button" className="btn-ghost danger" onClick={() => { setSaved(false); setF({ ...f, qr_path: '' }); }}>{t('content.removeFile')}</button>}
      <LangField label={t('pay.instructions')} value={f.instructions} onChange={(v) => { setSaved(false); setF({ ...f, instructions: v }); }} multiline maxLength={1000} />
      <button type="button" className="btn-primary" disabled={busy} onClick={save}>{saved ? t('content.saved') : t('content.save')}</button>
    </section>
  );
}
