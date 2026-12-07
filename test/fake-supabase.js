// Giả lập tối thiểu PostgREST để chạy thử pipeline không cần Supabase thật.
export function fakeSupabase(tables) {
  const parseVal = (v) => (v === 'true' ? true : v === 'false' ? false : v === 'null' ? null : v);
  const list = (s) => s.replace(/^\(|\)$/g, '').split(',').map((x) => x.replace(/^"|"$/g, ''));
  function match(row, key, expr) {
    const neg = expr.startsWith('not.');
    if (neg) expr = expr.slice(4);
    const [op, ...rest] = expr.split('.');
    const v = rest.join('.');
    const cell = row[key];
    let ok;
    switch (op) {
      case 'eq': ok = String(cell) === String(parseVal(v)); break;
      case 'gt': ok = cell > v; break;
      case 'gte': ok = cell >= v; break;
      case 'lt': ok = cell < v; break;
      case 'in': ok = list(v).includes(String(cell)); break;
      case 'cs': ok = list(v.replace(/^\{|\}$/g, '')).every((x) => (cell || []).includes(x)); break;
      default: throw new Error('op chưa hỗ trợ: ' + op);
    }
    return neg ? !ok : ok;
  }
  return async function handle(url, init = {}) {
    const u = new URL(url);
    const table = u.pathname.split('/').pop();
    const rows = (tables[table] ||= []);
    const method = (init.method || 'GET').toUpperCase();
    const filters = [...u.searchParams].filter(([k]) => !['select', 'order', 'limit', 'on_conflict', 'columns'].includes(k));
    const pick = () => rows.filter((r) => filters.every(([k, e]) => match(r, k, e)));
    const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } });
    if (method === 'GET' || method === 'HEAD') {
      let out = pick();
      const order = u.searchParams.get('order');
      if (order) { const [k, dir] = order.split('.'); out = [...out].sort((a, b) => (a[k] > b[k] ? 1 : -1) * (dir === 'desc' ? -1 : 1)); }
      const lim = u.searchParams.get('limit');
      if (lim) out = out.slice(0, Number(lim));
      return json(out);
    }
    if (method === 'POST') {
      const body = [].concat(JSON.parse(init.body));
      const pk = table === 'push_subscriptions' ? 'endpoint' : table === 'saved' ? 'article_id' : table === 'muted_keywords' ? 'keyword' : 'id';
      const upsert = String(init.headers?.Prefer || init.headers?.prefer || new Headers(init.headers).get('prefer') || '').includes('merge-duplicates');
      for (const r of body) {
        const row = { created_at: new Date().toISOString(), ts: new Date().toISOString(), ...r };
        if (row[pk] === undefined) row[pk] = rows.length + 1;
        const i = rows.findIndex((x) => x[pk] === row[pk]);
        if (i >= 0 && upsert) rows[i] = { ...rows[i], ...row };
        else if (i < 0) rows.push(row);
      }
      return new Response(null, { status: 201 });
    }
    if (method === 'PATCH') { const patch = JSON.parse(init.body); pick().forEach((r) => Object.assign(r, patch)); return new Response(null, { status: 204 }); }
    if (method === 'DELETE') { const del = new Set(pick()); tables[table] = rows.filter((r) => !del.has(r)); return new Response(null, { status: 204 }); }
    throw new Error('method ' + method);
  };
}
