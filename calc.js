// 수출 실무 도구 계산식. 화면과 분리해 두어 test_calc.js로 검증한다.
(function (root) {
  // 인코텀즈별 개당 가격. 금액은 판매 통화, cost·prep만 원화.
  function price(d) {
    const bad = [];
    if (!(d.cost > 0)) bad.push('제품 원가는 0보다 커야 합니다.');
    if (!(d.qty >= 1)) bad.push('수량은 1개 이상이어야 합니다.');
    if (!(d.rate > 0)) bad.push('환율은 0보다 커야 합니다.');
    if (!(d.margin >= 0)) bad.push('마진율은 0% 이상이어야 합니다.');
    if (d.marginBase === 'price' && d.margin >= 100) bad.push('판매가 기준 마진율은 100%보다 작아야 합니다.');
    for (const k of ['prep', 'freight', 'ins', 'dest', 'duty', 'vat', 'clear']) if (!(d[k] >= 0)) { bad.push('비용과 세율은 0 이상이어야 합니다.'); break; }
    if (d.ins >= 50) bad.push('보험료율을 확인해 주세요.');
    if (bad.length) return { bad };
    const q = d.qty, m = d.margin / 100, cost = d.cost / d.rate;
    const exw = d.marginBase === 'price' ? cost / (1 - m) : cost * (1 + m);
    const prep = d.prep / d.rate / q, freight = d.freight / q;
    const fob = exw + prep, cfr = fob + freight;
    const cif = cfr / (1 - 1.1 * d.ins / 100);          // 보험금액 = CIF의 110%
    const dest = d.dest / q, dap = cif + dest;
    const base = d.dutyBase === 'fob' ? fob : cif;
    const duty = base * d.duty / 100, clear = d.clear / q;
    const vat = d.vatOn ? (cif + duty) * d.vat / 100 : 0;
    const ddp = dap + duty + clear + vat;
    return { exw, fob, cfr, cif, dap, ddp, cost, profit: exw - cost,
      parts: { exw, prep, freight, ins: cif - cfr, dest, duty, clear, vat } };
  }
  // 바이어가 부른 FOB 단가에서 남는 마진(판매가인 EXW 상당액 기준)
  function marginAtFob(d, target) {
    const net = target - d.prep / d.rate / d.qty, cost = d.cost / d.rate;
    return { net, profit: net - cost, pct: net > 0 ? (net - cost) / net * 100 : NaN };
  }
  // 안쪽 치수(cm)와 적재 중량(kg)은 대표값
  const BOXES = [
    { id: '20GP', name: '20ft', l: 589, w: 235, h: 239, kg: 28000 },
    { id: '40GP', name: '40ft', l: 1203, w: 235, h: 239, kg: 26500 },
    { id: '40HC', name: '40ft 하이큐브', l: 1203, w: 235, h: 269, kg: 26500 }
  ];
  function pack(b, c) {
    const { l, w, h } = b;
    const turns = [[l, w, h], [w, l, h]];
    if (!b.upright) turns.push([l, h, w], [h, l, w], [w, h, l], [h, w, l]);
    let best = null;
    for (const [x, y, z] of turns) {
      const nx = Math.floor(c.l / x), ny = Math.floor(c.w / y), nz = Math.floor(c.h / z), n = nx * ny * nz;
      if (!best || n > best.space) best = { x, y, z, nx, ny, nz, space: n };
    }
    const byKg = b.kg > 0 ? Math.floor(c.kg / b.kg) : Infinity;
    best.max = Math.min(best.space, byKg);
    best.limit = byKg < best.space ? '중량' : '부피';
    return best;
  }
  function cbm(b) {
    if (!(b.l > 0 && b.w > 0 && b.h > 0)) return { bad: ['박스 가로, 세로, 높이는 0보다 커야 합니다.'] };
    if (!(b.per >= 1)) return { bad: ['박스당 입수는 1개 이상이어야 합니다.'] };
    if (!(b.qty >= 1)) return { bad: ['수량은 1개 이상이어야 합니다.'] };
    if (!(b.kg >= 0)) return { bad: ['박스 무게는 0 이상이어야 합니다.'] };
    const n = Math.ceil(b.qty / b.per), one = b.l * b.w * b.h / 1e6, vol = one * n, kg = b.kg * n;
    return { n, one, vol, kg, rt: Math.max(vol, kg / 1000),
      fit: BOXES.map(c => { const p = pack(b, c); return { c, p, need: p.max ? Math.ceil(n / p.max) : null }; }) };
  }
  // 도시 현지 시각. wd: 0=일
  const cache = {};
  function local(ms, tz) {
    const f = cache[tz] = cache[tz] || new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    const p = {}; for (const x of f.formatToParts(ms)) p[x.type] = x.value;
    return { wd: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday), day: `${p.weekday} ${p.day} ${p.month}`, t: `${p.hour}:${p.minute}`, h: +p.hour + p.minute / 60 };
  }
  // KST 하루를 30분 칸 48개로. ymd = 'YYYY-MM-DD'
  function day(ymd, from, to, cities, wide) {
    const [y, m, d] = ymd.split('-').map(Number), start = Date.UTC(y, m - 1, d) - 9 * 36e5;
    const lo = wide ? 8 : 9, hi = wide ? 20 : 18, wk = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const slots = [];
    for (let i = 0; i < 48; i++) {
      const ms = start + i * 18e5, me = wk > 0 && wk < 6 && i / 2 >= from && i / 2 + .5 <= to;
      const on = cities.map(c => { const t = local(ms, c.tz); return !(c.off || [0, 6]).includes(t.wd) && t.h >= lo && t.h + .5 <= hi; });
      slots.push({ i, ms, me, on, all: me && on.length > 0 && on.every(Boolean) });
    }
    const runs = []; let r = null;
    for (const s of slots) { if (s.all) { if (!r) runs.push(r = { a: s.i, ms: s.ms, b: s.i }); r.b = s.i + 1; } else r = null; }
    return { slots, runs, hours: slots.filter(s => s.all).length / 2 };
  }
  const api = { price, marginAtFob, BOXES, pack, cbm, local, day };
  if (typeof module !== 'undefined') module.exports = api; else root.Calc = api;
})(this);
