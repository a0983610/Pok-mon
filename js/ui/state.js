// ---------- 狀態存網址＋本機（可存書籤、重新整理不清空） ----------
// 格式：#分頁?m=招式,招式&t=屬性,屬性&a=特性&p=隊員1屬性.屬性,@寶可夢key,...&f=d（雙打，單打不寫）&o=對手寶可夢key,...
//   &ps=隊員 1 的配招,隊員 2 的配招,...（每格「招式+招式+招式+招式.道具.特性.HP+攻擊+防禦+特攻+特防+速度 的能力點數.↑能力+↓能力」；
//   挑了寶可夢但配招全部清空的寫 -，沒寫的（舊網址）讀進來時填預設配招 defaultSet）
//   傷害計算：ca=攻擊方key&cd=防守方key&ce=攻擊方投資.HP投資.防禦投資.攻擊方速度投資.防守方速度投資（每個是能力點數，＋性格接 +、−性格接 -；
//   舊網址的 cv 是快選檔位的索引，讀得到但不再寫）
//   &cs=攻擊.特攻.防禦.特防.攻擊方速度.防守方速度能力變化&ci=攻擊方道具.防守方道具（和預設相同的空白，選了不帶寫 -）&cb=攻擊方特性.防守方特性&cw=天氣&cc=1（急所）&cx=加算招式
//   &ct=場地&ch=1（幫助）&cl=牆.牆&cn=1（灼傷）&cg=有順風的一方（a.d）&cz=麻痺的一方（a.d）&cr=1（戲法空間）
//   &cu=關掉「套用登錄配招」的一方（a.d）（和預設相同的不寫）&cp=關掉「能力點數用 Showdown 最常見的」的一方（a.d）
//   對戰中：bm＝我方場上位置 1.位置 2 的隊伍格子索引、bo＝對手場上位置的對手格子索引（空的位置空白）、bh＝我方各格剩下的 HP（全滿空白）、
//   bp＝對手各格剩下的 HP %（100 空白）、bs＝場上位置的能力變化（我方位置 1, 我方位置 2, 對手位置 1, 對手位置 2，每個「攻擊.防禦.特攻.特防.速度」，都 0 空白）、
//   bi＝對手各格標的道具（沒標的空白、用預設，沒有道具寫 -）、bb＝對手各格選的特性、bx／by＝我方／對手各格選的型態、bw＝天氣、bf＝場地、br=1（戲法空間）、bg＝有順風的一方（me.opp）、
//   bk＝我方這場帶的隊伍格子（. 分隔；照出戰選角時不寫，全部拿掉寫 -）、bv＝對手出場過的格子（. 分隔）、
//   bu＝對手各格用過的招式（招式 key 用 + 接）、bz＝對手各格改過的能力點數與性格（「HP+攻擊+防禦+特攻+特防+速度.↑+↓」，沒改的那半空白）、
//   bc＝異常狀態（我方 6 格, 對手 6 格；par／brn，沒有空白）、bl＝牆（我方.對手，各自 + 接）、bn＝我方道具沒了的格子（. 分隔）、
//   bd＝畫皮被揭穿了的格子（我方.對手，各自 + 接）
//   模擬對戰：sb＝我方自己點的帶出場格子（先發排第一，. 分隔；照出戰選角建議時不寫）、sv＝超級進化的格子（自己點過才寫）、
//   sk＝對手每種帶法打幾場（10 不寫）、sa＝決策方式 fast／fine（標準 std 不寫）
//   圖鑑：dx＝看的寶可夢 key
const STATE_KEY = 'pkmn-champions-state';
// 各格的值用逗號接起來，尾端空白的不寫
const joinTrim = a => { const s = a.slice(); while (s.length && !s[s.length - 1]) s.pop(); return s.join(','); };
// 隊伍（p、ps、f）的網址片段陣列；網址和記憶的隊伍共用
function teamQuery() {
  const q = [];
  const p = team.slots.map((s, i) => team.mons[i] ? '@' + team.mons[i] : s.join('.'));
  while (p.length && !p[p.length - 1]) p.pop();
  if (p.length) q.push('p=' + p.join(','));
  const ps = team.sets.map((s, i) => !team.mons[i] ? '' : s ? [s.moves.join('+'), s.item, s.ab, s.sp.join('+'), s.nat.join('+')].join('.') : '-');
  while (ps.length && !ps[ps.length - 1]) ps.pop();
  if (ps.length) q.push('ps=' + ps.join(','));
  if (team.fmt === 'd') q.push('f=d');
  return q;
}
function stateQuery() {
  const q = [];
  if (build.moves.length) q.push('m=' + build.moves.join(','));
  if (build.types.length) q.push('t=' + build.types.join(','));
  if (build.ab) q.push('a=' + build.ab);
  q.push(...teamQuery());
  const o = bring.opp.slice();
  while (o.length && !o[o.length - 1]) o.pop();
  if (o.length) q.push('o=' + o.join(','));
  if (calc.atk) q.push('ca=' + calc.atk);
  if (calc.def) q.push('cd=' + calc.def);
  const ce = c => INVS.map(([k]) => c[k][0] + (c[k][1] === 11 ? '+' : c[k][1] === 9 ? '-' : '')).join('.');
  if (ce(calc) !== ce(CALC0)) q.push('ce=' + ce(calc));
  if (calc.st.some(Boolean)) q.push('cs=' + calc.st.join('.'));
  // 道具和預設（defItem）不同才寫，選了不帶寫 -
  const ci = [['a', calc.atk, calc.aItem], ['d', calc.def, calc.dItem]].map(([s, k, v]) => k && v !== defItem(s, k) ? v || '-' : '');
  if (ci.some(Boolean)) q.push('ci=' + ci.join('.'));
  if (calc.aAb || calc.dAb) q.push('cb=' + calc.aAb + '.' + calc.dAb);
  if (calc.weather) q.push('cw=' + calc.weather);
  if (calc.crit) q.push('cc=1');
  if (calc.extra) q.push('cx=' + calc.extra);
  if (calc.terrain) q.push('ct=' + calc.terrain);
  if (calc.hh) q.push('ch=1');
  if (calc.walls.length) q.push('cl=' + calc.walls.join('.'));
  if (calc.burn) q.push('cn=1');
  if (calc.tw.length) q.push('cg=' + calc.tw.join('.'));
  if (calc.par.length) q.push('cz=' + calc.par.join('.'));
  if (calc.tr) q.push('cr=1');
  if (calc.noSet.length) q.push('cu=' + calc.noSet.join('.'));
  if (calc.noTop.length) q.push('cp=' + calc.noTop.join('.'));
  // 對戰中：隊伍或對手換過寶可夢的紀錄先清掉再存
  syncBattle();
  const pos = a => a.some(i => i >= 0) ? a.map(i => i < 0 ? '' : i).join('.') : '';
  [['bm', pos(battle.me)], ['bo', pos(battle.opp)], ['bh', joinTrim(battle.hp.map(v => v == null ? '' : String(v)))],
    ['bp', joinTrim(battle.ohp.map(v => v === 100 ? '' : String(v)))], ['bs', joinTrim([...battle.st.me, ...battle.st.opp].map(s => s.some(Boolean) ? s.join('.') : ''))],
    ['bi', joinTrim(battle.item)], ['bb', joinTrim(battle.ab)], ['bx', joinTrim(battle.form.me)], ['by', joinTrim(battle.form.opp)],
    ['bw', battle.weather], ['bf', battle.terrain], ['br', battle.tr ? '1' : ''], ['bg', battle.tw.join('.')],
    ['bk', battle.bring ? battle.bring.join('.') || '-' : ''], ['bv', battle.seen.map((v, i) => v ? i : -1).filter(i => i >= 0).join('.')],
    ['bu', joinTrim(battle.used.map(u => u.join('+')))], ['bz', joinTrim(battle.osp.map(o => o ? `${o.sp ? o.sp.join('+') : ''}.${o.nat ? o.nat.join('+') : ''}` : ''))],
    ['bc', joinTrim([...battle.status.me, ...battle.status.opp])], ['bl', BT_SIDES.some(s => battle.walls[s].length) ? BT_SIDES.map(s => battle.walls[s].join('+')).join('.') : ''],
    // 撒菱類：雙方各 4 位數（BT_HAZ 的順序，各幾層）
    ['bj', BT_SIDES.some(s => BT_HAZ.some(([k]) => battle.haz[s][k])) ? BT_SIDES.map(s => BT_HAZ.map(([k]) => battle.haz[s][k]).join('')).join('.') : ''],
    ['bn', battle.noItem.map((v, i) => v ? i : -1).filter(i => i >= 0).join('.')],
    ['bd', BT_SIDES.some(s => battle.bust[s].some(Boolean)) ? BT_SIDES.map(s => battle.bust[s].map((v, i) => v ? i : -1).filter(i => i >= 0).join('+')).join('.') : '']]
    .forEach(([k, v]) => { if (v) q.push(k + '=' + v); });
  if (sim.sel) {
    const pk = simMyPick();
    q.push('sb=' + (pk.slots.join('.') || '-'));
    if (sim.evo >= 0) q.push('sv=' + sim.evo);
  }
  if (sim.k !== SIM_KS[0]) q.push('sk=' + sim.k);
  if (sim.algo !== 'std') q.push('sa=' + sim.algo);
  if (dex.key) q.push('dx=' + dex.key);
  return q.join('&');
}
const stateHash = () => { const q = stateQuery(); return '#' + curTab + (q ? '?' + q : ''); };
function saveState() {
  try { history.replaceState(null, '', stateHash()); } catch (e) { /* file:// 某些瀏覽器不允許 */ }
  try { localStorage.setItem(STATE_KEY, stateQuery()); } catch (e) { /* 無痕或封鎖儲存時略過 */ }
}
// 網址 ps 的一格 → 寶可夢 key 的配招（見 useOf）：資料裡沒有的招式／道具／特性、超出範圍的點數不收，超級進化的特性與道具（超級石）是固定的也不收，
// 一般型態帶超級石不收（同登錄畫面不列），
// 性格要 ↑↓ 兩項都有才收；什麼都沒填就是 null（沒登錄）
function parseSet(s, key) {
  const [mv = '', item = '', ab = '', sp = '', nat = ''] = s.split('.');
  const num = (v, lo, hi) => { const n = Number(v); return Number.isInteger(n) && n >= lo && n <= hi ? n : 0; };
  const ms = mv.split('+'), pts = sp.split('+'), ns = nat.split('+').map(v => num(v, 1, 5));
  const set = { moves: [0, 1, 2, 3].map(n => Object.hasOwn(MOVES, ms[n] || '') ? ms[n] : ''), item: !MON[key].base && Object.hasOwn(ITEMS, item) && !isStone(item) ? item : '',
    ab: !MON[key].base && (Object.hasOwn(ABILS, ab) || Object.hasOwn(ABIL_ZH, ab)) ? ab : '',
    sp: [0, 1, 2, 3, 4, 5].map(n => num(pts[n], 0, 32)), nat: ns[0] && ns[1] ? [ns[0], ns[1]] : [0, 0] };
  return setFilled(set) ? set : null;
}
// 網址參數 kv 的隊伍（p、ps、f，見 teamQuery）讀進 team；6 格都重設（沒寫的格子清空）
const qIds = (s, sep, max) => [...new Set((s || '').split(sep).filter(id => IDS.includes(id)))].slice(0, max);
function loadTeam(kv) {
  const p = (kv.p || '').split(',');
  [0, 1, 2, 3, 4, 5].forEach(i => {
    const s = p[i] || '', m = s[0] === '@' && MON[s.slice(1)];
    team.slots[i] = m ? m.types.slice() : qIds(s, '.', 2);
    team.mons[i] = m ? m.key : '';
  });
  team.fmt = kv.f === 'd' ? 'd' : 's';
  const ps = (kv.ps || '').split(',');
  team.sets = team.mons.map((k, i) => !k || ps[i] === '-' ? null : ps[i] ? parseSet(ps[i], k) : defaultSet(k, team.fmt));
}
function loadState(q) {
  const kv = qKv(q);
  build.moves = qIds(kv.m, ',', 4);
  build.types = qIds(kv.t, ',', 2);
  build.ab = Object.hasOwn(AB, kv.a || '') ? kv.a : '';
  loadTeam(kv);
  (kv.o || '').split(',').slice(0, 6).forEach((k, i) => { bring.opp[i] = MON[k] ? k : ''; });
  calc.atk = MON[kv.ca] ? kv.ca : '';
  calc.def = MON[kv.cd] ? kv.cd : '';
  // 投資：先看 ce（點數＋性格），沒有就看舊網址的 cv（快選檔位索引，更舊的只有前 3 個），都沒有用預設；cs 舊網址只有前 4 個，缺的用 0
  const ce = (kv.ce || '').split('.'), cv = (kv.cv ? kv.cv.split('.') : []).map(Number);
  INVS.forEach(([k, , list, nat], i) => {
    const m = /^(\d{1,2})([+-]?)$/.exec(ce[i] || '');
    calc[k] = m && +m[1] <= 32 ? [+m[1], nat && m[2] ? (m[2] === '+' ? 11 : 9) : 10] : list[cv[i]] ? list[cv[i]].slice(0, 2) : CALC0[k].slice();
  });
  const st = (kv.cs || '').split('.').map(Number);
  calc.st = CALC0.st.map((_, i) => Number.isInteger(st[i]) && Math.abs(st[i]) <= 6 ? st[i] : 0);
  // 道具：- 是選了不帶，沒寫的用預設（defItem）
  const [ia = '', id = ''] = (kv.ci || '').split('.'), itemIn = (s, k, v) => v === '-' ? '' : v ? (itemOK(s, k, v) ? v : '') : defItem(s, k);
  calc.aItem = itemIn('a', calc.atk, ia);
  calc.dItem = itemIn('d', calc.def, id);
  // 特性只要是資料裡有的 key 就收，實際用哪個由 abOf 依這隻的常用特性決定
  const [ba, bd] = (kv.cb || '').split('.'), abKey = k => ABILS[k] || ABIL_ZH[k] ? k : '';
  calc.aAb = abKey(ba);
  calc.dAb = abKey(bd);
  calc.weather = WEATHERS.includes(kv.cw) ? kv.cw : '';
  calc.crit = kv.cc === '1';
  calc.extra = calcExtras(calc.atk).includes(kv.cx) ? kv.cx : '';
  calc.terrain = TERRAINS.includes(kv.ct) ? kv.ct : '';
  calc.hh = kv.ch === '1';
  calc.walls = WALLS.filter(w => (kv.cl || '').split('.').includes(w));
  calc.burn = kv.cn === '1';
  calc.tw = SIDES.filter(s => (kv.cg || '').split('.').includes(s));
  calc.par = SIDES.filter(s => (kv.cz || '').split('.').includes(s));
  calc.tr = kv.cr === '1';
  calc.noSet = SIDES.filter(s => (kv.cu || '').split('.').includes(s));
  calc.noTop = SIDES.filter(s => (kv.cp || '').split('.').includes(s));
  // 對戰中：位置要指到有寶可夢的格子、不重複；型態要是那格能切換的；對手的道具不收超級石、同一隊不重複（重複的留前面那隻的）
  Object.assign(battle, battle0());
  const cells = s => { const a = (s || '').split(','); return [0, 1, 2, 3, 4, 5].map(i => a[i] || ''); };
  const pos = (s, list) => { const a = (s || '').split('.'); return [0, 1].map(p => /^[0-5]$/.test(a[p] || '') && list[+a[p]] && a.indexOf(a[p]) === p ? +a[p] : -1); };
  battle.me = pos(kv.bm, team.mons);
  battle.opp = pos(kv.bo, bring.opp);
  battle.sel = { me: Math.max(0, battle.me.indexOf(-1)), opp: Math.max(0, battle.opp.indexOf(-1)) };
  battle.hp = cells(kv.bh).map((s, i) => /^\d{1,3}$/.test(s) && team.mons[i] ? +s : null);
  battle.ohp = cells(kv.bp).map(s => /^\d{1,3}$/.test(s) && +s <= 100 ? +s : 100);
  const sts = (kv.bs || '').split(','), stOf = s => { const a = (s || '').split('.').map(Number); return [0, 1, 2, 3, 4].map(n => Number.isInteger(a[n]) && Math.abs(a[n]) <= 6 ? a[n] : 0); };
  battle.st = { me: [stOf(sts[0]), stOf(sts[1])], opp: [stOf(sts[2]), stOf(sts[3])] };
  const seen = new Set();
  battle.item = cells(kv.bi).map((k, i) => {
    if (bring.opp[i] && k === '-') return k;
    if (!bring.opp[i] || !Object.hasOwn(ITEMS, k) || isStone(k) || seen.has(k)) return '';
    seen.add(k);
    return k;
  });
  battle.ab = cells(kv.bb).map((k, i) => bring.opp[i] && (Object.hasOwn(ABILS, k) || Object.hasOwn(ABIL_ZH, k)) ? k : '');
  BT_SIDES.forEach(side => { battle.form[side] = cells(kv[side === 'me' ? 'bx' : 'by']).map((k, i) => btForms(side, i).some(m => m.key === k) && k !== btKey0(side, i) ? k : ''); });
  battle.weather = WEATHERS.includes(kv.bw) ? kv.bw : '';
  battle.terrain = TERRAINS.includes(kv.bf) ? kv.bf : '';
  battle.tr = kv.br === '1';
  battle.tw = BT_SIDES.filter(s => (kv.bg || '').split('.').includes(s));
  // 這場帶的：- 是自己全部拿掉，沒寫是照出戰選角；只收挑了寶可夢的格子。對手出場過的只收有對手的格子
  const slots = s => [...new Set((s || '').split('.').filter(v => /^[0-5]$/.test(v)).map(Number))];
  battle.bring = kv.bk === '-' ? [] : kv.bk ? slots(kv.bk).filter(i => team.mons[i]).sort((x, y) => x - y) : null;
  battle.seen = [0, 1, 2, 3, 4, 5].map(i => !!bring.opp[i] && slots(kv.bv).includes(i));
  // 對手用過的招式：資料裡有的招式、不重複、最多 4 招；改過的能力點數（6 項 0～32、合計不超過 66）／性格（↑↓ 1～5 不同，或 0+0 不加減）
  battle.used = cells(kv.bu).map((s, i) => bring.opp[i] ? [...new Set(s.split('+').filter(k => Object.hasOwn(MOVES, k)))].slice(0, 4) : []);
  // 撒菱類：每位數不超過那種的最多層數
  const bj = (kv.bj || '').split('.');
  BT_SIDES.forEach((s, n) => { battle.haz[s] = Object.fromEntries(BT_HAZ.map(([k, max], j) => { const v = +(bj[n] || '')[j] || 0; return [k, v <= max ? v : 0]; })); });
  // 異常狀態只收 BT_STATUS 的、有寶可夢的格子；牆只收 BT_WALLS 的、不重複；我方道具沒了只收挑了寶可夢的格子
  const bc = (kv.bc || '').split(','), stOk = (k, list, i) => list[i] && BT_STATUS.some(([v]) => v && v === k) ? k : '';
  battle.status = { me: [0, 1, 2, 3, 4, 5].map(i => stOk(bc[i], team.mons, i)), opp: [0, 1, 2, 3, 4, 5].map(i => stOk(bc[6 + i], bring.opp, i)) };
  const bl = (kv.bl || '').split('.');
  battle.walls = { me: BT_WALLS.filter(w => (bl[0] || '').split('+').includes(w)), opp: BT_WALLS.filter(w => (bl[1] || '').split('+').includes(w)) };
  battle.noItem = [0, 1, 2, 3, 4, 5].map(i => !!team.mons[i] && slots(kv.bn).includes(i));
  // 畫皮破了：「我方格子+….對手格子+…」，只收有寶可夢的格子
  const bust = (kv.bd || '').split('.'), busted = (s, list) => [0, 1, 2, 3, 4, 5].map(i => !!list[i] && slots((s || '').replace(/\+/g, '.')).includes(i));
  battle.bust = { me: busted(bust[0], team.mons), opp: busted(bust[1], bring.opp) };
  battle.osp = cells(kv.bz).map((s, i) => {
    if (!bring.opp[i] || !s) return null;
    const [a = '', b = ''] = s.split('.'), sp = a.split('+').map(Number), nat = b.split('+').map(Number);
    const o = { sp: sp.length === 6 && sp.every(v => Number.isInteger(v) && v >= 0 && v <= 32) && sp.reduce((x, y) => x + y, 0) <= 66 ? sp : undefined,
      nat: nat.length === 2 && nat.every(v => Number.isInteger(v) && v >= 0 && v <= 5) && (nat[0] ? nat[1] && nat[0] !== nat[1] : !nat[1]) ? nat : undefined };
    return o.sp || o.nat ? o : null;
  });
  // 我方帶出場：只收挑了寶可夢、不重複的格子（- 是全部拿掉）；先發是第一個
  const sb = kv.sb == null ? null : kv.sb === '-' ? [] : [...new Set(kv.sb.split('.').filter(v => /^[0-5]$/.test(v)).map(Number))].filter(i => team.mons[i]).slice(0, BRING_N.s);
  Object.assign(sim, { sel: sb, lead: sb?.[0] ?? -1, evo: /^[0-5]$/.test(kv.sv || '') ? +kv.sv : -1 });
  sim.k = SIM_KS.includes(+kv.sk) ? +kv.sk : SIM_KS[0];
  sim.algo = SIM_ALGOS.some(a => a.id === kv.sa) ? kv.sa : 'std';
  dex.key = MON[kv.dx] ? kv.dx : '';
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-copy]');
  if (!b) return;
  try { await navigator.clipboard.writeText(location.href.split('#')[0] + stateHash()); b.textContent = '已複製 ✓'; }
  catch (err) { b.textContent = '請直接複製網址列'; }
  setTimeout(() => { b.textContent = '複製連結'; }, 1500);
});
