import { Link, useParams } from 'react-router-dom';
import TopBar from '../components/TopBar.jsx';
import Icon from '../components/Icon.jsx';
import { useI18n } from '../i18n/index.jsx';
import { useContent, useL, mediaUrl } from '../lib/content.jsx';
import SectionTile from '../components/SectionIcon.jsx';
import { Thumb } from './Section.jsx';
import { usePacks } from '../components/PackagesBlock.jsx';

// Сторінка куплен пакета: посилання на його розділи й вправи.
export default function PackPage() {
  const { id } = useParams();
  const { t, locale } = useI18n();
  const L = useL();
  const { rawSections, exercise } = useContent();
  const p = usePacks().find((x) => x.id === id);
  if (!p) return (<main className="page wide"><TopBar title={t('packs.title')} /><p className="muted">{t('packs.empty')}</p></main>);
  const secs = (p.plan.sections || []).map((i) => rawSections.find((s) => s.id === i)).filter(Boolean);
  const exs = (p.plan.exercises || []).map((i) => exercise(i)).filter(Boolean);
  const toOf = (s) => (s.kind === 'anatomy' ? '/anatomy' : s.kind === 'calories' ? '/calories' : `/section/${s.id}`);
  const until = new Date(p.expires_at).toLocaleDateString(locale, { day: 'numeric', month: 'short' });
  return (
    <main className="page wide">
      <TopBar title={L(p.plan.title)} />
      <p className="muted small">{t('access.until', { date: until })}</p>
      <div className="list">
        {secs.map((s) => (
          <div key={s.id} className="edit-wrap">
            <Link to={toOf(s)} draggable={false} className="list-item">
              <SectionTile section={s} size={22} className="small-icon" />
              <span className="list-main">
                <span className="list-title">{L(s.title)}</span>
                <span className="muted small">{L(s.hint)}</span>
              </span>
              <span className="muted"><Icon name="chevron" size={20} /></span>
            </Link>
          </div>
        ))}
        {exs.map((e) => (
          <div key={e.id} className="edit-wrap">
            <Link to={`/exercise/${e.id}`} draggable={false} className="list-item">
              <span className="ex-thumb">{e.preview && <Thumb src={mediaUrl(e.preview)} preview={e.preview} crop={e.preview_crop} />}</span>
              <span className="list-main"><span className="list-title">{L(e.title)}</span></span>
              <span className="muted"><Icon name="chevron" size={20} /></span>
            </Link>
          </div>
        ))}
      </div>
    </main>
  );
}
