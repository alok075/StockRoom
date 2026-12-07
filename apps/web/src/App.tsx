import { useEffect, useState } from 'react';

interface ApiHealth {
  status: string;
  service: string;
  nodeVersion: string;
  timestamp: string;
  dependencies: {
    postgres: 'connected' | 'unavailable';
    redis: 'connected' | 'unavailable';
  };
}

export function App() {
  const [health, setHealth] = useState<ApiHealth | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    fetch('/api/health')
      .then((res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        return res.json() as Promise<ApiHealth>;
      })
      .then((data) => {
        if (active) {
          setHealth(data);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to reach API');
        }
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="page">
      <section className="card">
        <span className="badge">React 18 + Node 22 TypeScript</span>
        <h1>StockRoom</h1>
        <p className="subtitle">
          Local development skeleton is up and running.
        </p>

        <div className="status-box">
          <div className="status-row">
            <span>Web App</span>
            <span className="ok">running</span>
          </div>
          <div className="status-row">
            <span>API Health</span>
            {health ? (
              <span className="ok">
                {health.status} ({health.nodeVersion})
              </span>
            ) : error ? (
              <span className="err">offline ({error})</span>
            ) : (
              <span className="muted">checking...</span>
            )}
          </div>
          <div className="status-row">
            <span>PostgreSQL</span>
            <span
              className={
                health?.dependencies.postgres === 'connected' ? 'ok' : 'muted'
              }
            >
              {health ? health.dependencies.postgres : 'waiting'}
            </span>
          </div>
          <div className="status-row">
            <span>Redis</span>
            <span
              className={
                health?.dependencies.redis === 'connected' ? 'ok' : 'muted'
              }
            >
              {health ? health.dependencies.redis : 'waiting'}
            </span>
          </div>
        </div>
      </section>
    </main>
  );
}
