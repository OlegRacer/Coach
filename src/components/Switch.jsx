// Тумблер як у налаштуваннях: рядок із підписом і перемикачем .sw (замість галочки).
export default function Switch({ on, onChange, children, className = '', disabled }) {
  return (
    <button type="button" className={'set-row link-row push-row sw-row ' + className} role="switch" aria-checked={!!on} disabled={disabled} onClick={() => onChange(!on)}>
      <span className="set-label">{children}</span>
      <span className={'sw' + (on ? ' on' : '')} aria-hidden="true"><i /></span>
    </button>
  );
}
