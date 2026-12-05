import { Link } from 'react-router-dom';
import { dayStr, getDay, useDiaryTick } from '../lib/diary.js';
import { QualityCard } from './QualityCard.jsx';

// Віджет на головній: та сама картка якості дня, що й у щоденнику; тап відкриває щоденник.
export default function QualityWidget() {
  useDiaryTick();
  return (
    <Link to="/diary" className="fq-link">
      <QualityCard foods={getDay(dayStr()).f} />
    </Link>
  );
}
