// ---------- 傷害計算 ----------
// atk／def：攻擊方／防守方寶可夢 key；ai：攻擊方投資；hi、di：防守方 HP、防禦／特防投資（投資都是 [能力點數, 性格 ×10]）；
// st：能力變化 [攻擊方攻擊, 攻擊方特攻, 防守方防禦, 防守方特防, 攻擊方速度, 防守方速度]；aItem／dItem：道具 key；aAb／dAb：選的特性（空＝用 abOf 的預設）；
// weather：天氣；crit：急所；extra：加算的招式；terrain：場地；hh：隊友用了幫助（只在雙打算）；walls：防守方的牆（WALLS 的 key）；burn：攻擊方灼傷；
// sa、sd：攻擊方、防守方速度投資；tw：有順風的一方、par：麻痺的一方（'a' 攻擊方／'d' 防守方）；tr：戲法空間；
// noSet：關掉「套用登錄配招」的一方（預設有登錄就套用；從「對手」帶進來的鏡像對手自動關掉，也可以自己關）；
// noTop：關掉「能力點數用 Showdown 最常見的」的一方（換寶可夢時打開；關掉就照這頁的投資檔位）
const CALC0 = { atk: '', def: '', ai: [32, 11], hi: [0, 10], di: [0, 10], st: [0, 0, 0, 0, 0, 0], aItem: '', dItem: '', aAb: '', dAb: '', weather: '', crit: false, extra: '',
  terrain: '', hh: false, walls: [], burn: false, sa: [32, 11], sd: [32, 11], tw: [], par: [], tr: false, noSet: [], noTop: [] };
// 我方隊伍裡寶可夢 key 登錄的配招（見 useOf；沒在隊上或沒登錄是 null）；calcSet＝這一方（'a'／'d'）實際套用的配招（關掉了就是 null）
const teamSetOf = key => { const i = key ? team.mons.indexOf(key) : -1; return i >= 0 ? team.sets[i] : null; };
const calcSet = s => calc.noSet.includes(s) ? null : teamSetOf(calc[s === 'a' ? 'atk' : 'def']);
// 這一方實際用的能力點數＋性格 { sp, nat }（見 invAt）：套用的登錄配招有填就用登錄的，不然用 Showdown 最常見的（topSpread）；
// 關掉了或沒有統計是 {}，照這頁的投資檔位。spName＝來源的名稱
const setSpread = s => { const set = calcSet(s); return set && hasSpread(set) ? set : null; };
const calcSpread = s => { const set = setSpread(s); return set ? { sp: set.sp, nat: set.nat } : !calc.noTop.includes(s) && topSpread(calc[s === 'a' ? 'atk' : 'def'], team.fmt) || {}; };
const spName = s => setSpread(s) ? '登錄配招' : 'Showdown 最常見';
// 套用配招時這一方的道具：登錄了就用登錄的（這一方帶不了、或不影響傷害／速度的算沒帶），沒登錄照這頁選的 cur
const itemFor = (side, set, key, cur) => set?.item ? (itemOK(side, key, set.item) ? set.item : '') : cur;
const WALLS = ['reflect', 'light-screen', 'aurora-veil'], SIDES = ['a', 'd'];
// 投資欄位：[calc 的 key, 快選檔位的元素 id, 快選檔位, 有沒有性格]（網址 ce 也照這個順序）
const INVS = [['ai', 'cAi', ATK_INV, true], ['hi', 'cHi', HP_INV, false], ['di', 'cDi', DEF_INV, true], ['sa', 'cSa', SPE_INV, true], ['sd', 'cSd', SPE_INV, true]];
// 快選檔位旁加能力點數（0～32）輸入和性格選單
INVS.forEach(([k, id, , nat]) => $('#' + id).insertAdjacentHTML('afterend', `<span class="c-inv">點數<input type="number" class="sel c-num" min="0" max="32" step="1"`
  + ` inputmode="numeric" data-inv="${k}" aria-label="能力點數（0～32）">${nat ? `<select class="sel" data-nat="${k}" aria-label="性格">`
  + '<option value="11">＋性格</option><option value="10">性格不加減</option><option value="9">−性格</option></select>' : ''}</span>`));
const calc = structuredClone(CALC0);
// 加算招式的選項：寶可夢 key 學得到、算得了的攻擊招式（learnKeys；2026-12-04 使用者選「只列學得到的」，原本列所有寶可夢的常用招式）
const calcExtras = key => MON[key] ? learnKeys(key).filter(canCalc) : [];
// 能力變化：下拉選單兩旁加 −1／+1／歸0 按鈕（data-st 是 calc.st 的索引，data-d 是增減量，0＝歸零）
['cSt0', 'cSt1', 'cSt2', 'cSt3', 'cSt4', 'cSt5'].forEach((id, i) => {
  const btn = (d, text) => `<button class="mini" data-st="${i}" data-d="${d}">${text}</button>`;
  $('#' + id).innerHTML = [6, 5, 4, 3, 2, 1, 0, -1, -2, -3, -4, -5, -6].map(v => `<option value="${v}">${v > 0 ? '+' + v : v < 0 ? '−' + -v : '0'}</option>`).join('');
  $('#' + id).insertAdjacentHTML('beforebegin', btn(-1, '−1'));
  $('#' + id).insertAdjacentHTML('afterend', btn(1, '+1') + btn(0, '歸0'));
});
// 加算招式選單（依屬性分組、威力高的在前）：看體重、看 HP 或速度的招式（WEIGHT_BP／VAR_BP）威力是 null，排在後面、寫「看體重」等
const BP_ZH = { 'crush-grip': '看對手 HP', 'hard-press': '看對手 HP', 'electro-ball': '看速度' };
function extraOptions(key) {
  if (!MON[key]) return '<option value="">（先選攻擊方）</option>';
  const ks0 = calcExtras(key);
  return `<option value="">（不加；只列${MON[key].zh}學得到的攻擊招式）</option>` + TYPES.map(t => {
    const ks = ks0.filter(k => MV(k)[1] === t.id).sort((x, y) => (MV(y)[3] ?? 0) - (MV(x)[3] ?? 0));
    return ks.length ? `<optgroup label="${t.zh}">${ks.map(k => `<option value="${k}">${MV(k)[0]}（${CAT_ZH[MV(k)[2]]} ${MV(k)[3] ?? BP_ZH[k] ?? '看體重'}）</option>`).join('')}</optgroup>` : '';
  }).join('');
}
const segHTML = (list, [sp, nat]) => list.map((x, i) => `<button data-v="${i}" aria-pressed="${x[0] === sp && x[1] === nat}">${x[2]}</button>`).join('');
// 道具選單上的效果說明；排序：通用的在前，屬性道具和樹果依屬性順序
function itemNote(v) {
  if (v.berry) return `${T[v.berry].zh}招式效果絕佳時減半`;
  if (v.sash) return 'HP 全滿時撐住一擊';
  if (v.balloon) return '地面招式打不到，被打中就破';
  if (v.type) return `${T[v.type].zh}招式 ×${v.gem ? '1.3，限一次' : '1.2'}`;
  if (v.cat) return `${CAT_ZH[v.cat]}招式 ×1.1`;
  if (v.final) return '×1.3';
  if (v.se) return '效果絕佳時 ×1.2';
  if (v.spe) return '速度 ×1.5';
  if (v.choice) return `${v.choice === 1 ? '攻擊' : '特攻'} ×1.5，只能連用同一招`;
  if (v.spd) return '特防 ×1.5，不能用變化招式';
  return '皮卡丘攻擊、特攻 ×2';
}
const itemRank = v => v.type || v.berry ? 1 + IDS.indexOf(v.type || v.berry) : 0;
// 這一方（side a 攻擊方／d 防守方）的寶可夢 key 能不能帶道具 item：超級進化要帶超級石，電氣球限皮卡丘
const itemOK = (side, key, item) => { const v = DMG_ITEMS[item], m = MON[key]; return !!v?.side.includes(side) && !m?.base && (!v.mon || (m && family(m) === v.mon)); };
// 這一方的寶可夢 key 預設的道具：Showdown 最常帶的（topItem）；這一方帶了沒作用（不影響傷害或速度）的算不帶
const defItem = (side, key) => { const k = topItem(key, team.fmt); return itemOK(side, key, k) ? k : ''; };
// 換邊後的道具：原本那邊的道具換邊後還有作用就留著，不然用這一邊的預設
const swapItem = (side, key, cur) => itemOK(side, key, cur) ? cur : defItem(side, key);
// 道具選單：只列影響傷害或速度的道具，這隻 Showdown 常帶的排前面
function itemOptions(side, key, cur) {
  if (MON[key]?.base) return '<option value="">超級進化（帶超級石）</option>';
  const use = Object.fromEntries((key && useOf(key, team.fmt)?.items) || []);
  const list = Object.entries(DMG_ITEMS).filter(([k]) => itemOK(side, key, k)).sort(([, x], [, y]) => itemRank(x) - itemRank(y));
  const opt = ([k, v]) => `<option value="${k}"${k === cur ? ' selected' : ''}>${ITEMS[k][0]}（${itemNote(v)}${use[k] ? `・這隻 ${use[k]}% 帶` : ''}）</option>`;
  const top = list.filter(([k]) => use[k]).sort(([x], [y]) => use[y] - use[x]), rest = list.filter(([k]) => !use[k]);
  return '<option value="">不帶影響傷害或速度的道具</option>'
    + (top.length ? `<optgroup label="這隻常帶">${top.map(opt).join('')}</optgroup>` : '')
    + `<optgroup label="${top.length ? '其他' : '影響傷害或速度的道具'}">${rest.map(opt).join('')}</optgroup>`;
}
// 寶可夢 key 實際用的特性（見 defAbOf，看目前的單打／雙打）
const abOf = (key, cur) => defAbOf(key, team.fmt, cur);
// 特性選單上算「影響這裡的計算」的：傷害（ATK_ABILS／DEF_ABILS）加上速度（speedOf）
const SPE_ABIL_KEYS = [...Object.keys(SPE_ABILS), 'quick-feet'];
const ATK_REL = new Set([...ATK_ABILS, ...SPE_ABIL_KEYS]), DEF_REL = new Set([...DEF_ABILS, ...SPE_ABIL_KEYS]);
// 特性選單：這隻的 Showdown 常用特性（附使用率），rel 以外的標「不影響這裡的計算」；超級進化只列固定特性
function abilOptions(rel, key, cur) {
  const m = MON[key], tag = k => rel.has(k) ? '' : '・不影響這裡的計算';
  if (!m) return '<option value="">（先選寶可夢）</option>';
  if (m.base) { const k = m.megaAbils[0] || ''; return `<option value="${k}">${abilZh(k) || '固定特性'}（超級進化${tag(k)}）</option>`; }
  const list = useOf(key, team.fmt)?.abils || [];
  if (!list.length) return '<option value="">沒有 Showdown 特性統計（不算特性）</option>';
  return list.map(([k, p]) => `<option value="${k}"${k === cur ? ' selected' : ''}>${abilZh(k) || k}（${p}%${tag(k)}）</option>`).join('');
}
// 出場就開天氣的特性（FIELD_SET 對應天氣）
const ENTRY_WEATHER = ['drought', 'drizzle', 'sand-stream', 'snow-warning'];
// 出場就開場地的特性（FIELD_SET 對應場地）
const ENTRY_TERRAIN = ['electric-surge', 'grassy-surge', 'misty-surge', 'psychic-surge'];
// 威嚇的效果見 intimidateOn（js/engine/damage.js，出戰選角的對位也用）
// 快選：我方隊伍（隊伍分析）挑了的寶可夢和對手（出戰選角）
// 對手後面接著列出牠常超級進化的超級進化型態（megaInfo 算進去的，同出戰選角的對位判斷）
function quickHTML(side) {
  const btn = (k, tip = '', opp = false) => `<button class="mini" data-side="${side}" data-k="${k}"${opp ? ' data-opp' : ''} aria-pressed="${calc[side] === k}"${tip ? ` title="${tip}"` : ''}>${MON[k].zh}</button>`;
  const mine = team.mons.filter(Boolean), opp = bring.opp.filter(Boolean);
  const oppBtns = opp.flatMap(k => [btn(k, '', true), ...megaInfo(MON[k], team.fmt).filter(x => x.counted)
    .map(x => btn(x.mon.key, `${MON[k].zh}${x.p != null ? `有 ${x.p}% 是這種超級進化` : '可能超級進化'}`, true))]);
  return (mine.length ? `<span class="meta">我方</span>${mine.map(k => btn(k)).join('')}` : '') + (opp.length ? `<span class="meta">對手</span>${oppBtns.join('')}` : '');
}
// 攻擊方／防守方各自的屬性篩選（不存網址，選好寶可夢就清掉）；有選屬性才列出符合的寶可夢
const calcPick = { atk: [], def: [] };
function calcListHTML(side) {
  const sel = calcPick[side];
  if (!sel.length) return '';
  const list = monsOfTypes(sel, team.fmt);
  return `<div class="b-label">有${sel.map(id => T[id].zh).join('＋')}屬性的寶可夢<span class="muted small">共 ${list.length} 隻${list.length ? `，依${FMT_ZH[team.fmt]}排名；點一下帶入` : ''}</span></div>`
    + (list.length ? `<div class="qpick">${list.map(m => `<button data-side="${side}" data-k="${m.key}">${m.zh}${chips(m.types)}</button>`).join('')}</div>`
      : '<p class="muted small b-intro">名單裡沒有這種屬性組合的寶可夢。</p>');
}
const hpPct = (v, hp) => Math.floor(v * 1000 / hp) / 10;
const stgText = v => v > 0 ? '+' + v : '−' + -v;
// 一句話總結 A 打 D：會被一擊打倒的招式，或最痛的一招（pre 放在句首；先制招式標出來，因為不看速度）
const mvName = k => `<b>${MV(k)[0]}</b>${FLAG.priority.has(k) ? '（先制）' : ''}`;
function dmgSumHTML(A, D, { ok, kos, top }, pre = '') {
  return kos.length ? `<div class="c-sum bad">${pre}${D.zh}會被一擊打倒：${kos.map(x => `${mvName(x.k)} ${koText(x.r.ko).text}`).join('、')}</div>`
    : top ? `<div class="c-sum good">${pre}${D.zh}不會被一擊打倒；最痛的是 ${mvName(top.k)} ${hpPct(top.r.min, top.r.hp)}～${hpPct(top.r.max, top.r.hp)}%，${koText(top.r.ko).text}</div>`
    : ok.length ? `<div class="c-sum good">${pre}${A.zh}的招式對${D.zh}都沒有效果。</div>` : '';
}
function calcHTML() {
  // sa／sd：兩方套用的我方登錄配招（calcSet）：有填的特性、道具、招式用登錄的，沒填的照這頁的設定；能力點數與性格見 calcSpread
  const sa = calcSet('a'), sd = calcSet('d');
  const aab = sa?.ab || abOf(calc.atk, calc.aAb), dab = sd?.ab || abOf(calc.def, calc.dAb);
  const aItem = itemFor('a', sa, calc.atk, calc.aItem), dItem = itemFor('d', sd, calc.def, calc.dItem);
  // 特性變身者（百變怪）：變成對面那隻（imposterVs，同出戰選角）：寶可夢、能力點數與性格（沒有的照對面那一方的投資檔位）、特性、招式照對面的，
  // HP（照自己的 HP 投資）、道具照自己的；兩邊都是變身者時後變的失敗。X／Y＝實際算的攻擊方／防守方，A／D 是畫面上的名字與種族值
  const full = (key, sp, ab, item, set, speInv) => ({ key, ...sp, atkInv: calc.ai, hp: calc.hi, defInv: calc.di, speInv, ab, item, set });
  const X = imposterVs(full(calc.atk, calcSpread('a'), aab, aItem, sa, calc.sa), full(calc.def, calcSpread('d'), dab, dItem, sd, calc.sd));
  const Y = imposterVs(full(calc.def, calcSpread('d'), dab, dItem, sd, calc.sd), X);
  const nm = Z => Z.tfFrom ? { zh: `${MON[Z.tfFrom].zh}（變身成${MON[Z.key].zh}）` } : MON[Z.key];
  const A = nm(X), D = nm(Y), Ab = MON[X.key], Db = MON[Y.key];
  const spA = X.sp ? { sp: X.sp, nat: X.nat } : {}, spD = Y.sp ? { sp: Y.sp, nat: Y.nat } : {};
  const a = { key: X.key, inv: calc.ai, ...spA, st: { atk: calc.st[0], spa: calc.st[1] }, item: aItem, ab: X.ab, set: X.set };
  const d = { key: Y.key, hp: calc.hi, inv: calc.di, ...spD, st: { def: calc.st[2], spd: calc.st[3] }, item: dItem, ab: Y.ab, maxHp: Y.maxHp };
  const sps = [spA, spD], XY = [X, Y];
  // 速度：變身的照對面那隻的速度投資（X／Y 的 speInv），道具照自己的
  const { spd, first } = speedPair(...SIDES.map((s, i) => ({ key: XY[i].key, inv: XY[i].speInv, ...sps[i], st: calc.st[4 + i], item: [aItem, dItem][i],
    ab: XY[i].ab, tw: calc.tw.includes(s), par: calc.par.includes(s), status: calc.par.includes(s) || (!i && calc.burn) })), { weather: calc.weather, terrain: calc.terrain, tr: calc.tr });
  const hh = calc.hh && team.fmt === 'd';
  // last：特性分析看誰晚出招（同 duel：照上面的先後，同速兩邊都算）；learn：沒有常用招式統計時改列學得到的（每個屬性最痛一招，見 dmgRows）；
  // spe：電球看上面算的雙方速度
  const o = { fmt: team.fmt, weather: calc.weather, crit: calc.crit, terrain: calc.terrain, hh, walls: calc.walls, burn: calc.burn, learn: true };
  const fw = dmgRows({ ...a, spe: spd[0].v }, { ...d, spe: spd[1].v }, { ...o, last: first !== 0 }, calc.extra), { ok, why } = fw;
  // 反擊＝防守方打攻擊方，和按「⇄ 對調」看到的一樣：特性跟著寶可夢、投資檔位不動（攻擊投資套在防守方、HP／防禦投資套在攻擊方），
  // 道具照對調後的（swapItem：原本的道具換邊後還有作用就留著，不然用那一邊的預設），能力變化、加算招式、灼傷、幫助、牆不算；天氣、場地、急所照舊。
  // 套用登錄配招的一方道具照登錄的；能力點數與性格是登錄的或 Showdown 最常見的（calcSpread）時跟著寶可夢走（那隻自己的，反過來打也一樣）
  const bk = dmgRows({ key: Y.key, inv: calc.ai, ...spD, st: { atk: 0, spa: 0 }, item: itemFor('a', sd, calc.def, swapItem('a', calc.def, calc.dItem)), ab: Y.ab, set: Y.set, spe: spd[1].v },
    { key: X.key, hp: calc.hi, inv: calc.di, ...spA, st: { def: 0, spd: 0 }, item: itemFor('d', sa, calc.atk, swapItem('d', calc.atk, calc.aItem)), ab: X.ab, maxHp: X.maxHp, spe: spd[0].v },
    { ...o, hh: false, walls: [], burn: false, last: first !== 1 }, '');
  const spdText = (m, i) => `${m.zh} <b>${spd[i].v}</b><span class="meta">（${[sps[i].sp ? `${XY[i].tfFrom ? '對面的' : spName(SIDES[i])} 點數 ${sps[i].sp[5]}${NAT_ZH[natOf(sps[i].nat, 5)]}`
    : `投資 ${invName(SPE_INV, XY[i].speInv)}`, calc.st[4 + i] && `速度 ${stgText(calc.st[4 + i])}`, ...spd[i].notes].filter(Boolean).join('・')}）</span>`;
  // 上方的能力值（套用登錄配招時照登錄的點數與性格；變身的照對面那隻的種族值，HP 照自己的）
  const statAt = (m, x, i, inv) => i === 0 && x.maxHp ? x.maxHp : (([p, n]) => statOf(m.bs[i], p, i, n))(invAt(x, i, inv));
  const aname = X.tfFrom ? '變身：能力照對面的' : spA.sp ? spName('a') : invName(ATK_INV, calc.ai);
  const dname = Y.tfFrom ? '變身：HP 照自己的、其他能力照對面的' : spD.sp ? spName('d') : `HP ${invName(HP_INV, calc.hi)}・防禦／特防 ${invName(DEF_INV, calc.di)}`;
  const aItemZh = sa?.item || calc.aItem, dItemZh = sd?.item || calc.dItem;
  const stg = (v, zh) => v ? `<span>${zh} ${stgText(v)}</span>` : '';
  const row = ({ k, p, r }) => {
    const head = `<b>${MV(k)[0]}</b>${chip(r.type)}${mtag(r.eff)}<span class="meta">${CAT_ZH[r.cat]} ${r.power}`
      + `${r.hits > 1 ? ` ×${r.hits} 下${r.hitNote ? `（${r.hitNote}）` : ''}` : ''}${r.stab > 4096 ? `・本系${r.stab > 6144 ? ' ×2' : ''}` : ''}`
      + `${r.spread ? '・範圍 ×0.75' : ''}${ALWAYS_CRIT.has(k) ? '・必定急所' : ''}${FLAG.priority.has(k) ? '・先制' : ''}・${p ? (X.set?.moves.some(Boolean) ? '登錄' : `使用率 ${p}%`) : fw.learn && k !== calc.extra ? '學得到' : '加算'}</span>`;
    if (!r.eff) return `<div class="dmg"><div class="dmg-h">${head}<span class="ko">沒有效果${r.immuneBy ? `（${abilZh(r.immuneBy)}）` : r.blockedBy ? `（${r.blockedBy}）` : ''}</span></div></div>`;
    const lo = hpPct(r.min, r.hp), hi = hpPct(r.max, r.hp), kt = koText(r.ko);
    const extra = [...r.notes, r.berry && `${ITEMS[dItem][0]}減半第一下`, r.endured && `${ITEMS[r.endured]?.[0] || abilZh(r.endured)}撐住第一下`].filter(Boolean);
    return `<div class="dmg"><div class="dmg-h">${head}<span class="ko k${kt.n}">${kt.text}</span></div>`
      + `<div class="dmg-bar"><span style="width:${Math.min(100, lo)}%"></span><span class="rng" style="width:${Math.min(100, hi) - Math.min(100, lo)}%"></span></div>`
      + `<div class="meta">${lo}～${hi}%（${r.min}～${r.max}／HP ${r.hp}）${extra.map(s => '・' + s).join('')}</div></div>`;
  };
  // 提示：開天氣／場地的特性和目前天氣／場地不同、防守方有威嚇（攻擊方能力變化還沒調時）
  const hints = [[A, aab], [D, dab]].flatMap(([m, k]) => {
    const f = FIELD_SET[k], wx = ENTRY_WEATHER.includes(k), cur = wx ? calc.weather : calc.terrain;
    if (!(wx || ENTRY_TERRAIN.includes(k)) || f === cur) return [];
    return `<div class="x-line"><span class="x-msg">${m.zh}的${abilZh(k)}出場會變${FIELD_ZH[f]}，目前是${FIELD_ZH[cur] || (wx ? '無天氣' : '無場地')}</span>`
      + `<button class="mini" data-set${wx ? 'w' : 't'}="${f}">改成${FIELD_ZH[f]}</button></div>`;
  });
  // 攻擊方是變身的：先吃威嚇再變身，能力變化會被抄成對面的，不提示
  const im = dab === 'intimidate' && !X.tfFrom && intimidateOn(aab);
  if (im && !calc.st[0] && !calc.st[1]) {
    const txt = [im[0] && `攻擊 ${im[0] > 0 ? '+' : '−'}${Math.abs(im[0])}`, im[1] && `特攻 +${im[1]}`].filter(Boolean).join('、');
    hints.push(`<div class="x-line"><span class="x-msg">${D.zh}的${abilZh(dab)}出場會讓${A.zh}${txt}</span><button class="mini" data-im="${im.join('.')}">套用${txt}</button></div>`);
  }
  // 能力點數合計超過 66（每隻六項合計的上限）：攻擊方算攻擊／特攻＋速度，防守方算 HP＋防禦／特防＋速度
  // （用登錄點數的一方在隊伍分析提示，用 Showdown 最常見的一方不會超過，這裡都不算）
  [['攻擊方', A, [['攻擊／特攻', calc.ai], ['速度', calc.sa]], spA], ['防守方', D, [['HP', calc.hi], ['防禦／特防', calc.di], ['速度', calc.sd]], spD]].forEach(([side, m, parts, sp]) => {
    if (sp.sp) return;
    const sum = parts.reduce((s, [, v]) => s + v[0], 0);
    if (sum > 66) hints.push(`<div class="x-line"><span class="x-msg">⚠ ${side}${m.zh}的能力點數 ${parts.map(([zh, v]) => `${zh} ${v[0]}`).join('＋')}＝${sum}，超過上限 66</span></div>`);
  });
  return `<div class="res-head">${A.zh}${chips(Ab.types)} → ${D.zh}${chips(Db.types)}`
    + `<span class="muted small">（${[FMT_ZH[team.fmt], FIELD_ZH[calc.weather], FIELD_ZH[calc.terrain], calc.tr && '戲法空間', hh && '幫助', calc.burn && '灼傷',
      ...calc.walls.map(w => MOVES[w][0]), calc.crit && '急所'].filter(Boolean).join('・')}）</span></div>`
    + `<div class="bst">攻擊方（${aname}）<span>攻擊 <b>${statAt(Ab, a, 1, calc.ai)}</b></span><span>特攻 <b>${statAt(Ab, a, 3, calc.ai)}</b></span>`
    + `${stg(calc.st[0], '攻擊')}${stg(calc.st[1], '特攻')}${X.ab ? `<span>${abilZh(X.ab) || '固定特性'}</span>` : ''}${aItemZh ? `<span>${ITEMS[aItemZh][0]}</span>` : ''}</div>`
    + `<div class="bst">防守方（${dname}）<span>HP <b>${statAt(Db, d, 0, calc.hi)}</b></span>`
    + `<span>防禦 <b>${statAt(Db, d, 2, calc.di)}</b></span><span>特防 <b>${statAt(Db, d, 4, calc.di)}</b></span>`
    + `${stg(calc.st[2], '防禦')}${stg(calc.st[3], '特防')}${Y.ab ? `<span>${abilZh(Y.ab) || '固定特性'}</span>` : ''}${dItemZh ? `<span>${ITEMS[dItemZh][0]}</span>` : ''}</div>`
    + hints.join('')
    + `<div class="c-sum info">速度：${spdText(A, 0)} ／ ${spdText(D, 1)} → `
    + `${first < 0 ? '同速，誰先動各 50%' : `<b>${first ? D.zh : A.zh}</b>先動${calc.tr ? '（戲法空間：速度慢的先動）' : ''}`}`
    + '（先制招式不看速度）</div>'
    + dmgSumHTML(A, D, fw)
    + (dmgSumHTML(D, A, bk, `反擊（${D.zh}打回來${bk.learn ? '，沒有常用招式統計、照學得到的招式' : ''}）：`)
      || `<div class="c-sum">反擊（${D.zh}打回來）：${bk.learn ? '學得到' : '常用'}招式裡沒有能算傷害的攻擊招式。</div>`)
    + (fw.learn ? `<p class="muted small b-intro">${A.zh}在${FMT_ZH[team.fmt]}沒有 Showdown 常用招式統計，下面改列學得到的攻擊招式裡每個屬性最痛的一招（實際配招不一定有）；`
      + '其他招式可以用上面的「加算招式」選。</p>' : '')
    + ok.map(row).join('')
    + Object.entries(why).map(([w, ns]) => `<div class="x-line"><span class="x-msg">不算（${w}）：</span>${ns.join('、')}</div>`).join('')
    + '<p class="note">※ 公式照 Smogon damage-calc 的寶可夢冠軍版：Lv50、個體值 31，算進能力值與投資、本系 ×1.5、屬性相剋、亂數 85～100%（16 段）、'
    + '雙打範圍招式 ×0.75、天氣、急所 ×1.5、能力變化、特性、道具。投資套在這招用到的那項能力：物理招看攻擊打防禦、特殊招看特攻打特防（精神衝擊打防禦、撲擊用自己的防禦）；'
    + '「滿投資」＝能力點數 32，「＋性格」再 ×1.1；也可以在檔位旁直接輸入能力點數（每項 0～32，六項合計最多 66）並選性格'
    + '（＋性格 ×1.1、−性格 ×0.9；HP 沒有性格），超過 66 時結果上方會提示。上方能力值是投資後、能力變化前的數字。列出的招式是 Showdown 常用招式裡的攻擊招式，依傷害由高到低排；'
    + '沒有常用招式統計的寶可夢改列學得到的攻擊招式裡每個屬性最痛的一招（標「學得到」）。「加算招式」只列攻擊方學得到的攻擊招式（超級進化沿用原型的招式表，同圖鑑）。'
    + '道具預設這隻 Showdown 最常帶的（帶在這一方沒作用、不影響傷害或速度的算不帶），可在選單改。'
    + '特性：超級進化用固定特性，其他預設用 Showdown 使用率最高的，可在選單改；要看場上狀況的不算（如猛火、引火的強化、正電／負電、分析、大將、鬥爭心、畫皮），'
    + '毅力在勾「灼傷」時算（攻擊 ×1.5、不減半）。開天氣、開場地的特性和威嚇不會自動套用，結果上方會提示。破格會無視防守方的特性。電光束出招前特攻 +1 已算進去。'
    + '特性是變身者的（百變怪）照變成對面那隻算：寶可夢、能力點數與性格（對面沒有的照這頁的投資檔位）、特性、招式照對面的，HP 與道具照自己的'
    + '（兩邊都是變身者時後變的失敗，同「出戰選角」）；能力變化照這頁設定的。'
    + '幫助（雙打才有）威力 ×1.5；灼傷時物理招式傷害 ×½。反射壁擋物理、光牆擋特殊、極光幕兩種都擋（不和前兩者疊加），單打 ×½、雙打 ×⅔；'
    + '急所、穿透無視牆，劈瓦、精神之牙、怒牛會先打破牆。場地：在地面上（不是飛行屬性、沒有飄浮）的攻擊方用電氣／青草／精神場地對應屬性的招式威力 ×1.3；'
    + '打在地面上的防守方時，薄霧場地讓龍招式、青草場地讓地震／重踏威力 ×½，精神場地擋下先制招式；大地波動、電力上升、廣域戰力、薄霧炸裂照場地改變威力或屬性，'
    + '草之毛皮在青草場地防禦 ×1.5。拍落當作對手有帶道具：第一下威力 ×1.5，道具被拍掉後連用不再加倍（超級進化帶的超級石拍不掉、不加倍；黏著每下都加倍）。'
    + '其他威力有條件會變的招式（如雜技、憤怒之拳）以基本威力計，噴火／噴水／巨龍威能以 HP 全滿計；捏碎／硬壓以防守方 HP 全滿計，電球照上面的雙方速度算；'
    + '固定傷害、要先蓄力的招式（如地球上投、噴出）不算。'
    + '幾擊＝連續用同一招幾次打倒，不含回復、吃剩的東西、文柚果；抗性樹果、多重鱗片只算第一下，氣勢披帶、結實只在 HP 全滿時撐住一下。'
    + '速度也照 Smogon 冠軍版：速度投資（能力點數與性格，投資檔位預設 32＋性格，即最速）→ 能力變化 → 順風 ×2、葉綠素／悠游自如／撥沙／撥雪在對應天氣與衝浪之尾在電氣場地 ×2、'
    + '飛毛腿在麻痺或灼傷時 ×1.5、講究圍巾 ×1.5 → 麻痺 ×½（飛毛腿不減）；同速時誰先動各 50%。先制招式（標「先制」）不看速度；'
    + '勾「戲法空間」時速度慢的先動（同 Pokémon Showdown，同速仍各 50%、先制招式仍優先）；不含加速這類回合中的變化。'
    + `快選的「對手」會接著列出牠 Showdown 統計有 ${ROLE_PCT}% 以上是超級進化的超級進化型態（同出戰選角的判斷）。`
    + '「反擊」＝防守方打攻擊方最痛的一招，和按「⇄ 對調」看到的相同：投資檔位不動'
    + '（上方的攻擊投資套在防守方、HP／防禦投資套在攻擊方；用登錄的或 Showdown 最常見的能力點數時跟著寶可夢走），'
    + '道具照對調後的（原本的道具換邊後沒作用就用那一邊的預設），能力變化、灼傷、幫助、牆不算。'
    + '能力點數與性格預設用 Showdown 這隻最常見的點數＋性格組合，'
    + '6 項各自套用（物理招看攻擊、特殊招看特攻），這時投資檔位收起來；取消勾選「用 Showdown 最常見的」就改用投資檔位，沒有統計的寶可夢直接用投資檔位。'
    + '選到「隊伍分析」登錄了配招的我方隊員時，預設套用登錄的招式、特性、道具、能力點數與性格（反擊也照登錄的投資與道具；沒填的欄位照這頁的設定，點數沒填用 Showdown 最常見的），'
    + '列出的招式標「登錄」；從「對手」快選或出戰選角帶進來的對手剛好和我方隊員是同一隻（鏡像對戰）時，那一方自動關掉「套用」，其他情況可以自己關。</p>';
}
function renderCalc() {
  [['atk', 'aItem', 'a', '#cAtk', '#cAtkQ', '#cAItem', 'aAb', '#cAAb', ATK_REL], ['def', 'dItem', 'd', '#cDef', '#cDefQ', '#cDItem', 'dAb', '#cDAb', DEF_REL]]
    .forEach(([side, it, s, inp, q, sel, ab, abSel, rel]) => {
      if (calc[it] && !itemOK(s, calc[side], calc[it])) calc[it] = '';
      $(inp).innerHTML = calc[side] ? `${MON[calc[side]].zh}${chips(MON[calc[side]].types)}`
        : '<span class="muted small">還沒選；點下方我方／對手，或選屬性找寶可夢</span>';
      $(q).innerHTML = quickHTML(side);
      renderPick($(inp + 'P'), calcPick[side]);
      $(inp + 'L').innerHTML = calcListHTML(side);
      $(sel).innerHTML = itemOptions(s, calc[side], calc[it]);
      $(sel).disabled = !!MON[calc[side]]?.base;
      $(abSel).innerHTML = abilOptions(rel, calc[side], abOf(calc[side], calc[ab]));
      $(abSel).disabled = $(abSel).options.length < 2;
      // 我方登錄了配招：這一方多一列「套用」開關；套用時登錄的特性／道具鎖住選單顯示登錄的，有登錄能力點數或性格就收起投資檔位
      const own = teamSetOf(calc[side]), set = calcSet(s), row = $(s === 'a' ? '#cASet' : '#cDSet');
      row.hidden = !own;
      row.innerHTML = own ? `<span class="c-l">配招</span><label class="check"><input type="checkbox" data-useset="${s}"${set ? ' checked' : ''}> 套用隊伍分析登錄的配招</label>`
        + `<span class="muted small">${[own.moves.filter(Boolean).map(k => MOVES[k][0]).join('・'), hasSpread(own) && '能力點數與性格'].filter(Boolean).join('；')}</span>` : '';
      if (set?.item && !MON[calc[side]].base) {
        $(sel).innerHTML = `<option value="">登錄：${ITEMS[set.item][0]}${itemOK(s, calc[side], set.item) ? '' : '（不影響這裡的計算）'}</option>`;
        $(sel).disabled = true;
      }
      if (set?.ab) { $(abSel).innerHTML = `<option value="">登錄：${abilZh(set.ab) || set.ab}</option>`; $(abSel).disabled = true; }
      // 沒用登錄的點數、這隻有 Showdown 點數統計：多一列「用 Showdown 最常見的」開關；用登錄的或 Showdown 的點數時收起投資檔位
      const top = !setSpread(s) && topSpread(calc[side], team.fmt), trow = $(s === 'a' ? '#cATop' : '#cDTop');
      trow.hidden = !top;
      trow.innerHTML = top ? `<span class="c-l">能力點數</span><label class="check"><input type="checkbox" data-usetop="${s}"${calc.noTop.includes(s) ? '' : ' checked'}> 用 Showdown 最常見的</label>`
        + `<span class="muted small">${spText(top.sp)}；${natText(top.nat)}</span>` : '';
      (s === 'a' ? ['cAi', 'cSa'] : ['cHi', 'cDi', 'cSd']).forEach(id => { $('#' + id).closest('.c-f').hidden = !!calcSpread(s).sp; });
    });
  // 正在輸入的點數欄不覆寫（離開欄位時 change 會再重畫成實際的值）
  INVS.forEach(([k, id, list]) => {
    $('#' + id).innerHTML = segHTML(list, calc[k]);
    const num = document.querySelector(`[data-inv="${k}"]`), nat = document.querySelector(`[data-nat="${k}"]`);
    if (num !== document.activeElement) num.value = calc[k][0];
    if (nat) nat.value = calc[k][1];
  });
  calc.st.forEach((v, i) => { $('#cSt' + i).value = v; });
  $('#cExtra').innerHTML = extraOptions(calc.atk);
  $('#cExtra').value = calc.extra;
  $('#cW').innerHTML = [['', '無天氣'], ...WEATHERS.map(w => [w, FIELD_ZH[w]])].map(([w, zh]) => `<button data-w="${w}" aria-pressed="${calc.weather === w}">${zh}</button>`).join('');
  $('#cT').innerHTML = [['', '無場地'], ...TERRAINS.map(t => [t, FIELD_ZH[t]])].map(([t, zh]) => `<button data-t="${t}" aria-pressed="${calc.terrain === t}">${zh}</button>`).join('');
  $('#cCrit').checked = calc.crit;
  $('#cTR').checked = calc.tr;
  $('#cBurn').checked = calc.burn;
  $('#cHH').checked = calc.hh;
  $('#cHHw').hidden = team.fmt !== 'd';
  document.querySelectorAll('[data-wall]').forEach(c => { c.checked = calc.walls.includes(c.dataset.wall); });
  document.querySelectorAll('[data-tw]').forEach(c => { c.checked = calc.tw.includes(c.dataset.tw); });
  document.querySelectorAll('[data-par]').forEach(c => { c.checked = calc.par.includes(c.dataset.par); });
  document.querySelectorAll('#cFmt button').forEach(b => b.setAttribute('aria-pressed', b.dataset.fmt === team.fmt));
  $('#cResult').innerHTML = calc.atk && calc.def ? calcHTML()
    : '<p class="empty">選好攻擊方和防守方後，這裡會列出攻擊方常用攻擊招式打過去的傷害、佔防守方 HP 的比例，以及幾下會被打倒。</p>';
  saveState();
}
// 換寶可夢時那一方的道具改成這隻的預設（defItem）、能力點數改回用 Showdown 最常見的，清掉選的特性和麻痺；換攻擊方也清掉加算招式和灼傷
// （灼傷、麻痺是那一隻的狀態；幫助、牆、順風、天氣、場地是場上的，留著）。
// 選好就清掉那一方的屬性篩選，收起清單。opp＝從「對手」帶進來的：我方隊伍剛好也有這隻（鏡像）時，這一方不套我方登錄的配招
function setCalcMon(side, key, opp = false) {
  calcPick[side] = [];
  if (calc[side] !== key) {
    calc[side] = key;
    if (side === 'atk') { calc.aItem = defItem('a', key); calc.aAb = calc.extra = ''; calc.burn = false; } else { calc.dItem = defItem('d', key); calc.dAb = ''; }
    calc.par = calc.par.filter(s => s !== side[0]);
    calc.noTop = calc.noTop.filter(s => s !== side[0]);
  }
  calc.noSet = SIDES.filter(s => s === side[0] ? opp && !!teamSetOf(key) : calc.noSet.includes(s));
  renderCalc();
}
$('#p-calc').addEventListener('click', e => {
  const b = e.target.closest('button'), seg = b?.closest('.seg')?.id;
  if (!b) return;
  if (b.dataset.k) setCalcMon(b.dataset.side, b.dataset.k, b.dataset.opp != null);
  else if (b.classList.contains('tbtn')) { toggleSel(calcPick[b.closest('.c-pick').dataset.side], b.dataset.id, 2); renderCalc(); }
  else if (INVS.some(x => x[1] === seg)) { const [k, , list] = INVS.find(x => x[1] === seg); calc[k] = list[+b.dataset.v].slice(0, 2); renderCalc(); }
  else if (seg === 'cW') { calc.weather = b.dataset.w; renderCalc(); }
  else if (seg === 'cT') { calc.terrain = b.dataset.t; renderCalc(); }
  else if (b.dataset.setw) { calc.weather = b.dataset.setw; renderCalc(); }
  else if (b.dataset.sett) { calc.terrain = b.dataset.sett; renderCalc(); }
  else if (b.dataset.im) { [calc.st[0], calc.st[1]] = b.dataset.im.split('.').map(Number); renderCalc(); }
  else if (b.dataset.st) { const i = +b.dataset.st, d = +b.dataset.d; calc.st[i] = d ? Math.max(-6, Math.min(6, calc.st[i] + d)) : 0; renderCalc(); }
});
$('#p-calc').addEventListener('change', e => {
  const id = e.target.id;
  if (/^cSt\d$/.test(id)) calc.st[+id[3]] = +e.target.value;
  else if (id === 'cAItem') calc.aItem = e.target.value;
  else if (id === 'cDItem') calc.dItem = e.target.value;
  else if (id === 'cAAb') calc.aAb = e.target.value;
  else if (id === 'cDAb') calc.dAb = e.target.value;
  else if (id === 'cExtra') calc.extra = e.target.value;
  else if (id === 'cCrit') calc.crit = e.target.checked;
  else if (id === 'cTR') calc.tr = e.target.checked;
  else if (id === 'cBurn') calc.burn = e.target.checked;
  else if (id === 'cHH') calc.hh = e.target.checked;
  else if (e.target.dataset.wall) calc.walls = WALLS.filter(w => w === e.target.dataset.wall ? e.target.checked : calc.walls.includes(w));
  else if (e.target.dataset.tw) calc.tw = SIDES.filter(s => s === e.target.dataset.tw ? e.target.checked : calc.tw.includes(s));
  else if (e.target.dataset.par) calc.par = SIDES.filter(s => s === e.target.dataset.par ? e.target.checked : calc.par.includes(s));
  else if (e.target.dataset.nat) calc[e.target.dataset.nat] = [calc[e.target.dataset.nat][0], +e.target.value];
  else if (e.target.dataset.useset) calc.noSet = SIDES.filter(s => s === e.target.dataset.useset ? !e.target.checked : calc.noSet.includes(s));
  else if (e.target.dataset.usetop) calc.noTop = SIDES.filter(s => s === e.target.dataset.usetop ? !e.target.checked : calc.noTop.includes(s));
  else if (e.target.dataset.inv) e.target.value = calc[e.target.dataset.inv][0];
  else return;
  renderCalc();
});
// 能力點數：邊打邊算，夾在 0～32；清空時先不動，離開欄位（change）再重畫成目前的值
$('#p-calc').addEventListener('input', e => {
  const k = e.target.dataset.inv;
  if (!k || e.target.value === '') return;
  calc[k] = [Math.max(0, Math.min(32, Math.round(+e.target.value) || 0)), calc[k][1]];
  renderCalc();
});
$('#cFmt').addEventListener('click', setFmt);
// 對調：特性和速度相關的（速度投資、速度變化、麻痺、那一方的順風）、「用 Showdown 最常見的點數」開關跟著寶可夢走；道具換邊後還有作用就留著（兩邊都有作用的只有講究圍巾），
// 不然用那一邊的預設（swapItem）；攻擊／防禦類能力變化、加算招式和只屬於某一方的灼傷、幫助、牆清掉（天氣、場地、戲法空間留著）
$('#cSwap').addEventListener('click', () => {
  const [ai, di] = [calc.aItem, calc.dItem], flip = list => SIDES.filter(s => list.includes(s === 'a' ? 'd' : 'a'));
  [calc.atk, calc.def, calc.aAb, calc.dAb] = [calc.def, calc.atk, calc.dAb, calc.aAb];
  calc.aItem = swapItem('a', calc.atk, di);
  calc.dItem = swapItem('d', calc.def, ai);
  calc.extra = '';
  [calc.sa, calc.sd] = [calc.sd, calc.sa];
  calc.st = [0, 0, 0, 0, calc.st[5], calc.st[4]];
  calc.tw = flip(calc.tw);
  calc.par = flip(calc.par);
  calc.noSet = flip(calc.noSet);
  calc.noTop = flip(calc.noTop);
  calc.burn = calc.hh = false;
  calc.walls = [];
  renderCalc();
});
$('#cClear').addEventListener('click', () => { Object.assign(calc, structuredClone(CALC0)); calcPick.atk = []; calcPick.def = []; renderCalc(); });
