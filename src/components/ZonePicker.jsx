import { useI18n } from '../i18n/index.jsx';
import { GROUPS } from '../lib/muscles.js';
import { ZONE_COLORS, groupOf, partsOf } from '../lib/zones.js';

// Вибір зон вправи: групи чипами; для вибраної групи можна уточнити конкретний м'яз (необов'язково).
// value — масив id: група (вся) або м'язи цієї групи.
export default function ZonePicker({ value, onChange, groups }) {
  const { t } = useI18n();
  const list = groups || GROUPS.map((g) => g.id);
  const sel = value || [];
  const hasG = (g) => sel.some((i) => groupOf(i) === g);
  const toggleGroup = (g) => onChange(hasG(g) ? sel.filter((i) => groupOf(i) !== g) : [...sel, g]);
  const togglePart = (g, p) => {
    const mine = sel.filter((i) => groupOf(i) === g);
    const rest = sel.filter((i) => groupOf(i) !== g);
    let next;
    if (mine.includes(g)) next = [p]; // було «вся група» → тепер лише цей м'яз
    else if (mine.includes(p)) next = mine.filter((i) => i !== p);
    else next = [...mine, p];
    onChange([...rest, ...(next.length ? next : [g])]);
  };
  return (
    <div className="zp">
      <div className="chips zp-row">
        {list.map((g) => (
          <button key={g} type="button" className={'chip' + (hasG(g) ? ' active' : '')} aria-pressed={hasG(g)} onClick={() => toggleGroup(g)}>
            <i className="zp-dot" style={{ background: ZONE_COLORS[g] }} />{t('muscle.' + g)}
          </button>
        ))}
      </div>
      {list.filter((g) => hasG(g) && partsOf(g).length > 0).map((g) => {
        const mine = sel.filter((i) => groupOf(i) === g);
        return (
          <div key={g} className="chips zp-row zp-sub">
            <span className="muted small zp-lab">{t('muscle.' + g)}:</span>
            {partsOf(g).map((p) => (
              <button key={p} type="button" className={'chip chip-sm' + (mine.includes(p) ? ' active' : '')} aria-pressed={mine.includes(p)} onClick={() => togglePart(g, p)}>{t('muscle.' + p)}</button>
            ))}
          </div>
        );
      })}
    </div>
  );
}
