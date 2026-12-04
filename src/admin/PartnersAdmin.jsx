import { useCallback, useEffect, useState } from 'react';
import TopBar from '../components/TopBar.jsx';
import Icon from '../components/Icon.jsx';
import EquipIcon from '../components/EquipIcon.jsx';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { useL } from '../lib/content.jsx';
import { useEquipment } from '../lib/equipment.jsx';

// Партнери: студії з посиланням і адресою, класи студії з потрібним інвентарем.
export default function PartnersAdmin() {
  const { t } = useI18n();
  const L = useL();
  const { isAdmin } = useAuth();
  const { list: equip } = useEquipment();
  const [studios, setStudios] = useState([]);
  const [classes, setClasses] = useState([]);
  const [open, setOpen] = useState('');
  const [err, setErr] = useState('');
  const [armed, setArmed] = useState('');
  const [newName, setNewName] = useState('');
  const [newCls, setNewCls] = useState('');

  const load = useCallback(async () => {
    const a = await supabase.from('studios').select('*').order('sort').order('created_at');
    const b = await supabase.from('studio_classes').select('*').order('sort').order('created_at');
    if (a.error) setErr(a.error.message);
    setStudios(a.data || []);
    setClasses(b.data || []);
  }, []);
  useEffect(() => { load(); }, [load]);
  if (!isAdmin) return <main className="page"><TopBar title={t('partners.title')} to="/" /><p className="muted">{t('students.noAccess')}</p></main>;

  const run = async (q) => {
    const { error } = await q;
    setErr(error ? (error.message || '') + (/column|schema/i.test(error.message || '') ? ' — ' + t('partners.runSql') : '') : '');
    await load();
  };
  const edit = (id, patch) => setStudios((x) => x.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  const saveStudio = (s) => run(supabase.from('studios').update({ name: s.name.trim() || s.name, url: (s.url || '').trim(), address: (s.address || '').trim() }).eq('id', s.id));
  const confirm = (k, fn) => { if (armed === k) { setArmed(''); fn(); } else { setArmed(k); setTimeout(() => setArmed((a) => (a === k ? '' : a)), 3000); } };
  const setClsLocal = (c, p) => setClasses((x) => x.map((k) => (k.id === c.id ? { ...k, ...p } : k)));
  const setCls = (c, p) => { setClsLocal(c, p); run(supabase.from('studio_classes').update(p).eq('id', c.id)); };
  const toggleEq = (c, id) => {
    const cur = c.equipment || [];
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
    setClasses((x) => x.map((k) => (k.id === c.id ? { ...k, equipment: next } : k)));
    run(supabase.from('studio_classes').update({ equipment: next }).eq('id', c.id));
  };

  return (
    <main className="page">
      <TopBar title={t('partners.title')} to="/" />
      <p className="muted small">{t('partners.hint')}</p>
      {err && <p className="err" role="alert">{err}</p>}
      {studios.map((s) => {
        const isOpen = open === s.id;
        const cls = classes.filter((c) => c.studio_id === s.id);
        return (
          <section key={s.id} className={'card studio' + (isOpen ? ' open' : '')}>
            <button type="button" className="studio-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? '' : s.id)}>
              <span className="studio-name">{s.name}</span>
              <span className="muted small">{cls.length}</span>
              <span className="fold-chev" aria-hidden="true"><Icon name="chevron" size={18} /></span>
            </button>
            {isOpen && (
              <div className="studio-body stack">
                <input className="field" value={s.name} maxLength={120} placeholder={t('sa.studioName')} onChange={(e) => edit(s.id, { name: e.target.value })} />
                <input className="field" type="url" inputMode="url" value={s.url || ''} placeholder={t('partners.url')} onChange={(e) => edit(s.id, { url: e.target.value })} />
                <input className="field" value={s.address || ''} maxLength={200} placeholder={t('partners.address')} onChange={(e) => edit(s.id, { address: e.target.value })} />
                <button type="button" className="btn-primary" onClick={() => saveStudio(s)}>{t('sa.save')}</button>
                <h3 className="h3">{t('partners.classes')}</h3>
                {cls.map((c) => (
                  <div key={c.id} className="pa-class">
                    <div className="studio-row">
                      <span className="studio-cls">{c.name}</span>
                      <button type="button" className={'btn-danger studio-del' + (armed === 'c' + c.id ? ' armed' : '')} onClick={() => confirm('c' + c.id, () => run(supabase.from('studio_classes').delete().eq('id', c.id)))}>
                        {armed === 'c' + c.id ? t('sa.deleteConfirm') : t('sa.delete')}
                      </button>
                    </div>
                    <span className="muted small">{t('wk.classType')}</span>
                    <div className="chips">
                      {[['', t('wk.typeNone')], ['strength', t('wk.tabS')], ['activity', t('wk.tabA')]].map(([k, lb]) => (
                        <button key={k || 'none'} type="button" className={'chip' + ((c.kind || '') === k ? ' active' : '')} onClick={() => setCls(c, { kind: k || null })}>{lb}</button>
                      ))}
                    </div>
                    {c.kind === 'strength' && (
                      <label className="drink-amt"><input type="number" inputMode="numeric" min="1" max="60" value={c.sets == null ? '' : c.sets} placeholder="12" onChange={(e) => setClsLocal(c, { sets: e.target.value })} onBlur={(e) => setCls(c, { sets: Math.max(1, Math.min(60, parseInt(e.target.value, 10) || 12)) })} /><span>{t('wk.setsPerClass')}</span></label>
                    )}
                    {c.kind === 'activity' && (
                      <div className="chips">
                        {[['m', t('wk.intM')], ['h', t('wk.intH')]].map(([k, lb]) => <button key={k} type="button" className={'chip' + ((c.intensity || 'm') === k ? ' active' : '')} onClick={() => setCls(c, { intensity: k })}>{lb}</button>)}
                      </div>
                    )}
                    <span className="muted small">{t('ss.equipment')}</span>
                    <div className="chips">
                      {equip.map((e) => (
                        <button key={e.id} type="button" className={'chip' + ((c.equipment || []).includes(e.id) ? ' active' : '')} onClick={() => toggleEq(c, e.id)}>
                          <EquipIcon item={e} size={18} /> {L(e.name) || e.id}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                <div className="row">
                  <input className="field" value={open === s.id ? newCls : ''} maxLength={120} placeholder={t('sa.className')} onChange={(e) => setNewCls(e.target.value)} />
                  <button type="button" className="btn-ghost" disabled={!newCls.trim()} onClick={async () => { await run(supabase.from('studio_classes').insert({ studio_id: s.id, name: newCls.trim(), sort: cls.length })); setNewCls(''); }}>{t('partners.addClass')}</button>
                </div>
                <button type="button" className={'btn-danger studio-del' + (armed === 'g' + s.id ? ' armed' : '')} onClick={() => confirm('g' + s.id, () => run(supabase.from('studios').delete().eq('id', s.id)))}>
                  {armed === 'g' + s.id ? t('sa.deleteConfirm') : t('partners.delete')}
                </button>
              </div>
            )}
          </section>
        );
      })}
      <section className="card stack">
        <h3 className="h3">{t('partners.add')}</h3>
        <input className="field" value={newName} maxLength={120} placeholder={t('sa.studioName')} onChange={(e) => setNewName(e.target.value)} />
        <button type="button" className="btn-primary" disabled={!newName.trim()} onClick={async () => { await run(supabase.from('studios').insert({ name: newName.trim(), sort: studios.length })); setNewName(''); }}>{t('partners.addBtn')}</button>
      </section>
    </main>
  );
}
