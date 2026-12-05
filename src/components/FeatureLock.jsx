import { Link } from 'react-router-dom';
import { useI18n } from '../i18n/index.jsx';

// Замочок на закритій функції: що це і куди йти (у пакети).
export default function FeatureLock({ id }) {
  const { t } = useI18n();
  return (
    <div className="ft-lock" role="note">
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
      <span><b>{t('feat.' + id)}</b><br /><span className="muted small">{t('feat.lockHint')}</span></span>
      <Link to="/plans" className="btn-ghost btn-small">{t('feat.packs')}</Link>
    </div>
  );
}
