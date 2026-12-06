import { useState } from 'react';
import { useI18n } from '../i18n/index.jsx';
import { usePlates, savePlate, removePlate, setDefaultPlate, setUseCard } from '../lib/plates.js';

// Мій посуд: вибір, додавання, діаметр; перемикач «з карткою».
export default function PlatesBox({ sel, onSel, onSaved, startOpen = false }) {
  const { t } = useI18n();
  const s = usePlates();
  const [ed, setEd] = useState(startOpen ? { name: '', cm: '' } : null); // { id?, name, cm }
  const cur = sel || s.def || (s.list[0] && s.list[0].id) || '';
  const save = () => { if (ed) { const id = savePlate(ed); setEd(null); if (id && onSaved) onSaved(id); } };
  return (
    <div className="pb">
      <div className="pb-chips" role="group" aria-label={t('fc.dishes')}>
        {s.list.map((p) => (
          <button key={p.id} type="button" className={'chip' + (cur === p.id ? ' active' : '')} aria-pressed={cur === p.id} onClick={() => { onSel(p.id); setDefaultPlate(p.id); }}>{p.name} · {p.cm}</button>
        ))}
        <button type="button" className="chip" onClick={() => setEd({ name: '', cm: '' })}>+ {t('fc.addDish')}</button>
      </div>
      <label className="pb-card"><input type="checkbox" checked={s.card} onChange={(e) => setUseCard(e.target.checked)} /><span>{t('fc.withCard')}</span></label>
      {ed && (
        <div className="pb-form">
          <input className="fd-name" type="text" maxLength={30} placeholder={t('fc.dishName')} value={ed.name} onChange={(e) => setEd({ ...ed, name: e.target.value })} />
          <label className="pb-cm"><input type="number" inputMode="decimal" min="8" max="50" step="0.5" placeholder="26" value={ed.cm} onChange={(e) => setEd({ ...ed, cm: e.target.value })} /><span>{t('fc.cm')}</span></label>
          <div className="row">
            <button type="button" className="btn-primary btn-small" onClick={save} disabled={!Number(String(ed.cm).replace(',', '.'))}>{t('fc.save')}</button>
            <button type="button" className="btn-ghost btn-small" onClick={() => setEd(null)}>{t('fc.cancel')}</button>
            {ed.id && <button type="button" className="btn-ghost btn-small" onClick={() => { removePlate(ed.id); setEd(null); }}>{t('fc.del')}</button>}
          </div>
        </div>
      )}
      {!ed && cur && <button type="button" className="link-btn pb-edit" onClick={() => { const p = s.list.find((x) => x.id === cur); if (p) setEd({ id: p.id, name: p.name, cm: String(p.cm) }); }}>{t('fc.editDish')}</button>}
      <small className="muted">{t('fc.dishHint')}</small>
    </div>
  );
}
