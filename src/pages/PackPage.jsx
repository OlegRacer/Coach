import { Link, useParams } from 'react-router-dom';
import TopBar from '../components/TopBar.jsx';
import Icon from '../components/Icon.jsx';
import { useI18n } from '../i18n/index.jsx';
import { useContent, useL } from '../lib/content.jsx';
import { usePacks } from '../components/PackagesBlock.jsx';

// Сторінка куплен пакета: посилання на його розділи й вправи.
export default function PackPage() {
  const { id } = useParams();
  const { t, locale } = useI18n();
  const L = useL();
  const { rawSections, exercise } = useContent();
  const p = usePacks().find((x) => x.id === id);
  if (!p) return (<><TopBar title={t('packs.title')} /><main className="page"><p className="muted">{t('packs.empty')}</p></main></>);
  const secs = (p.plan.sections || []).map((i) => rawSections.find((s) => s.id === i)).filter(Boolean);
  const exs = (p.plan.exercises || []).map((i) => exercise(i)).filter(Boolean);
  const toOf = (s) => (s.kind === 'anatomy' ? '/anatomy' : s.kind === 'calories' ? '/calories' : `/section/${s.id}`);
  const until = new Date(p.expires_at).toLocaleDateString(locale, { day: 'numeric', month: 'short' });
  return (
    <>
      <TopBar title={L(p.plan.title)} />
      <main className="page stack">
        <p className="muted small">{t('access.until', { date: until })}</p>
        <div className="card pack-list">
          {secs.map((s) => (<Link key={s.id} to={toOf(s)} className="pack-link"><span>{L(s.title)}</span><Icon name="chevron" size={18} /></Link>))}
          {exs.map((e) => (<Link key={e.id} to={`/exercise/${e.id}`} className="pack-link"><span>{L(e.title)}</span><Icon name="chevron" size={18} /></Link>))}
        </div>
      </main>
    </>
  );
}
