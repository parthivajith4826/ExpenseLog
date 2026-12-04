// Grey placeholder blocks in the shape of each page, shown while the data loads.
const Sk = ({ w, h = 12, r, style }) => <span className="sk" style={{ width: w, height: h, borderRadius: r, ...style }} />;
const times = (n) => Array.from({ length: n }, (_, i) => i);

export function DashboardSkeleton() {
  return (
    <div className="page" aria-busy="true" aria-label="Loading your entries">
      <section className="card kpi-strip">
        {times(4).map((i) => (
          <div key={i} className="kpi">
            <Sk w={90} h={11} />
            <Sk w={150} h={24} style={{ marginTop: 10 }} />
            <Sk w={120} h={9} style={{ marginTop: 10 }} />
          </div>
        ))}
      </section>
      <div className="dash-row">
        <section className="card sk-stack">
          <Sk w={90} h={13} />
          <Sk h={50} r={10} />
          <Sk h={32} /><Sk h={32} /><Sk h={32} />
          <Sk w={80} h={32} style={{ alignSelf: 'flex-end' }} />
        </section>
        <section className="card sk-stack">
          <Sk w={150} h={13} />
          <Sk h={10} r={5} />
          {times(5).map((i) => (
            <div key={i} className="sk-line"><Sk w={10} h={10} r={5} /><Sk h={11} style={{ flex: 1 }} /><Sk w={60} h={11} /></div>
          ))}
        </section>
        <section className="card sk-stack">
          <Sk w={70} h={13} />
          {times(7).map((i) => (
            <div key={i} className="sk-line"><Sk w={70} h={12} /><Sk w={40} h={12} /><Sk h={12} style={{ flex: 1 }} /></div>
          ))}
        </section>
      </div>
      <div className="dash-row wide">
        <section className="card sk-stack">
          <Sk w={130} h={13} />
          <div className="sk-bars">{times(31).map((i) => <Sk key={i} h={`${20 + ((i * 37) % 60)}%`} r="3px 3px 0 0" style={{ flex: 1 }} />)}</div>
        </section>
        <section className="card sk-stack">
          <Sk w={130} h={13} />
          {times(5).map((i) => (
            <div key={i} className="sk-line"><Sk w={70} h={12} /><Sk w={40} h={12} /><Sk h={12} style={{ flex: 1 }} /></div>
          ))}
        </section>
      </div>
    </div>
  );
}

export function LogSkeleton() {
  return (
    <div className="page" aria-busy="true" aria-label="Loading your entries">
      <section className="card sk-line"><Sk w={150} h={32} /><Sk w={120} h={32} /><Sk w={140} h={32} /><Sk w={120} h={32} /><Sk h={32} style={{ flex: 1 }} /></section>
      <div className="stat-boxes">
        {times(4).map((i) => <section key={i} className="card stat-box"><Sk w={70} h={11} /><Sk w={110} h={18} style={{ marginTop: 8 }} /></section>)}
      </div>
      <section className="card log">
        {times(10).map((i) => (
          <div key={i} className="log-row"><Sk w={80} h={14} /><Sk w={70} h={12} /><Sk w={`${40 + ((i * 23) % 50)}%`} h={12} /><Sk w={70} h={18} r={9} /><Sk w={80} h={12} /><span /></div>
        ))}
      </section>
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="page narrow" aria-busy="true" aria-label="Loading">
      {times(2).map((c) => (
        <section key={c} className="card sk-stack">
          <Sk w={140} h={14} />
          {times(4).map((i) => <div key={i} className="sk-line"><Sk w={14} h={14} r={7} /><Sk h={12} style={{ flex: 1 }} /><Sk w={80} h={12} /></div>)}
        </section>
      ))}
    </div>
  );
}

export default function SkeletonFor({ page }) {
  if (page === 'dashboard') return <DashboardSkeleton />;
  if (page === 'log') return <LogSkeleton />;
  return <PageSkeleton />;
}
