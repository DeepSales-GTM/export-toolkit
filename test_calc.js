// node test_calc.js
const assert = require('assert'), C = require('./calc.js');
const near = (a, b, m) => assert(Math.abs(a - b) < 1e-6, `${m}: ${a} != ${b}`);
// 손 계산: 원가 7,000원 / 1,400 = 5. 판매가 기준 마진 20% → 6.25. 준비 1,400,000/1,400/1,000 = 1
const d = { cost: 7000, qty: 1000, rate: 1400, margin: 20, marginBase: 'price', prep: 1400000, freight: 1000, ins: 0, dest: 500, duty: 10, vat: 20, clear: 250, dutyBase: 'cif', vatOn: true };
let r = C.price(d);
near(r.exw, 6.25, 'EXW'); near(r.fob, 7.25, 'FOB'); near(r.cfr, 8.25, 'CFR'); near(r.cif, 8.25, 'CIF 보험 0');
near(r.dap, 8.75, 'DAP'); // 관세 .825, 통관 .25, 부가세 (8.25+.825)*.2 = 1.815
near(r.ddp, 8.75 + .825 + .25 + 1.815, 'DDP');
near(Object.values(r.parts).reduce((a, b) => a + b), r.ddp, '구성 합계 = DDP');
near(C.price({ ...d, vatOn: false }).ddp, 9.825, 'DDP 부가세 제외');
near(C.price({ ...d, dutyBase: 'fob' }).parts.duty, .725, 'FOB 과세');
near(C.price({ ...d, marginBase: 'cost' }).exw, 6, '원가 가산');
r = C.price({ ...d, ins: 1 }); near(r.cif - r.cfr, r.cif * 1.1 * .01, '보험 = CIF 110% x 요율');
near(C.marginAtFob(d, 7.25).pct, 20, '목표가 역산');
assert(C.marginAtFob(d, 5.5).profit < 0, '손해 가격');
for (const x of [{ margin: 100 }, { qty: 0 }, { rate: NaN }, { cost: 0 }, { freight: -1 }]) assert(C.price({ ...d, ...x }).bad, JSON.stringify(x));
assert(!C.price({ ...d, margin: 120, marginBase: 'cost' }).bad, '원가 가산은 100% 초과 허용');
// 50x40x30 정방향: 20ft 11*5*7=385, 돌리면 14*4*7=392
let k = C.cbm({ l: 50, w: 40, h: 30, kg: 10, per: 24, qty: 3000, upright: true });
assert.equal(k.n, 125); near(k.vol, 7.5, 'CBM'); near(k.rt, 7.5, 'R/T'); assert.equal(k.fit[0].p.max, 392); assert.equal(k.fit[0].need, 1);
k = C.cbm({ l: 50, w: 40, h: 30, kg: 100, per: 1, qty: 300, upright: true });
assert.equal(k.fit[0].p.max, 280); assert.equal(k.fit[0].p.limit, '중량'); assert.equal(k.fit[0].need, 2); near(k.rt, 30, '중량 R/T');
assert.equal(C.cbm({ l: 700, w: 300, h: 300, kg: 1, per: 1, qty: 1, upright: true }).fit[0].need, null);
assert(C.cbm({ l: 0, w: 1, h: 1, kg: 1, per: 1, qty: 1 }).bad);
// 서머타임: 파리 겨울 09시 = KST 17시, 여름 09시 = KST 16시
const P = [{ tz: 'Europe/Paris' }];
assert.equal(C.day('2027-01-12', 9, 19, P).runs[0].a, 34); assert.equal(C.day('2027-07-13', 9, 19, P).runs[0].a, 32);
// LA: KST 월요일 오전은 현지 일요일이라 불가, 화요일은 가능
const L = [{ tz: 'America/Los_Angeles' }];
assert.equal(C.day('2027-01-11', 9, 19, L).hours, 0); assert.equal(C.day('2027-01-12', 9, 19, L).hours, 2);
assert.equal(C.day('2027-01-16', 9, 19, P).hours, 0, '서울 토요일');
assert.equal(C.day('2027-01-15', 9, 19, [{ tz: 'Asia/Riyadh', off: [5, 6] }]).hours, 0, '리야드 금요일');
assert.equal(C.day('2027-01-12', 9, 19, []).hours, 0, '도시 없음');
console.log('통과');
