import { useState } from 'react';
import { useI18n } from '../i18n/index.jsx';
import { useContent, useL, mediaUrl } from '../lib/content.jsx';
import SectionTile from '../components/SectionIcon.jsx';
import Icon from '../components/Icon.jsx';
import { Thumb } from '../pages/Section.jsx';

// Вибір розділів і вправ для пакета: ті самі плитки, що в додатку, але з галочкою замість олівця.
// Галочка на розділі відкриває весь розділ; усередині можна відмітити окремі вправи.
// onPick(e): режим «обери вправу» (без галочок): тап по вправі одразу віддає її. canSection/canExercise: що показувати (для учня лише відкрите).
export default function PlanPicker({ sections = [], exercises = [], onChange, onlySections = false, cascade = true, statusOf, onPick, canSection, canExercise, hideEmpty = false }) {
  const { t } = useI18n();
  const L = useL();
  const { rawSections, exercises: allEx } = useContent();
  const [cur, setCur] = useState(null);
  const byPos = (a, b) => (a.position || 0) - (b.position || 0);
  const ownAll = (id) => allEx.filter((e) => e.section_id === id && (!canExercise || canExercise(e))).sort(byPos);
  const leavesAll = (id) => [...ownAll(id), ...rawSections.filter((x) => (x.parent_id || null) === id).flatMap((k) => leavesAll(k.id))];
  const kids = (id) => rawSections.filter((x) => (x.parent_id || null) === id && (!canSection || canSection(x)) && (!hideEmpty || leavesAll(x.id).length > 0)).sort(byPos);
  const own = (id) => ownAll(id);
  const leaves = (id) => [...own(id), ...kids(id).flatMap((k) => leaves(k.id))];
  const chosenIn = (id) => (onlySections ? 0 : leaves(id).filter((e) => exercises.includes(e.id)).length);
  const byId = Object.fromEntries(rawSections.map((x) => [x.id, x]));
  const covered = (id) => { if (!cascade) return false; for (let x = byId[id]; x; x = x.parent_id ? byId[x.parent_id] : null) if (sections.includes(x.id)) return true; return false; };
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
      {!onlySections && !onPick && cur && lv.length > 0 && !covered(cur) && (
        <div className="list-item" role="button" tabIndex={0} onClick={setAll}>
          <span className="list-main"><span className="muted small">{t('pay.selAll')}</span></span>
          {tick(allOn)}
        </div>
      )}
      <div className="list">
        {kids(cur).map((s) => {
          const n = chosenIn(s.id);
          const drill = kids(s.id).length > 0 || (!onlySections && own(s.id).length > 0);
          const on = covered(s.id);
          return (
            <div key={s.id} className="list-item" role="button" tabIndex={0} onClick={() => drill && setCur(s.id)}>
              <SectionTile section={s} size={22} className="small-icon" />
              <span className="list-main">
                <span className="list-title">{L(s.title)}</span>
                {statusOf ? <span className="muted small">{statusOf(s.id)}</span> : on ? <span className="muted small">{t('pay.wholeSection')}</span> : n > 0 && <span className="muted small">{t('pay.selected', { n })}</span>}
              </span>
              {!onPick && <span className="plan-tick-hit" onClick={(e) => { e.stopPropagation(); onChange({ sections: flip(sections, s.id), exercises }); }}>{tick(sections.includes(s.id), !sections.includes(s.id) && on)}</span>}
              {drill ? <span className="muted"><Icon name="chevron" size={20} /></span> : null}
            </div>
          );
        })}
        {!onlySections && own(cur).map((e) => {
          const cov = cur ? covered(cur) : false;
          return (
            <div key={e.id} className="list-item" role="button" tabIndex={0} onClick={() => { if (onPick) onPick(e); else if (!cov) onChange({ sections, exercises: flip(exercises, e.id) }); }}>
              <span className="ex-thumb">{e.preview && <Thumb src={mediaUrl(e.preview)} preview={e.preview} crop={e.preview_crop} />}</span>
              <span className="list-main"><span className="list-title">{L(e.title) || e.id}</span></span>
              {onPick ? <span className="muted"><Icon name="plus" size={22} /></span> : tick(cov || exercises.includes(e.id), cov)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
