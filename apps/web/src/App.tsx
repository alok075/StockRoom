import { useEffect, useRef, useState, type FormEvent } from 'react';
import { io } from 'socket.io-client';
import { Warehouse } from './Warehouse';

type Profile = {
  id: string;
  login: string;
  role: string;
  permissions: string[];
  siteIds: string[];
};
type Site = { id: string; name: string; isActive: boolean };
type Item = Site & { code: string };
type Move = {
  id: string;
  siteId: string;
  itemVariantId: string;
  type: string;
  quantity: number;
  reason: string;
  createdAt: string;
  reversalOfId?: string;
};
type User = { id: string; login: string; isActive: boolean };
type OrderSummary = {
  id: string;
  orderNumber: string;
  supplierName: string;
  siteId: string;
  status: string;
};
type Order = OrderSummary & {
  lines: { id: string; itemVariantId: string; openQuantity: number }[];
};
type Stock = {
  productId: string;
  sites: { siteId: string; quantity: number }[];
};
type StockUpdatedEvent = {
  companyId: string;
  siteId: string;
  itemVariantId: string;
  balance?: number;
  movementId?: string;
};
const key = 'stockroom.session';
const socketUrl = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
const message = (err: unknown) =>
  err instanceof Error ? err.message : 'Request failed';
async function api<T>(path: string, body?: object): Promise<T> {
  const token = sessionStorage.getItem(key);
  const r = await fetch('/api/' + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      ...(body && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: 'Bearer ' + token }),
    },
    body: JSON.stringify(body),
  });
  if (r.status === 401 && token && token === sessionStorage.getItem(key)) {
    sessionStorage.removeItem(key);
    location.reload();
  }
  if (r.status === 204) return undefined as T;
  const data = await r.json().catch(() => null);
  if (!data)
    throw new Error('Cannot reach StockRoom. Check that the API is running.');
  if (!r.ok)
    throw new Error(
      r.status === 401
        ? 'Check your login and password.'
        : data.message || data.error || 'Request failed',
    );
  return data;
}
function Brand() {
  return (
    <div className="brand">
      <svg
        width="34"
        height="36"
        viewBox="0 0 34 36"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinejoin="round"
      >
        <path d="M17 2 32 10 17 18 2 10Z M2 16l15 8 15-8 M2 22l15 8 15-8" />
      </svg>
      StockRoom
    </div>
  );
}
export function App() {
  const [signed, setSigned] = useState(!!sessionStorage.getItem(key));
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const result = await api<{ token: string }>(
        'v1/auth/login',
        Object.fromEntries(new FormData(e.currentTarget)),
      );
      sessionStorage.setItem(key, result.token);
      setSigned(true);
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }
  if (signed)
    return (
      <Workspace
        exit={() => {
          sessionStorage.removeItem(key);
          setSigned(false);
          setShow(false);
        }}
      />
    );
  return (
    <main className="login">
      <section className="art">
        <Brand />
        <Warehouse />
        <div className="legend">01 &nbsp; / &nbsp; INVENTORY OPERATIONS</div>
      </section>
      <section className="entry">
        <form onSubmit={login}>
          <div className="eyebrow">STAFF ACCESS</div>
          <h1>Welcome back</h1>
          <p>Sign in to your StockRoom workspace.</p>
          <label>
            Administrator or staff login
            <input
              name="login"
              autoComplete="username"
              required
              placeholder="Enter your login"
              maxLength={254}
            />
          </label>
          <label>
            Password
            <span className="password">
              <input
                name="password"
                type={show ? 'text' : 'password'}
                autoComplete="current-password"
                required
                placeholder="Enter your password"
                maxLength={256}
              />
              <button
                type="button"
                className="link"
                onClick={() => setShow(!show)}
              >
                {show ? 'Hide' : 'Show'}
              </button>
            </span>
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="primary wide" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
            <span aria-hidden="true">→</span>
          </button>
        </form>
      </section>
    </main>
  );
}

function Workspace({ exit }: { exit: () => void }) {
  const [me, setMe] = useState<Profile>();
  const [company, setCompany] = useState('');
  const [sites, setSites] = useState<Site[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [moves, setMoves] = useState<Move[]>([]);
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [order, setOrder] = useState<Order>();
  const [tab, setTab] = useState('Inventory');
  const [query, setQuery] = useState('');
  const [sku, setSku] = useState('');
  const [stock, setStock] = useState<Stock>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [version, refresh] = useState(0);
  const [offset, setOffset] = useState(0);
  const [ready, setReady] = useState(false);
  const [live, setLive] = useState<'connecting' | 'live' | 'offline'>(
    'connecting',
  );
  const skuRef = useRef(sku);
  const tabRef = useRef(tab);
  const offsetRef = useRef(offset);
  skuRef.current = sku;
  tabRef.current = tab;
  offsetRef.current = offset;
  const can = (permission: string) => me?.permissions.includes(permission);
  const site = (id: string) => sites.find((s) => s.id === id)?.name || id;
  const item = (id: string) => items.find((i) => i.id === id)?.code || id;
  const selected = items.find((i) => i.id === sku);
  const assigned = sites.filter(
    (s) => me?.siteIds.includes(s.id) && s.isActive,
  );
  useEffect(() => {
    let active = true;
    async function load() {
      const [profile, org, locations, products] = await Promise.all([
        api<Profile>('v1/auth/me'),
        api<{ name: string }>('organisations/me'),
        api<Site[]>('sites'),
        api<Item[]>('items'),
      ]);
      if (!active) return;
      setMe(profile);
      setCompany(org.name);
      setSites(locations);
      setItems(products);
      if (tab === 'Movements') {
        const rows = await api<Move[]>(
          'stock/movements?limit=25&offset=' + offset,
        );
        if (active) setMoves(rows);
      } else if (tab === 'Team' && profile.permissions.includes('users:read')) {
        const rows = await api<User[]>('users');
        if (active) setUsers(rows);
      } else if (
        tab === 'Purchasing' &&
        profile.permissions.includes('receiving')
      ) {
        const rows = await api<OrderSummary[]>('v1/purchase-orders');
        if (active) setOrders(rows);
      } else if (tab === 'Inventory' && sku) {
        const result = await api<Stock>(
          'v1/stock?productId=' + encodeURIComponent(sku),
        );
        if (active) setStock(result);
      }
      if (active) setReady(true);
    }
    setReady(false);
    load().catch((err) => {
      if (active) setError(message(err));
    });
    return () => {
      active = false;
    };
  }, [tab, sku, offset, version]);
  useEffect(() => {
    const token = sessionStorage.getItem(key);
    if (!token) return;
    let active = true;
    const syncStock = (productId: string) => {
      void api<Stock>('v1/stock?productId=' + encodeURIComponent(productId))
        .then((result) => {
          if (active && skuRef.current === productId) setStock(result);
        })
        .catch((err) => {
          if (active) console.warn('[StockRoom socket] stock sync failed:', err);
        });
    };
    const syncMoves = () => {
      void api<Move[]>('stock/movements?limit=25&offset=0')
        .then((rows) => {
          if (active && tabRef.current === 'Movements' && offsetRef.current === 0)
            setMoves(rows);
        })
        .catch((err) => {
          if (active) console.warn('[StockRoom socket] movement sync failed:', err);
        });
    };
    const socket = socketUrl
      ? io(socketUrl, { auth: { token } })
      : io({ auth: { token } });
    setLive('connecting');
    socket.on('connect', () => {
      if (!active) return;
      setLive('live');
      if (tabRef.current === 'Inventory' && skuRef.current) {
        syncStock(skuRef.current);
      }
    });
    socket.on('disconnect', () => {
      if (active) setLive('offline');
    });
    socket.on('connect_error', (err) => {
      if (!active) return;
      console.warn('[StockRoom socket] connection error:', err.message);
      setLive('offline');
    });
    socket.on('realtime:ping', (payload) => {
      console.info('[StockRoom socket] realtime:ping received:', payload);
    });
    socket.on('stock:updated', (event: StockUpdatedEvent) => {
      if (!active) return;
      console.info('[StockRoom socket] stock:updated received:', event);
      if (skuRef.current === event.itemVariantId) {
        syncStock(event.itemVariantId);
      }
      if (tabRef.current === 'Movements' && offsetRef.current === 0) {
        syncMoves();
      }
    });
    return () => {
      active = false;
      socket.disconnect();
    };
  }, []);
  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await task();
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const d = Object.fromEntries(new FormData(form)) as Record<string, string>;
    void run(async () => {
      if (tab === 'Movements') {
        await api('stock/movements', {
          ...d,
          quantity:
            d.type === 'DISPATCH'
              ? -Math.abs(Number(d.quantity))
              : Number(d.quantity),
        });
        setOffset(0);
        setNotice('Movement recorded.');
      } else if (order) {
        const result = await api<{ purchaseOrder: Order }>('v1/receipts', {
          purchaseOrderId: order.id,
          supplierChallanNumber: d.challan,
          season: d.season,
          lines: [
            { purchaseOrderLineId: d.line, quantity: Number(d.quantity) },
          ],
        });
        setOrder(result.purchaseOrder);
        setNotice('Receipt recorded.');
      } else {
        const result = await api<Order>('v1/purchase-orders', {
          orderNumber: d.number,
          supplierName: d.supplier,
          siteId: d.siteId,
          lines: [
            {
              itemVariantId: d.itemVariantId,
              orderedQuantity: Number(d.quantity),
            },
          ],
        });
        setOrder(result);
        setNotice('Purchase order created.');
      }
      form.reset();
      refresh((v) => v + 1);
    });
  }
  const choices = (
    <>
      <label>
        Site
        <select name="siteId" required>
          {assigned.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Item
        <select name="itemVariantId" required defaultValue={sku}>
          <option value="">Select an item</option>
          {items
            .filter((i) => i.isActive)
            .map((i) => (
              <option key={i.id} value={i.id}>
                {i.code} · {i.name}
              </option>
            ))}
        </select>
      </label>
    </>
  );
  const matches = items.filter((i) =>
    (i.name + ' ' + i.code).toLowerCase().includes(query.trim().toLowerCase()),
  );
  const tabs = [
    'Inventory',
    'Movements',
    ...(can('receiving') ? ['Purchasing'] : []),
    'Sites',
    ...(can('users:read') ? ['Team'] : []),
  ];
  return (
    <main className="workspace">
      <header>
        <Brand />
        <strong>{company}</strong>
        <div className="account">
          {me?.login}
          <small>{me?.role}</small>
        </div>
        <button
          disabled={busy}
          onClick={() =>
            run(async () => {
              await api('v1/auth/logout', {});
              exit();
            })
          }
        >
          Sign out
        </button>
      </header>
      <nav>
        {tabs.map((t) => (
          <button
            key={t}
            disabled={busy}
            aria-current={tab === t ? 'page' : undefined}
            onClick={() => {
              setTab(t);
              setNotice('');
              setError('');
              setOrder(undefined);
              setOffset(0);
              refresh((v) => v + 1);
            }}
          >
            {t}
          </button>
        ))}
      </nav>
      <section className="content">
        <div className="row">
          <h1>{tab}</h1>
          <div className="row">
            <span className={`live-badge ${live}`} role="status" aria-live="polite">
              {live === 'live'
                ? 'Live'
                : live === 'connecting'
                  ? 'Connecting…'
                  : 'Offline'}
            </span>
            <button
              disabled={busy}
              onClick={() => {
                setError('');
                setNotice('');
                setOrder(undefined);
                refresh((v) => v + 1);
              }}
            >
              ↻ Refresh
            </button>
          </div>
        </div>
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        {!ready && !error && <p>Loading workspace…</p>}
        {ready && tab === 'Inventory' && (
          <div className="split">
            <article>
              <div className="row">
                <h2>Item catalogue</h2>
                <small>{matches.length} SKUs</small>
              </div>
              <input
                type="search"
                placeholder="Search item name or code"
                aria-label="Search inventory"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {!matches.length && (
                <p>
                  {items.length
                    ? 'No matching items.'
                    : 'No items in this company yet. Stock will appear when the catalogue is loaded.'}
                </p>
              )}
              <div className="list">
                {matches.map((i) => (
                  <button
                    key={i.id}
                    className="product"
                    aria-pressed={sku === i.id}
                    onClick={() => {
                      setError('');
                      setSku(i.id);
                    }}
                  >
                    <b>
                      {i.name}
                      <small>
                        {i.code}
                        {!i.isActive ? ' · Inactive' : ''}
                      </small>
                    </b>
                    ›
                  </button>
                ))}
              </div>
            </article>
            <article>
              <div className="eyebrow">STOCK BY SITE</div>
              {selected && stock?.productId === sku ? (
                <>
                  <h2>{selected.name}</h2>
                  <h1>
                    {stock.sites.reduce((sum, s) => sum + s.quantity, 0)}{' '}
                    <small>pieces</small>
                  </h1>
                  {stock.sites.map((s) => (
                    <div className="line" key={s.siteId}>
                      {site(s.siteId)}
                      <b>{s.quantity}</b>
                    </div>
                  ))}
                </>
              ) : (
                <>
                  <Warehouse />
                  <p>Select an item to see stock at every site.</p>
                </>
              )}
            </article>
          </div>
        )}
        {ready && tab === 'Movements' && (
          <>
            {can('stock:write') && (
              <article>
                <h2>Record movement</h2>
                <form className="fields" onSubmit={submit}>
                  {choices}
                  <label>
                    Type
                    <select name="type">
                      <option value="RECEIPT">Receipt</option>
                      <option value="DISPATCH">Dispatch</option>
                      <option value="ADJUSTMENT">Adjustment</option>
                    </select>
                  </label>
                  <label>
                    Pieces
                    <input
                      type="number"
                      required
                      name="quantity"
                      placeholder="Pieces (+/− for adjustment)"
                    />
                  </label>
                  <label>
                    Reason
                    <input name="reason" required maxLength={500} />
                  </label>
                  <button className="primary" disabled={busy}>
                    Record
                  </button>
                </form>
              </article>
            )}
            <article>
              <h2>Movement history</h2>
              {!moves.length && <p>No movements on this page.</p>}
              {moves.map((m) => (
                <div className="line" key={m.id}>
                  <div>
                    <b>
                      {item(m.itemVariantId)} · {site(m.siteId)}
                    </b>
                    <small>
                      {new Date(m.createdAt).toLocaleString()} · {m.reason}
                    </small>
                  </div>
                  <span>
                    {m.type}{' '}
                    <b>
                      {m.quantity > 0 ? '+' : ''}
                      {m.quantity}
                    </b>
                  </span>
                  {can('stock:write') &&
                    m.type !== 'REVERSAL' &&
                    !moves.some((r) => r.reversalOfId === m.id) && (
                      <button
                        disabled={busy}
                        onClick={() => {
                          const reason = prompt(
                            'Reason for reversing this movement?',
                          );
                          if (reason?.trim())
                            void run(async () => {
                              await api(
                                'stock/movements/' +
                                  encodeURIComponent(m.id) +
                                  '/reverse',
                                { reason },
                              );
                              setNotice('Reversal recorded.');
                              refresh((v) => v + 1);
                            });
                        }}
                      >
                        Reverse
                      </button>
                    )}
                </div>
              ))}
              <div className="row">
                <button
                  disabled={!offset || busy}
                  onClick={() => setOffset(offset - 25)}
                >
                  Previous
                </button>
                <button
                  disabled={moves.length < 25 || busy}
                  onClick={() => setOffset(offset + 25)}
                >
                  Next
                </button>
              </div>
            </article>
          </>
        )}
        {ready && tab === 'Purchasing' && can('receiving') && (
          <>
            <article>
              <div className="row">
                <h2>
                  {order
                    ? 'Receive · ' + order.orderNumber
                    : 'New purchase order'}
                </h2>
                {order && (
                  <button disabled={busy} onClick={() => setOrder(undefined)}>
                    New order
                  </button>
                )}
              </div>
              {order && !order.lines.some((l) => l.openQuantity > 0) ? (
                <p>Fully received.</p>
              ) : (
                <form key={order?.id} className="fields" onSubmit={submit}>
                  {order ? (
                    <>
                      <label>
                        Outstanding line
                        <select name="line" required>
                          {order.lines
                            .filter((l) => l.openQuantity > 0)
                            .map((l) => (
                              <option key={l.id} value={l.id}>
                                {item(l.itemVariantId)} · {l.openQuantity} open
                              </option>
                            ))}
                        </select>
                      </label>
                      <label>
                        Challan number
                        <input required name="challan" />
                      </label>
                      <label>
                        Season
                        <input required name="season" />
                      </label>
                    </>
                  ) : (
                    <>
                      <label>
                        Order number
                        <input required name="number" />
                      </label>
                      <label>
                        Supplier
                        <input required name="supplier" />
                      </label>
                      {choices}
                    </>
                  )}
                  <label>
                    Pieces
                    <input type="number" min="1" required name="quantity" />
                  </label>
                  <button className="primary" disabled={busy}>
                    {order ? 'Receive' : 'Create order'}
                  </button>
                </form>
              )}
            </article>
            <article>
              <h2>Purchase orders</h2>
              {!orders.length && <p>No orders yet.</p>}
              {orders.map((o) => (
                <div key={o.id} className="line">
                  <div>
                    <b>{o.orderNumber}</b>
                    <small>
                      {o.supplierName} · {site(o.siteId)}
                    </small>
                  </div>
                  {o.status.replaceAll('_', ' ')}
                  <button
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        setOrder(
                          await api<Order>(
                            'v1/purchase-orders/' + encodeURIComponent(o.id),
                          ),
                        );
                      })
                    }
                  >
                    Open
                  </button>
                </div>
              ))}
            </article>
          </>
        )}
        {ready && tab === 'Sites' && (
          <article>
            <h2>Company sites</h2>
            {sites.map((s) => (
              <div key={s.id} className="line">
                {s.name}
                <span>
                  {!s.isActive
                    ? 'Inactive'
                    : me?.siteIds.includes(s.id)
                      ? 'Assigned'
                      : 'View stock'}
                </span>
              </div>
            ))}
          </article>
        )}
        {ready && tab === 'Team' && can('users:read') && (
          <article>
            <h2>Staff accounts</h2>
            {users.map((u) => (
              <div key={u.id} className="line">
                <b>{u.login}</b>
                {u.isActive ? 'Active' : 'Inactive'}
                {u.isActive && me?.id !== u.id && can('users:manage') && (
                  <button
                    disabled={busy}
                    onClick={() => {
                      if (
                        confirm(
                          'Deactivate ' +
                            u.login +
                            ' and end all their sessions?',
                        )
                      )
                        void run(async () => {
                          await api(
                            'users/' + encodeURIComponent(u.id) + '/deactivate',
                            {},
                          );
                          refresh((v) => v + 1);
                        });
                    }}
                  >
                    Deactivate
                  </button>
                )}
              </div>
            ))}
          </article>
        )}
      </section>
    </main>
  );
}
