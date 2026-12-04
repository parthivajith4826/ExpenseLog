import { money } from '../utils';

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

/** Pick an account: buttons for up to 4 accounts, a dropdown for more. */
export function AccountPicker({ accounts, value, onChange, small, exclude }) {
  const list = accounts.filter((a) => a.id !== exclude);
  if (list.length <= 4) {
    return <Segmented small={small} options={list.map((a) => [a.id, a.name, a.color])} value={value} onChange={onChange} />;
  }
  return (
    <select className="input" value={value || ''} onChange={(e) => onChange(e.target.value)}>
      {list.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
    </select>
  );
}

export function AccountDot({ account }) {
  return (
    <span className="person-tag">
      <i style={{ background: account?.color || '#cbd5e1' }} />{account?.name || 'Unknown'}
    </span>
  );
}

export function AccountTag({ t, byId }) {
  const from = byId[t.account_id];
  if (t.type === 'transfer') {
    return (
      <span className="person-tag">
        <i style={{ background: from?.color }} />{from?.name} → {byId[t.to_account_id]?.name}
      </span>
    );
  }
  return <AccountDot account={from} />;
}

export function Amount({ t }) {
  if (t.type === 'in') return <span className="amt pos">{money(t.amount, { sign: true })}</span>;
  if (t.type === 'transfer') return <span className="amt neutral">⇄ {money(t.amount)}</span>;
  return <span className="amt neg">{money(-t.amount)}</span>;
}

export function Empty({ children }) {
  return <div className="empty">{children}</div>;
}
