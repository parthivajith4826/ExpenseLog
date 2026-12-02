import { PEOPLE, money, otherPerson } from '../utils';

export function Segmented({ options, value, onChange, small }) {
  return (
    <div className={`segmented ${small ? 'sm' : ''}`}>
      {options.map(([v, label, color]) => (
        <button
          key={v}
          type="button"
          className={value === v ? 'on' : ''}
          style={value === v && color ? { background: color, borderColor: color, color: '#fff' } : undefined}
          onClick={() => onChange(v)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function PersonTag({ t, person }) {
  const p = person || t.person;
  if (t && t.type === 'transfer') {
    return (
      <span className="person-tag">
        <i style={{ background: PEOPLE[p].color }} />{PEOPLE[p].name} → {PEOPLE[otherPerson(p)].name}
      </span>
    );
  }
  return (
    <span className="person-tag">
      <i style={{ background: PEOPLE[p].color }} />{PEOPLE[p].name}
    </span>
  );
}

export function Amount({ t }) {
  if (t.type === 'in') return <span className="amt pos">{money(t.amount, { sign: true })}</span>;
  if (t.type === 'transfer') return <span className="amt neutral">⇄ {money(t.amount)}</span>;
  return <span className="amt neg">{money(-t.amount)}</span>;
}

export function Ring({ value, size = 150, stroke = 13, label, sub }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.min(100, Math.max(0, value || 0));
  return (
    <svg width={size} height={size} className="ring" viewBox={`0 0 ${size} ${size}`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#f5c518" strokeWidth={stroke} />
      <circle
        cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--green)" strokeWidth={stroke}
        strokeDasharray={c} strokeDashoffset={c * (1 - v / 100)} strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text x="50%" y="47%" textAnchor="middle" className="ring-label">{label}</text>
      <text x="50%" y="62%" textAnchor="middle" className="ring-sub">{sub}</text>
    </svg>
  );
}

export function Empty({ children }) {
  return <div className="empty">{children}</div>;
}
