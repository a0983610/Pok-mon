// ---------- 隊伍分析：雙打的推薦＝比賽裡大家常用的組合（資料 teams-data.js，由 tools/update_teams.py 從 Limitless 的比賽名單產生）----------
// 使用者定的（2026-12-24）：模擬不太實用，改成直接推薦大家常用的聯攻聯防組合，先做雙打。不模擬，只數真實隊伍。
//   還沒挑：常一起帶的兩隻（核心）＋整隊直接用；挑了 1～5 隻：同時帶這幾隻的隊伍還帶誰＋包含這幾隻的整隊；6 隻都挑了：最像的常用隊伍差在哪。
// 隊伍用家族比對（原型、超級進化算同一隻），統計分型態（超級噴火龍Ｙ和噴火龍分開）；配招用比賽名單上的，能力點數名單沒有，見 tcSpread。
// 隊上的寶可夢在比賽裡太少人用時退回原本的規則（teamsim.js 的 tRecDoublesHTML）
// TC_MIN：至少幾隊才算得出搭配與勝率；TC_PAIR：核心至少佔幾成隊伍、一起出現是各自使用率相乘的幾倍以上（只是兩隻都熱門的不算搭配）、列幾組、同一隻最多出現幾組
const TC_MIN = 12, TC_PAIR = { p: 0.02, lift: 1.2, n: 8, per: 3 }, TC_NEXT = 6, TC_TEAM = 5;
const tc = { sort: 'n' };
// rows＝每種 6 隻組成 { i, keys, fams, n 隊數, w, l, best 附配招的範例 { ev, place, w, l, sets } }（mons-data.js 沒有的寶可夢那隊不收）
const TC_ROWS = TEAM_ROWS.split(' ').map((s, i) => { const [m, n, w, l] = s.split(':'); return { i, keys: m.split('.').map(x => TEAM_KEYS[x]), n: +n, w: +w, l: +l, best: null }; });
TEAM_BEST.forEach(([r, ev, place, w, l, sets]) => { TC_ROWS[r].best = { ev: TEAM_EVENTS[ev], place, w, l, sets }; });
const tcRows = TC_ROWS.filter(r => r.keys.every(k => MON[k]));
tcRows.forEach(r => { r.fams = r.keys.map(k => family(MON[k])); });
const tcSum = rows => rows.reduce((a, r) => ({ n: a.n + r.n, w: a.w + r.w, l: a.l + r.l }), { n: 0, w: 0, l: 0 });
const tcWin = x => x.w + x.l ? x.w / (x.w + x.l) : 0;
// 照勝率排時用 95% 信賴區間的下限（場數少的自然排後面，不會幾場全勝就排第一）
const tcLow = x => { const n = x.w + x.l, z = 1.96, p = tcWin(x); return n ? (p + z * z / 2 / n - z * Math.sqrt((p * (1 - p) + z * z / 4 / n) / n)) / (1 + z * z / n) : 0; };
const tcSort = (list, num) => list.sort((x, y) => tc.sort === 'win' ? tcLow(y) - tcLow(x) : num(y) - num(x));
const tcPc = p => `${Math.round(p * 100)}%`;
// 勝率和全部隊伍的平均比：高 2 個百分點以上標綠、低 2 個以上標紅
const tcWinHTML = x => { const p = tcWin(x) * 100, d = p - TEAMS_SRC.win; return `勝率 <span class="${d >= 2 ? 'ts-up' : d <= -2 ? 'ts-dn' : ''}">${Math.round(p)}%</span>`; };
// 每種型態、每兩隻的 { keys, n, w, l }（第一次用到才算）
let tcStat = null;
function tcStats() {
  if (tcStat) return tcStat;
  const one = {}, two = {}, add = (o, k, keys, r) => { const x = o[k] ||= { keys, n: 0, w: 0, l: 0 }; x.n += r.n; x.w += r.w; x.l += r.l; };
  tcRows.forEach(r => r.keys.forEach((a, i) => { add(one, a, [a], r); r.keys.slice(i + 1).forEach(b => { const ks = [a, b].sort(); add(two, ks.join(), ks, r); }); }));
  return tcStat = { all: tcSum(tcRows).n, one, two: Object.values(two) };
}
// 常一起帶的兩隻：佔 TC_PAIR.p 以上的隊伍、lift 夠高（不只是兩隻都熱門）；同一隻最多出現 TC_PAIR.per 組，免得整排都是最熱門的那隻
function tcPairs() {
  const { all, one, two } = tcStats(), cnt = {};
  const list = two.filter(x => x.n >= all * TC_PAIR.p).map(x => ({ ...x, lift: x.n * all / (one[x.keys[0]].n * one[x.keys[1]].n) })).filter(x => x.lift >= TC_PAIR.lift);
  return tcSort(list, x => x.n).filter(x => x.keys.every(k => (cnt[k] || 0) < TC_PAIR.per) && x.keys.every(k => cnt[k] = (cnt[k] || 0) + 1)).slice(0, TC_PAIR.n);
}
// 隊上 keys 再補誰：有 TC_MIN 隊以上同時帶這幾隻就看那些隊伍（exact）；不夠就看分別帶其中一隻的隊伍，比例取平均（那隻不到 TC_MIN 隊的不看）。
// 都不夠回傳 null。list 每項 { key, p 同隊率, usual 平常的使用率, n, w, l }，同家族只留最多人用的型態
function tcNext(keys) {
  const { all, one } = tcStats(), fams = keys.map(k => family(MON[k])), withAll = tcRows.filter(r => fams.every(f => r.fams.includes(f)));
  const exact = tcSum(withAll).n >= TC_MIN;
  const groups = exact ? [withAll] : fams.map(f => tcRows.filter(r => r.fams.includes(f))).filter(g => tcSum(g).n >= TC_MIN);
  if (!groups.length) return null;
  const by = {};
  groups.forEach(g => { const tot = tcSum(g).n; g.forEach(r => r.keys.forEach((k, j) => {
    if (fams.includes(r.fams[j])) return;
    const x = by[k] ||= { key: k, p: 0, n: 0, w: 0, l: 0 };
    x.p += r.n / tot / groups.length; x.n += r.n; x.w += r.w; x.l += r.l;
  })); });
  const seen = new Set(), list = Object.values(by).filter(x => x.n >= TC_MIN / 2).sort((x, y) => y.p - x.p)
    .filter(x => { const f = family(MON[x.key]); return !seen.has(f) && seen.add(f); }).map(x => ({ ...x, usual: one[x.key].n / all }));
  // 照勝率排時只從同隊率前 20 名挑（太冷門的只有幾個人用，勝率看的是人不是組合）
  return { exact, n: tcSum(groups.flat()).n, list: tcSort(tc.sort === 'win' ? list.slice(0, 20) : list, x => x.p).slice(0, TC_NEXT) };
}

// ---- 配招 ----
// 比賽名單只有性格、沒有能力點數：Showdown 雙打同性格最常見的點數；沒有同性格的用最常見的點數；沒有統計的（新開放的）照性格推：
// 主要攻擊投滿，降速度的性格（戲法空間用）和加防禦／特防的投 HP，其他投速度
function tcSpread(key, set) {
  const [up, down] = set.nat, list = byUse(useOf(key, 'd')?.sets || []), hit = list.find(([x]) => x[6] === up && x[7] === down) || list[0];
  if (hit) return hit[0].slice(0, 6);
  const cat = c => set.moves.filter(k => k && MOVES[k][2] === c).length, atk = cat('physical') >= cat('special') ? 1 : 3, sp = [2, 0, 0, 0, 0, 0];
  if (up === 2 || up === 4) { sp[0] = 32; sp[up] = 32; sp[atk] = 2; } else if (down === 5) { sp[0] = 32; sp[atk] = 32; sp[2] = 2; } else { sp[atk] = 32; sp[5] = 32; }
  return sp;
}
// 寶可夢 key 的配招：first（整隊範例那套）優先，再依比賽常見的排；道具和隊友（used）重複的跳過（同一隊不能帶一樣的道具）。比賽沒有配招資料的用 defaultSet
function tcSet(key, used = [], first = '') {
  const opts = [first, ...(TEAM_SETS[key] || '').split(' ').map(s => s.replace(/:\d+$/, ''))].filter(Boolean).map(s => parseSet(s, key)).filter(Boolean);
  const s = opts.find(x => !x.item || !used.includes(x.item)) || opts[0];
  if (!s) return defaultSet(key, 'd');
  s.sp = tcSpread(key, s);
  return s;
}

// 這張卡片的名字：公母型態縮成 ♂／♀
const tcName = k => MON[k].zh.replace(/\s*\(雄性的樣子\)/, '♂').replace(/\s*\(雌性的樣子\)/, '♀');
// 配招 set 是不是比賽名單原樣放進來的（沒改過）：清掉、換掉時不用問，切單打時換成單打的預設（team.js 的 isPreset）
const tcPreset = (key, set) => { const j = JSON.stringify(set);
  return [...(TEAM_SETS[key] || '').split(' ').map(s => s.replace(/:\d+$/, '')), ...tcRows.filter(r => r.best).map(r => r.best.sets[r.keys.indexOf(key)])].filter(Boolean)
    .some(s => { const x = parseSet(s, key); return x && JSON.stringify({ ...x, sp: tcSpread(key, x) }) === j; }); };
// ---- 為什麼搭：聯攻（天氣場地、控速、掩護、互補打擊面）與聯防（一隻怕的另一隻扛）----
// 判斷用的一隻：招式、特性（超級進化前後都算）、攻擊屬性
const tcUnit = (key, set) => { const s = set || tcSet(key) || emptySet(), abs = [s.ab, ...MON[key].megaAbils].filter(Boolean), role = roleOf(key, 'd', s);
  return { key, zh: tcName(key), item: s.item, types: MON[key].types, moves: s.moves.filter(Boolean), abs, atk: attacksOf(key, MON[key].types, 'd', s).map(a => a.ty), sup: role?.main === 'sup',
    has: (...ks) => ks.find(k => s.moves.includes(k) || abs.includes(k)) }; };
const tcEff = (ty, u) => u.abs.reduce((m, a) => m * (AB[a]?.mod[ty] ?? 1), eff(ty, u.types));
const tcGround = u => tcEff('ground', u) > 0;
const tcHits = (u, ty) => u.moves.some(k => MOVES[k][2] !== 'status' && (MOVES[k][1] === ty || k === 'weather-ball'));
const tcZh = k => abilZh(k) || MOVES[k]?.[0] || '';
// p 幫 q 的地方：[p 用什麼, q 得到什麼]；只列規則上確定的效果
const TC_SYN = [
  (p, q) => { const by = p.has('drought', 'sunny-day'); return by && ['開晴天', [q.has('solar-beam', 'solar-blade') && `${tcZh(q.has('solar-beam', 'solar-blade'))}不用蓄力`,
    tcHits(q, 'fire') && '火招變強', q.has('chlorophyll') && `${tcZh('chlorophyll')}速度 ×2`]]; },
  (p, q) => { const by = p.has('drizzle', 'rain-dance'); return by && ['開下雨', [q.has('electro-shot') && `${tcZh('electro-shot')}不用蓄力`, q.has('hurricane', 'thunder') && `${tcZh(q.has('hurricane', 'thunder'))}必中`,
    tcHits(q, 'water') && '水招變強', q.has('swift-swim') && `${tcZh('swift-swim')}速度 ×2`]]; },
  (p, q) => { const by = p.has('snow-warning', 'snowscape', 'chilly-reception'); return by && ['開下雪', [q.has('aurora-veil') && `能用${tcZh('aurora-veil')}`, q.has('blizzard') && `${tcZh('blizzard')}必中`, q.has('slush-rush') && `${tcZh('slush-rush')}速度 ×2`]]; },
  (p, q) => { const by = p.has('sand-stream', 'sandstorm'); return by && ['開沙暴', [q.has('sand-rush') && `${tcZh('sand-rush')}速度 ×2`, q.has('sand-force') && `${tcZh('sand-force')}變強`]]; },
  (p, q) => { const by = p.has('grassy-surge', 'grassy-terrain'); return by && ['開青草場地', [q.has('grassy-glide') && `${tcZh('grassy-glide')}先制`, tcGround(q) && tcEff('ground', q) >= 2 && '吃到的地震減半', tcHits(q, 'grass') && tcGround(q) && '草招變強']]; },
  (p, q) => { const by = p.has('psychic-surge', 'psychic-terrain'); return by && ['開精神場地', [q.has('expanding-force') && `${tcZh('expanding-force')}變強又打兩隻`, tcGround(q) && '不吃先制招（擊掌奇襲等）']]; },
  (p, q) => { const by = p.has('electric-surge', 'electric-terrain'); return by && ['開電氣場地', [q.has('surge-surfer') && `${tcZh('surge-surfer')}速度 ×2`, tcHits(q, 'electric') && tcGround(q) && '電招變強']]; },
  (p, q) => { const t = TERRAINS.find(x => q.item === x + '-seed' && p.has(x + '-surge', x + '-terrain')); return t && [`開${FIELD_ZH[t]}`, [`${ITEMS[q.item][0]}發動`, q.has('unburden') && `${tcZh('unburden')}速度 ×2`]]; },
  (p, q) => p.has('commander') && family(MON[q.key]) === 'dondozo' && [tcZh('commander'), ['攻擊到速度五項各 +2']],
  (p, q) => { const by = p.has('armor-tail', 'queenly-majesty', 'dazzling'); return by && [tcZh(by), ['不吃先制招（擊掌奇襲等）']]; },
  (p, q) => p.has('trick-room') && !q.sup && MON[q.key].spe <= 65 && ['開戲法空間', [`速度慢（種族 ${MON[q.key].spe}）變先動`]],
  (p, q) => p.has('tailwind') && !q.sup && ['開順風', ['速度 ×2 搶先動']],
  (p, q) => { const by = p.has('follow-me', 'rage-powder') || p.has('fake-out'), want = q.has(...ROLE.setup.moves) || q.has('trick-room', 'tailwind'); return by && want && [`${tcZh(by)}掩護`, [`安心用${tcZh(want)}`]]; },
  (p, q) => { const by = p.has('lightning-rod') ? 'electric' : p.has('storm-drain') ? 'water' : ''; return by && eff(by, q.types) >= 2 && [tcZh(p.has('lightning-rod', 'storm-drain')), [`幫忙吸走單體的${T[by].zh}招`]]; },
  (p, q) => { const by = p.has('earthquake', 'bulldoze'); return by && !tcGround(q) && [`放${tcZh(by)}`, ['不會被波及']]; },
];
// 兩隻的聯攻說明（兩個方向都看，規則搭配在前、互補打擊面在後）：互補打擊面＝一隻的攻擊屬性打起來都效果不好的屬性，另一隻剋得到
function tcAtkWhy(a, b) {
  const out = [];
  [[a, b], [b, a]].forEach(([p, q]) => TC_SYN.forEach((f, r) => { const x = f(p, q), got = x && x[1].filter(Boolean); if (got?.length) out.push([r, `${p.zh}${x[0]} → ${q.zh}${got.join('、')}`]); }));
  out.sort((x, y) => x[0] - y[0]);
  const cov = [[a, b], [b, a]].flatMap(([p, q]) => { if (!p.atk.length || !q.atk.length) return [];
    const ty = IDS.filter(d => bestEff(p.atk, [d]) < 1 && bestEff(q.atk, [d]) >= 2); return ty.length ? [`${p.zh}打不動的${ty.slice(0, 4).map(d => T[d].zh).join('、')} → ${q.zh}剋得到`] : []; });
  return [...out.map(x => x[1]), ...cov];
}
// 兩隻的聯防說明：一隻怕的（×2 以上）另一隻扛得住（×½ 以下，屬性相剋的特性也算）；both＝兩隻都怕的
function tcDefWhy(a, b) {
  const cover = [[a, b], [b, a]].flatMap(([p, q]) => { const ty = IDS.filter(t => tcEff(t, p) >= 2 && tcEff(t, q) <= 0.5); return ty.length ? [`${p.zh}怕的${ty.map(t => T[t].zh).join('、')} → ${q.zh}扛`] : []; });
  return { cover, both: IDS.filter(t => tcEff(t, a) >= 2 && tcEff(t, b) >= 2) };
}

// ---- 畫面 ----
const tcNames = keys => keys.map(tcName).join('、');
function tcPairHTML(x, i) {
  const [a, b] = x.keys.map(k => tcUnit(k)), atk = tcAtkWhy(a, b).slice(0, 3), def = tcDefWhy(a, b);
  return `<div class="combo"><span class="rank">${i + 1}</span><b>${a.zh}</b>${chips(a.types)}<b>＋ ${b.zh}</b>${chips(b.types)}`
    + `<span class="meta">${tcPc(x.n / tcStats().all)} 的隊伍・${tcWinHTML(x)}</span><button class="mini" data-tc="core" data-keys="${x.keys.join()}">用這組</button>`
    + (atk.length ? `<span class="who"><b>聯攻</b> ${atk.join('；')}</span>` : '')
    + (def.cover.length || def.both.length ? `<span class="who"><b>聯防</b> ${def.cover.join('；')}${def.both.length ? `${def.cover.length ? '；' : ''}⚠ 兩隻都怕${def.both.map(t => T[t].zh).join('、')}` : ''}</span>` : '')
    + '</div>';
}
// 補誰的一項：mine＝隊上的 tcUnit；聯攻取和隊上最多 2 句，聯防寫放進去後缺口怎麼變（同單打推薦的 gapDeltaHTML）
function tcNextHTML(x, i, mine, others, now, warnNow) {
  const m = MON[x.key], u = tcUnit(x.key), atk = mine.flatMap(y => tcAtkWhy(u, y).slice(0, 1)).slice(0, 2);
  return `<button data-tc="add" data-keys="${x.key}"><span class="rank">${i + 1}</span><b>${tcName(x.key)}</b>${chips(m.types)}<span class="meta">同隊 ${tcPc(x.p)}（平常 ${tcPc(x.usual)}）・${tcWinHTML(x)}</span>`
    + (atk.length ? `<span class="fill">聯攻：${atk.join('；')}</span>` : '') + `<span class="fill">聯防：${gapDeltaHTML(now, warnNow, memberScore(others, m.types))}</span>`
    + (m.base && megaOn().length ? `<span class="meta">⚠ 隊上已有超級進化（${tcNames(megaOn())}），一場只能進化一隻</span>` : '') + '</button>';
}
// 整隊的一項：fams＝隊上的家族（標出已經有的；空隊伍不標）
function tcTeamHTML(r, i, fams, btn) {
  const b = r.best, have = r.keys.filter((k, j) => fams.includes(r.fams[j])), miss = r.keys.filter((k, j) => !fams.includes(r.fams[j]));
  return `<div class="combo"><span class="rank">${i + 1}</span>${have.length ? `<span class="need ok">✔ ${tcNames(have)}</span>` : ''}<b>${miss.length ? (have.length ? '＋ ' : '') + tcNames(miss) : '就是這隊'}</b>`
    + (miss.length ? `<button class="mini" data-tc="team" data-row="${r.i}">${btn}</button>` : '')
    + `<span class="who">${r.n} 人用過・${tcWinHTML(r)}；配招照戰績最好的那隊：<a href="https://play.limitlesstcg.com/tournament/${b.ev[0]}/standings" target="_blank" rel="noopener">${escHTML(b.ev[1])}</a>`
    + `（${b.ev[2].slice(5).replace('-', '/')}，${b.ev[3]} 人）第 ${b.place} 名、${b.w} 勝 ${b.l} 敗</span></div>`;
}
// 附配招的整隊：照多人用時，勝率低於平均的排到後面（整隊照抄，不推很多人用但常輸的）；照勝率時，不到 TC_USED 人用過的排到後面（一個人打得好看的是人）
const TC_USED = 3;
const tcTeams = ok => { const good = r => tc.sort === 'win' ? r.n >= TC_USED : tcWin(r) * 100 >= TEAMS_SRC.win;
  return tcSort(tcRows.filter(r => r.best && ok(r)), r => r.n).sort((x, y) => good(y) - good(x)); };
// Showdown 雙打統計還停在前一個規則時提醒（下面的熱門威脅、速度線等照那份算）；new＝比賽裡 5% 以上隊伍用、那份統計沒有的
function tcOldHTML() {
  const reg = /reg(m)([a-z])$/.exec(USAGE_SRC.d[0]), usage = reg && `${reg[1]}-${reg[2]}`.toUpperCase();
  if (!usage || usage === TEAMS_SRC.reg) return '';
  const { all, one } = tcStats(), fresh = [...new Set(Object.values(one).filter(x => x.n >= all * 0.05 && !MON[x.keys[0]].rank.d).sort((x, y) => y.n - x.n).map(x => family(MON[x.keys[0]])))];
  return `<p class="b-intro small"><span class="x-msg">⚠ 只有這張卡片是目前的 ${TEAMS_SRC.reg} 規則。</span>熱門威脅、速度線和其他分頁的雙打對手還是 Showdown ${USAGE_SRC.month}（${usage}）的統計`
    + `${fresh.length ? `，沒有現在很多人用的${tcNames(fresh)}` : ''}。</p>`;
}
const tcNote = () => tFoldHTML('tcnote', '資料從哪來、怎麼算（點開看）', '<p class="note">'
  + `※ 隊伍取自 Limitless 線上比賽的公開名單（${TEAMS_SRC.from}～${TEAMS_SRC.to}，${TEAMS_SRC.reg} 規則、人數最多的 ${TEAM_EVENTS.length} 場，每場 ${TEAMS_SRC.min} 人以上），同一個人用同樣 6 隻只算一隊，共 ${TEAMS_SRC.teams} 隊；不收單一屬性等特殊規則的比賽。`
  + `勝率＝這些隊伍的勝場 ÷（勝＋敗），全部隊伍平均 ${TEAMS_SRC.win}%，比平均高 2 個百分點以上標綠、低 2 個以上標紅；勝率也受選手強弱影響，不全是組合的功勞。「照勝率」用 95% 信賴區間的下限排，場數少的會排後面。`
  + `<br><b>常用核心</b>：佔 ${TC_PAIR.p * 100}% 以上的隊伍，而且一起出現的次數是「兩隻各自使用率相乘」的 ${TC_PAIR.lift} 倍以上（只是兩隻都熱門的不算）；同一隻最多列 ${TC_PAIR.per} 組。`
  + `<br><b>補誰</b>：同時帶隊上這幾隻的隊伍裡，還帶了誰的比例；「平常」是全部隊伍的使用率，同隊比平常高才是真的搭。不到 ${TC_MIN} 隊時改看分別帶其中一隻的隊伍再平均。`
  + '<br><b>聯攻</b>：天氣場地、順風、戲法空間、引誘與擊掌奇襲掩護、避雷針等規則上確定的效果，再加上「一隻打不動的屬性，另一隻剋得到」。<b>聯防</b>：一隻怕的（×2 以上）另一隻扛得住（×½ 以下，含飄浮等特性）。'
  + '都是照比賽最常見的配招判斷。<br><b>配招</b>：招式、道具、特性、性格照比賽名單；名單沒有能力點數，用 Showdown 同性格最常見的點數，沒有統計的（新開放的寶可夢）照性格推，請自己再調整。同一隊道具重複時換成那隻次常見的配招。'
  + `<br><b>整隊</b>：照多人用時，勝率低於平均的排在後面；照勝率時，不到 ${TC_USED} 個人用過的排在後面。</p>`);
function tcHTML() {
  const filled = team.slots.map((s, i) => [s, i]).filter(([s]) => s.length), named = team.mons.filter(Boolean), fams = named.map(k => family(MON[k]));
  const head = `<div class="res-head">推薦<span class="muted small">（雙打：比賽裡大家常用的組合，${TEAMS_SRC.reg} 規則 ${TEAMS_SRC.teams} 隊）</span></div>`;
  const bar = `<div class="c-f"><div class="seg" aria-label="排序">${[['n', '照多人用'], ['win', '照勝率']].map(([k, zh]) => `<button data-tc="sort" data-sort="${k}" aria-pressed="${tc.sort === k}">${zh}</button>`).join('')}</div>`
    + `<span class="muted small">全部隊伍平均勝率 ${TEAMS_SRC.win}%</span></div>`;
  const top = head + tcOldHTML() + bar;
  if (!named.length) return top + '<h3>常用核心（兩隻）</h3><p class="muted small b-intro">點「用這組」放進隊伍，接著推薦補誰。</p>' + tcPairs().map(tcPairHTML).join('')
    + '<h3>整隊直接用</h3>' + tcTeams(() => true).slice(0, TC_TEAM).map((r, i) => tcTeamHTML(r, i, [], '載入整隊')).join('') + tcNote();
  if (filled.length === 6) {
    // 6 格都選了：和常用整隊差幾隻（差 2 隻以內）
    const near = tcTeams(r => fams.filter(f => r.fams.includes(f)).length >= 4).sort((x, y) => fams.filter(f => y.fams.includes(f)).length - fams.filter(f => x.fams.includes(f)).length);
    return top + '<h3>最像的常用隊伍</h3>' + (near.length ? '<p class="muted small b-intro">✔ 是你已經有的，後面是要換上的；相同的那幾隻保留你的配招。</p>' + near.slice(0, TC_TEAM).map((r, i) => tcTeamHTML(r, i, fams, '換成這隊')).join('')
      : '<p class="muted small b-intro">沒有只差 2 隻以內的常用隊伍。清掉 1～2 格，可以看留下的這幾隻大家都搭配誰。</p>') + tcNote();
  }
  const next = tcNext(named), slot = team.slots.findIndex(s => !s.length);
  if (!next) return tRecDoublesHTML(`比賽裡很少人用${tcNames(named)}，看不出大家怎麼搭，改照規則推薦。`) + tcNote();
  const others = filled.map(([s]) => s), rows = teamProfile(others), now = teamGaps(rows), warnNow = rows.filter(r => r.warn).length;
  const mine = team.mons.map((k, i) => k && tcUnit(k, team.sets[i])).filter(Boolean);
  const teams = tcTeams(r => fams.every(f => r.fams.includes(f)));
  return top + `<h3>第 ${slot + 1} 格補誰</h3><p class="muted small b-intro">${next.exact ? `${next.n} 隊同時帶${tcNames(named)}，他們還帶了：` : `同時帶${tcNames(named)}的不到 ${TC_MIN} 隊，改看分別帶其中一隻的隊伍：`}</p>`
    + `<div class="b-rec">${next.list.map((x, i) => tcNextHTML(x, i, mine, others, now, warnNow)).join('')}</div>`
    + (teams.length ? `<h3>包含${named.length > 1 ? '這幾' : '這'}隻的整隊</h3>${teams.slice(0, TC_TEAM).map((r, i) => tcTeamHTML(r, i, fams, '補滿這隊')).join('')}` : '') + tcNote();
}
// 把寶可夢放進第 slot 格，配招用比賽常見的（道具避開隊友的）
function tcPut(slot, key, first) {
  const used = team.sets.filter((s, i) => i !== slot && team.mons[i]).map(s => s?.item).filter(Boolean);
  team.slots[slot] = MON[key].types.slice();
  team.mons[slot] = key;
  team.sets[slot] = tcSet(key, used, first);
}
// 換成整隊 r：同一隻（型態也一樣）留在原格、保留配招，同家族不同型態的換在原格，其他先放空格、再放要換掉的格子；會換掉已經挑的時先確認
function tcLoad(r) {
  const left = new Set(r.keys.map((_, j) => j)), slotOf = {};
  team.mons.forEach((k, i) => { const j = k ? r.fams.indexOf(family(MON[k])) : -1; if (left.delete(j)) slotOf[j] = i; });
  const free = [0, 1, 2, 3, 4, 5].filter(i => !Object.values(slotOf).includes(i)).sort((x, y) => !!team.slots[x].length - !!team.slots[y].length || x - y);
  left.forEach(j => { slotOf[j] = free.shift(); });
  const todo = r.keys.map((k, j) => [slotOf[j], k, r.best.sets[j]]).filter(([i, k]) => team.mons[i] !== k), out = todo.filter(([i]) => team.slots[i].length);
  if (out.length && !confirm(`會換掉${out.map(([i, k]) => `第 ${i + 1} 隻${slotName(i)} → ${MON[k].zh}`).join('、')}，確定嗎？`)) return false;
  todo.forEach(([i]) => { team.slots[i] = []; team.mons[i] = ''; team.sets[i] = null; });
  todo.forEach(([i, k, s]) => tcPut(i, k, s));
  return true;
}
$('#tSim').addEventListener('click', e => {
  const b = e.target.closest('[data-tc]');
  if (!b) return;
  const act = b.dataset.tc, keys = (b.dataset.keys || '').split(',');
  if (act === 'sort') { tc.sort = b.dataset.sort; $('#tSim').innerHTML = tSimHTML(); return; }
  if (act === 'team') { if (!tcLoad(TC_ROWS[b.dataset.row])) return; }
  else keys.forEach(k => { const i = team.slots.findIndex(s => !s.length); if (i >= 0) { tcPut(i, k); team.cur = i; } });
  renderTeam(); renderBring(); renderBattle(); renderCalc();
});
