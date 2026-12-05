import { useState } from 'react';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import bodyImgM from '../assets/body.webp';
import regionsM from '../data/bodyRegions.json';
import bodyImgF from '../assets/body-f.webp';
import regionsF from '../data/bodyRegionsF.json';
import { LEAVES } from '../lib/muscles.js';
import { ZONES, levelColor } from '../lib/soreness.js';

// Модель з «Анатомії» (чоловіча / жіноча). Зона = група м'язів; колір за рівнем, тап вибирає зону.
const mk = (img, r) => ({ img, r, CLIP: Object.fromEntries(r.regions.map((x) => [x.id, x.c || x.d])) });
const MALE = mk(bodyImgM, regionsM);
const FEMALE = mk(bodyImgF, regionsF);
const FEMALE_SKIP = { quads: ['r31', 'r32'] };
const regionsOf = (g, female) => LEAVES.filter((l) => l.group === g).flatMap((l) => (female && FEMALE_SKIP[l.id] ? l.regions.filter((r) => !FEMALE_SKIP[l.id].includes(r)) : l.regions));

export default function BodyZones({ values, active, onPick }) {
  const { t } = useI18n();
  const { details } = useAuth();
  const [model, setModel] = useState(() => { try { const v = localStorage.getItem('anatomy:model'); return v === 'female' || v === 'male' ? v : ''; } catch { return ''; } });
  const female = (model || (details && details.gender === 'female' ? 'female' : 'male')) === 'female';
  const pick = (m) => { setModel(m); try { localStorage.setItem('anatomy:model', m); } catch { /* ignore */ } };
  const { img, r, CLIP } = female ? FEMALE : MALE;
  return (
    <div className="bz">
      <div className="bz-fig" style={{ '--ar': r.width / r.height }}>
        <img src={img} width={r.width} height={r.height} alt={t('anatomy.bodyAria')} draggable="false" />
        <svg viewBox={`0 0 ${r.width} ${r.height}`} className="bz-svg">
          {ZONES.map((g) => {
            const v = values[g];
            const ds = regionsOf(g, female).map((x) => CLIP[x]).filter(Boolean);
            return (
              <g key={g} className={'bz-z' + (active === g ? ' on' : '')} onClick={() => onPick(g)} role="button" aria-label={t(`muscle.${g}`)}>
                {ds.map((d, i) => <path key={i} d={d} fill={v ? levelColor(v) : 'transparent'} className="bz-p" />)}
              </g>
            );
          })}
        </svg>
      </div>
      <div className="bz-sw" role="radiogroup">
        {['male', 'female'].map((m) => (
          <button key={m} type="button" role="radio" aria-checked={(m === 'female') === female} className={'chip' + ((m === 'female') === female ? ' active' : '')} onClick={() => pick(m)}>{t(`anatomy.${m}`)}</button>
        ))}
      </div>
    </div>
  );
}
