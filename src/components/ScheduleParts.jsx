import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { setChallengeDone } from '../lib/challenges.js';
import Icon from './Icon.jsx';
import SwipePager from './SwipePager.jsx';
import { currentWeek, weekdayOf } from '../lib/dates.js';
import { iso, slotsOn } from '../lib/schedule.js';
import { useI18n } from '../i18n/index.jsx';
import { useAuth } from '../auth/index.jsx';
import SessionSheet from './SessionSheet.jsx';

// Смужка тижня: тап по дню вибирає його.
export function WeekStrip({ slots, selected, onSelect, anchor }) {
  const { t } = useI18n();
  const today = new Date();
  const week = currentWeek(anchor || today);
  return (
    <div className="week">
      {week.map((d, i) => {
        const isToday = iso(d) === iso(today);
        const isSel = iso(d) === iso(selected);
        const busy = slotsOn(slots, d).length > 0;
        return (
          <button
            key={i}
            type="button"
            className={'day' + (isToday ? ' today' : '') + (isSel ? ' sel' : '')}
            aria-pressed={isSel}
            onClick={() => onSelect(d)}
          >
            <span className="day-name">{t(`day.short.${weekdayOf(d)}`)}</span>
            <span className="day-num">{d.getDate()}</span>
            <span className={'dot' + (busy ? ' on' : '')} />
          </button>
        );
      })}
    </div>
  );
}

// Смужка тижня з каруселлю: свайп по числах гортає тижні. off — зсув у тижнях від поточного.
export function WeekCarousel({ slots, selected, onSelect, off, onShift }) {
  return (
    <SwipePager
      className="wk"
      index={1}
      count={3}
      infinite
      onShift={onShift}
      onIndex={() => {}}
      renderPanel={(i) => {
        const a = new Date();
        a.setDate(a.getDate() + (off + i - 1) * 7);
        return <WeekStrip slots={slots} selected={selected} onSelect={onSelect} anchor={a} />;
      }}
    />
  );
}

// Перелік занять на день
export function SessionList({ items, trainers, studios = [], classes = [], showStudio, empty, onDelete }) {
  const { t } = useI18n();
  const { isAdmin, user } = useAuth();
  const nav = useNavigate();
  const [openRefs, setOpenRefs] = useState(() => new Set());
  const [info, setInfo] = useState(null);
  const hasInfo = (s) => !s.to && !s.personal && !s.challenge;
  const go = (s) => {
    if (s.refs && s.refs.length > 1) setOpenRefs((o) => { const n = new Set(o); if (n.has(s.id)) n.delete(s.id); else n.add(s.id); return n; });
    else if (s.to) nav(s.to);
    else setInfo(s);
  };
  if (!items.length) return <p className="muted small">{empty || t('sched.noSessions')}</p>;
  const name = (id) => (trainers.find((x) => x.id === id) || {}).name;
  return (
    <div className="stack" style={{ gap: 10 }}>
      {items.map((s) => (
        <div key={s.id} className={'session' + (s.cancelled ? ' is-cancelled' : '') + (s.moved ? ' is-moved' : '') + (s.challenge ? ' is-chal' : '') + (s.challenge && s.done ? ' is-done' : '') + (s.to || hasInfo(s) ? ' is-link' : '')}
          onClick={s.to || hasInfo(s) ? (e) => { if (!e.target.closest('a, button')) go(s); } : undefined}
          onKeyDown={s.to || hasInfo(s) ? (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) go(s); } : undefined}
          role={s.to ? 'link' : hasInfo(s) ? 'button' : undefined}
          tabIndex={s.to || hasInfo(s) ? 0 : undefined}
        >
          <div className="session-time">
            {s.personal ? (
              <b className={s.start_time === '00:00' ? 'any' : undefined}>{s.start_time === '00:00' ? t('aw.anyTime') : s.start_time}</b>
            ) : (
              <>
                <b>{s.start_time}</b>
                <span>{t('common.minutes', { n: s.duration_min })}</span>
              </>
            )}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="session-title">{s.to ? <Link to={s.to}>{s.title}</Link> : s.title}{s.moved && <span className="badge-moved">{t('sa.moved')}</span>}{s.cancelled && <span className="badge-cancel">{t('sa.cancelBadge')}</span>}</div>
            {s.refs && s.refs.length > 1 && openRefs.has(s.id) && (
              <div className="session-refs">
                {s.refs.map((r) => <Link key={r.kind + r.to} to={r.to} className="session-ref">{r.title}</Link>)}
              </div>
            )}
            {s.refs && s.refs.length > 1 && !openRefs.has(s.id) && <div className="muted small">{t('chal.refsCount', { n: s.refs.length })}</div>}
            <div className="muted small">{[showStudio ? (studios.find((g) => g.id === s.studio_id) || {}).name || name(s.trainer_id) : name(s.trainer_id), s.place].filter(Boolean).join(' · ')}</div>
          </div>
          {isAdmin && !s.personal && (
            <Link className="icon-btn" to={`/admin/schedule?edit=${String(s.id).split('@')[0]}`} aria-label={t('sa.edit')}>
              <Icon name="edit" size={22} />
            </Link>
          )}
          {s.challenge && user && (
            <button type="button" className={'chal-check' + (s.done ? ' on' : '')} aria-pressed={!!s.done} aria-label={t('chal.markDone')} onClick={() => setChallengeDone(user.id, s.itemId, !s.done)}>
              {s.done && <Icon name="check" size={20} />}
            </button>
          )}
          {s.personal && !s.challenge && onDelete && (
            <button type="button" className="icon-btn trash-btn" aria-label={t('sa.delete')} onClick={() => onDelete(s)}>
              <Icon name="trash" size={22} />
            </button>
          )}
        </div>
      ))}
      <SessionSheet s={info} trainers={trainers} studios={studios} classes={classes} onClose={() => setInfo(null)} />
    </div>
  );
}
