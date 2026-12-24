// ---------- 隊伍分析 ----------
// mons：每格選的寶可夢 key（只選屬性時為空字串）；sets：每格登錄的配招（見 useOf；挑寶可夢時填 defaultSet，全部清空或沒有統計是 null）；
// fmt：排名依據 s 單打、d 雙打
const team = { slots: [[], [], [], [], [], []], mons: ['', '', '', '', '', ''], sets: [null, null, null, null, null, null], cur: 0, fmt: 's' };
// 隊上成員 key → 登錄的配招（recommendMon、traitScan 用）
const teamSets = () => Object.fromEntries(team.mons.map((k, i) => [k, team.sets[i]]).filter(([k, s]) => k && s));
const FMT_ZH = { s: '單打', d: '雙打' };
// 預填的配招：Showdown 統計的 defaultSet；雙打統計還沒有的（新規則剛開放的寶可夢）用比賽名單上最常見的（tcSet）。isPreset＝沒改過（也算從雙打推薦放進來的）
const presetSet = (key, fmt) => defaultSet(key, fmt) || (fmt === 'd' ? tcSet(key) : null);
const isPreset = (key, set, fmt) => JSON.stringify(set) === JSON.stringify(presetSet(key, fmt)) || (!!set && tcPreset(key, set));
const THREAT_N = 20;
const slotName = i => team.mons[i] ? MON[team.mons[i]].zh : team.slots[i].map(id => T[id].zh).join('/');
// 隊伍格子 [屬性, 格子索引] → 對位用的 { defs, atk }（answerOf 的格式）＋ key、set（teamVs 看速度與傷害用）
const unitOf = ([s, i]) => ({ defs: s, atk: attacksOf(team.mons[i], s, team.fmt, team.sets[i]), key: team.mons[i], set: team.sets[i] });
const rankText = m => `${FMT_ZH[team.fmt]}${m.rank[team.fmt] ? ' #' + m.rank[team.fmt] : '無排名'}`;
// 加入後隊伍的屬性變化「缺口 3 → 1・補上 地面、妖精・新增 火・⚠ 1 → 0」：gaps／warnNow 是加入前的缺口與 ⚠ 數，r.gaps／r.warn 是加入後的
// （memberScore 的格式）；推薦屬性和「推薦」卡片的聯防共用
function gapDeltaHTML(gaps, warnNow, r) {
  const names = ids => ids.map(id => T[id].zh).join('、');
  const fixed = gaps.filter(g => !r.gaps.includes(g)), added = r.gaps.filter(g => !gaps.includes(g));
  return `<span>缺口 <b>${gaps.length} → ${r.gaps.length}</b>` + (fixed.length ? `・補上 ${names(fixed)}` : '')
    + (added.length ? `・新增 ${names(added)}` : '') + (warnNow || r.warn ? `・⚠ <b>${warnNow} → ${r.warn}</b>` : '') + '</span>';
}
// 目前格子的屬性推薦前 5 名，點了直接加入（空格推第一個屬性、已選一個就推第二個）；推薦寶可夢在最上面的「推薦」卡片（teamsim.js）
function teamRecHTML(gaps, warnNow) {
  const base = team.slots[team.cur];
  if (base.length === 2 || team.mons[team.cur]) {
    return team.slots.some((s, i) => s.length < 2 && !team.mons[i]) ? '<p class="muted small">點還沒選滿的格子，看建議補什麼屬性。</p>' : '';
  }
  const others = team.slots.filter((s, i) => i !== team.cur && s.length);
  return `<h3>第 ${team.cur + 1} 隻${base.length ? '的第二屬性' : ''}推薦屬性</h3>`
    + `<p class="muted small b-intro">依加入後隊伍的 ⚠ 數、缺口數由少到多排序，同分再比這隻自己弱點少、抵抗多；點一下直接加入${base.length ? '（這隻是單屬性就不用選，直接點下一格）' : ''}。</p><div class="b-rec">`
    + recommendMember(others, base).slice(0, 5).map((r, i) => `<button data-add="${r.id}"><span class="rank">${i + 1}</span>${chips(r.defs)}${gapDeltaHTML(gaps, warnNow, r)}</button>`).join('')
    + '</div>';
}
// 推薦寶可夢的說明：角色標籤、補什麼（角色、搭配）、對策（原本沒解的熱門威脅）、常見隊友、會新增的搭配提醒（skip＝要換掉的格子，超級進化提醒不算那隻）
const recInfo = (r, skip) => `<b>${r.mon.zh}</b>${chips(r.mon.types)}${r.role ? roleTags(r.role) : `<span class="meta">${FMT_ZH[team.fmt]}沒有統計</span>`}`
  + (r.fills.length || r.fix.length ? `<span class="fill">補：${[...new Set([...r.fills.map(n => n.zh + byText(needBy(r.role, n))), ...r.fix.map(fixText)])].join('、')}</span>` : '')
  + (r.threats.length ? `<span class="fill">對策：${r.threats.map(t => t.zh).join('、')}</span>` : '')
  + (r.mates.length ? `<span class="meta">常和 ${r.mates.map(k => MON[k].zh).join('、')} 同隊</span>` : '')
  + (r.add.length ? `<span class="meta">⚠ 搭配：${[...new Set(r.add.map(warnShort))].join('、')}</span>` : '')
  + (r.mon.base && megaOn(skip).length ? `<span class="meta">⚠ 隊上已有超級進化（${megaOn(skip).map(k => MON[k].zh).join('、')}），一場只能進化一隻</span>` : '');
// 隊上挑了的超級進化型態（skip＝不算的格子）
const megaOn = skip => team.mons.filter((k, i) => k && i !== skip && MON[k].base);
// 隊伍總評：把搭配、沒解的熱門威脅、屬性弱點集中列出；要補誰、換誰看最上面的「推薦」卡片（teamsim.js）。
// 缺的角色（換人、撒菱…）不列（2026-11-17 使用者選拿掉：照規則判斷，其實不一定要配；「隊伍角色」卡片的「隊伍該有」保留當參考）
function summaryHTML(members) {
  const fmt = team.fmt, fz = FMT_ZH[fmt];
  const slots = members.filter(([, i]) => team.mons[i]).map(([, i]) => i), named = slots.map(i => team.mons[i]);
  const units = members.map(unitOf), sets = teamSets();
  const line = (label, body) => `<div class="issue"><span class="need no">${label}</span><span>${body}</span></div>`;
  const out = [];
  // 搭配：靠天氣／場地沒人開、戲法空間偏快、強化手沒有掩護可以靠加人補；兩種天氣、無關天氣、順風＋戲法空間要換人才解得掉
  (named.length ? traitScan(named, fmt, sets).warns : []).forEach(w => {
    const who = w.h ? `${slots[w.h.j] + 1} ${MON[named[w.h.j]].zh}：` : '';
    out.push(line('⚠ 搭配', who + warnShort(w) + (['two', 'nowx', 'twtr'].includes(w.kind) ? '（要換掉其中一隻）' : '')));
  });
  // 一場只能超級進化一隻：隊上 2 隻以上時提醒（熱門威脅、速度線、角色都把牠們當成進化後；出戰選角會只讓其中一隻進化）
  if (megaOn().length > 1) out.push(line('⚠ 超級進化', `隊上有 ${megaOn().length} 隻超級進化（${megaOn().map(k => MON[k].zh).join('、')}），一場只能進化一隻；`
    + '下面的熱門威脅、速度線都當成每隻都進化了，實際帶出場時「出戰選角」只讓其中一隻進化、其他以原型上場（帶著超級石等於沒道具）'));
  const none = threatCheck(units, fmt, THREAT_N).filter(t => !t.level).map(t => t.mon);
  if (none.length) out.push(line('✘ 熱門威脅沒解', none.map(m => m.zh).join('、')));
  const rows = teamProfile(members.map(([s]) => s)), warn = rows.filter(r => r.warn), gaps = teamGaps(rows);
  if (warn.length || gaps.length) out.push(line('⚠ 屬性',
    [warn.length && `要注意 ${warn.map(r => T[r.atk].zh).join('、')}`, gaps.length && `缺口 ${gaps.map(id => T[id].zh).join('、')}`].filter(Boolean).join('；')));
  return `<div class="res-head">隊伍總評<span class="muted small">（${fz}；${members.length} 隻，其中 ${named.length} 隻挑了寶可夢）</span></div>`
    + (out.length ? out.join('') : '<p class="b-sum">✔ 目前沒有明顯問題。</p>')
    + noteHTML('sum', '問題整理自下面各卡片（隊伍特性與場地招式、弱點總表、聯防搭檔、熱門威脅檢查）；要補誰、換誰看最上面的「推薦」。');
}
// 隊伍角色：挑了寶可夢的隊員依常用招式判斷角色、列出常用招式與效果，並對照 NEEDS 標出隊伍還缺什麼
const MAIN_ZH = { phys: '物攻', spec: '特攻', sup: '輔助' };
const CAT_ZH = { physical: '物理', special: '特殊', status: '變化' };
const roleTags = r => `<span class="role ${r.main}">${MAIN_ZH[r.main]}</span>` + r.tags.map(t => `<span class="rtag">${ROLE[t.id].zh}</span>`).join('');
const byText = by => by.length ? `（${by.map(([zh, p]) => `${zh} ${p}%`).join('、')}）` : '';
// 六項種族值＋合計；攻擊、特攻較高的那項上色，看得出這隻打得多痛
const STAT_ZH = ['HP', '攻擊', '防禦', '特攻', '特防', '速度'];
const statsHTML = m => `<div class="bst">${m.bs.map((v, k) => `<span${(k === 1 || k === 3) && v === Math.max(m.bs[1], m.bs[3]) ? ' class="hi"' : ''}>`
  + `${STAT_ZH[k]} <b>${v}</b></span>`).join('')}<span>合計 <b>${m.bs.reduce((s, v) => s + v, 0)}</b></span></div>`;
// 超級進化型態的道具：固定是自己的超級石（useOf 的 fixedItem；資料裡沒有這顆的寫「專屬的超級石」）
const megaItemHTML = use => `<span>道具 <b>${use.items[0] ? ITEMS[use.items[0][0]][0] : '專屬的超級石'}</b>（超級進化固定）</span>`;
// Showdown 常帶道具（前 3；登錄的不標使用率，超級進化只有固定的超級石）與常見隊友（前 6）；fams 是隊上成員的家族，已在隊上的隊友標 ✔
const kitHTML = (use, fams) => use.items.length || use.mates.length || use.fixedItem ? '<div class="bst">'
  + (use.fixedItem ? megaItemHTML(use)
    : use.items.length ? `<span>道具 ${use.items.slice(0, 3).map(([k, p]) => `<b>${ITEMS[k]?.[0] ?? k}</b>` + (use.reg?.items ? '（登錄）' : ` ${p}%`)).join('・')}</span>` : '')
  + (use.mates.length ? `<span>常見隊友 ${use.mates.slice(0, 6).map(k => fams.includes(family(MON[k])) ? `<b>✔${MON[k].zh}</b>` : MON[k].zh).join('・')}</span>` : '')
  + '</div>' : '';
// 常用招式（摘要列前 5 招）、特性、超級進化後特性、道具的完整清單與效果（r 是 roleOf 的結果；我方登錄的欄位標「登錄」、不標使用率）；
// 隊伍角色和出戰選角的對手情報共用；fold＝記住開合的鍵（隊伍分析用 tFold，重畫時保持）
const useDetailsHTML = (r, fold) => {
  const g = r.use.reg || {}, pc = (p, reg) => reg ? '登錄' : p + '%';
  return `<details class="mv"${fold ? ` data-tfold="${fold}"${tFold[fold] ? ' open' : ''}` : ''}><summary>${g.moves ? '登錄' : '常用'}：${r.use.moves.slice(0, 5).map(([k, p]) => MOVES[k][0] + (g.moves ? '' : ` ${p}%`)).join('・')}`
    + `${r.use.moves.length > 5 ? '…' : ''}（點開看效果）</summary>`
    + r.use.moves.map(([k, p]) => {
      const [zh, ty, cat, pow, eff] = MOVES[k];
      return `<div class="mv-row"><span class="mv-p">${pc(p, g.moves)}</span><b>${zh}</b>${chip(ty)}<span class="meta">${CAT_ZH[cat]}${pow ? ' 威力 ' + pow : ''}</span><span class="mv-e">${eff}</span></div>`;
    }).join('')
    + r.use.abils.map(([k, p]) => `<div class="mv-row"><span class="mv-p">${pc(p, g.abils)}</span><b>特性：${ABILS[k][0]}</b><span class="mv-e">${ABILS[k][1]}</span></div>`).join('')
    + r.mega.map(k => `<div class="mv-row"><span class="mv-p">固定</span><b>超級進化後特性：${ABILS[k][0]}</b><span class="mv-e">${ABILS[k][1]}</span></div>`).join('')
    + r.use.items.filter(([k]) => ITEMS[k]).map(([k, p]) => `<div class="mv-row"><span class="mv-p">${r.use.fixedItem ? '固定' : pc(p, g.items)}</span><b>道具：${ITEMS[k][0]}</b><span class="mv-e">${ITEMS[k][1]}</span></div>`).join('')
    + '</details>';
};
function roleHTML(members) {
  const fz = FMT_ZH[team.fmt];
  const rows = members.map(([, i]) => ({ i, key: team.mons[i], r: team.mons[i] ? roleOf(team.mons[i], team.fmt, team.sets[i]) : null }));
  const fams = rows.filter(x => x.key).map(x => family(MON[x.key]));
  const roles = rows.map(x => x.r).filter(Boolean), lack = lackNeeds(roles, team.fmt);
  const cnt = k => roles.filter(r => r.main === k).length;
  const who = n => rows.filter(x => x.r && needBy(x.r, n)).map(x => x.i + 1).join('、');
  const names = (list, dict) => list.filter(k => dict[k]).map(k => dict[k][0]).join('、');
  return `<div class="res-head">隊伍角色<span class="muted small">（依${fz}常用招式；${roles.length} 隻有資料）</span></div>`
    + (roles.length
      ? `<p class="b-sum">物攻 <b>${cnt('phys')}</b> 隻・特攻 <b>${cnt('spec')}</b> 隻・輔助 <b>${cnt('sup')}</b> 隻</p>`
        + `<div class="x-line"><span class="x-msg">${fz}隊伍該有：</span>${NEEDS[team.fmt].map(n => lack.includes(n)
          ? `<span class="need no">✘ ${n.zh}</span>` : `<span class="need ok">✔ ${n.zh}（${who(n)}）</span>`).join('')}</div>`
      : '<p class="muted small b-intro">挑了寶可夢後，才會判斷角色、標出隊伍還缺什麼。</p>')
    + rows.map(({ i, key, r }) => {
      if (!key) return `<div class="mrole"><div class="mrole-h"><b>${i + 1}</b>${chips(team.slots[i])}<span class="meta">只選屬性，沒有招式資料</span></div></div>`;
      const head = `<div class="mrole"><div class="mrole-h"><b>${i + 1} ${MON[key].zh}</b>`;
      if (!r) return `${head}<span class="meta">${fz}沒有統計資料</span></div>${statsHTML(MON[key])}</div>`;
      return `${head}${roleTags(r)}<span class="meta">${r.use.reg?.moves ? '登錄配招' : '平均帶'} 物攻 ${r.phys.toFixed(1)}・特攻 ${r.spec.toFixed(1)}・輔助 ${r.sup.toFixed(1)} 招`
        + `${sharedUse(key, team.fmt) ? `・沿用${MON[MON[key].base].zh}的統計` : ''}</span></div>${statsHTML(MON[key])}${kitHTML(r.use, fams)}${useDetailsHTML(r, 'mv.' + i)}</div>`;
    }).join('')
    + `<details class="b-more" style="margin-top:10px" data-tfold="roleHow"${tFold.roleHow ? ' open' : ''}><summary>角色怎麼判斷</summary><p class="note">`
    + `依 Showdown ${fz}統計的常用招式與特性（${USAGE_SRC.month}，只收使用率 5% 以上）判斷，超級進化用自己的統計（沒有統計的沿用原型的），再加上超級進化後的固定特性（算 100%，和常用特性相同的只算一次）。`
    + `物攻／特攻／輔助＝平均帶幾招該類招式（使用率加總 ÷ 100；輔助類特性如威嚇也算一招），最多的那類就是這隻的角色，輔助同分算輔助。`
    + '在上方格子登錄了配招的隊員，登錄的招式、特性、道具當成使用率 100%（不標使用率），沒填的欄位照 Showdown 統計。'
    + `功能標籤要使用率 ${ROLE_PCT}% 以上才標，打 ★ 的算輔助招：<br>`
    + ROLES.map(r => `<b>${r.sup ? '★' : ''}${r.zh}</b>：${names(r.moves, MOVES)}${r.abils && names(r.abils, ABILS) ? '；特性 ' + names(r.abils, ABILS) : ''}`).join('<br>')
    + `<br>「隊伍該有」＝物攻、特攻輸出各一，加上${fz}排名前 30 名裡至少兩成有的功能。`
    + '<br>道具、常見隊友也是 Showdown 的統計（道具只收使用率 5% 以上，超級進化型態的道具固定是自己的超級石、不看統計；隊友是同隊次數最多的前幾名，標 ✔ 的已在隊上）。</p></details>';
}
// 隊伍特性與場地招式：挑了寶可夢的隊員依常用特性、招式（使用率 ROLE_PCT% 以上，同功能標籤）分類，再做搭配檢查；只看我方。
// 清單可含目前資料還沒有的特性／招式（如薄霧製造者、沙暴），之後更新資料出現了就會算進去
const NO_WEATHER = ['cloud-nine', 'air-lock'];
// abils＝特性、moves＝招式（資料裡特性和招式的 key 不重複）
const TRAIT_CATS = [
  { zh: '開天氣',   abils: ['drought', 'drizzle', 'sand-stream', 'sand-spit', 'snow-warning'],
    moves: ['sunny-day', 'rain-dance', 'sandstorm', 'snowscape', 'chilly-reception'] },
  { zh: '開場地',   abils: ['electric-surge', 'grassy-surge', 'misty-surge', 'psychic-surge', 'seed-sower'],
    moves: ['electric-terrain', 'grassy-terrain', 'misty-terrain', 'psychic-terrain'] },
  { zh: '反先制',   abils: ['armor-tail', 'queenly-majesty', 'dazzling', 'psychic-surge'], moves: ['psychic-terrain', 'quick-guard'] },
  { zh: '抗威嚇',   abils: ['inner-focus', 'oblivious', 'own-tempo', 'scrappy', 'guard-dog', 'clear-body', 'full-metal-body', 'white-smoke',
      'hyper-cutter', 'mirror-armor', 'defiant', 'competitive', 'contrary'] },
  { zh: '威嚇',     abils: ['intimidate'] },
  { zh: '先制特性', abils: ['prankster', 'gale-wings', 'triage'] },
  { zh: '無關天氣', abils: NO_WEATHER },
  { zh: '順風',     moves: ['tailwind'] },
  { zh: '戲法空間', moves: ['trick-room'] },
  { zh: '光牆／反射壁／極光幕', moves: ['reflect', 'light-screen', 'aurora-veil'] },
  { zh: '廣域／快速防守', moves: ['wide-guard', 'quick-guard'] },
];
// FIELD_SET＝開天氣／場地的特性或招式 → 開出哪種；FIELD_NEED＝只在某天氣／場地才有效果的特性或招式 → 需要哪種
// （乾燥皮膚、收穫這類不靠天氣也有效果的不算）
const WEATHERS = ['sun', 'rain', 'sand', 'snow'], TERRAINS = ['electric', 'grassy', 'misty', 'psychic'];
const FIELD_SET = { drought: 'sun', drizzle: 'rain', 'sand-stream': 'sand', 'sand-spit': 'sand', 'snow-warning': 'snow',
  'electric-surge': 'electric', 'grassy-surge': 'grassy', 'misty-surge': 'misty', 'psychic-surge': 'psychic', 'seed-sower': 'grassy',
  'sunny-day': 'sun', 'rain-dance': 'rain', sandstorm: 'sand', snowscape: 'snow', 'chilly-reception': 'snow',
  'electric-terrain': 'electric', 'grassy-terrain': 'grassy', 'misty-terrain': 'misty', 'psychic-terrain': 'psychic' };
const FIELD_NEED = { chlorophyll: 'sun', 'solar-power': 'sun', 'leaf-guard': 'sun', 'swift-swim': 'rain', 'rain-dish': 'rain', hydration: 'rain',
  'sand-rush': 'sand', 'sand-force': 'sand', 'sand-veil': 'sand', 'slush-rush': 'snow', 'ice-body': 'snow', 'snow-cloak': 'snow',
  'surge-surfer': 'electric', 'grass-pelt': 'grassy', 'aurora-veil': 'snow' };
// 特性／招式的中文名；fieldTag＝名稱和天氣／場地不同時才補註，例如「大晴天（晴天）」，「電氣場地」就不重複
const zhOf = k => (ABILS[k] || MOVES[k])[0];
const fieldTag = k => { const f = FIELD_SET[k] || FIELD_NEED[k]; return f && FIELD_ZH[f] !== zhOf(k) ? FIELD_ZH[f] : ''; };
// 隊員 keys（寶可夢 key 陣列，j 是索引）在 fmt 的常用特性／招式與搭配檢查，隊伍卡片和推薦寶可夢共用：
//   mine＝有統計的隊員 { j, list: [key, 使用率, 超級進化後, 是招式]... }（原型的常用特性與招式，超級進化再加上固定的特性，算 100%，沒有中文說明的略過）
//   has(abils, moves)＝常用特性在 abils、常用招式在 moves 裡的項目 { j, k, p, mega, move }（使用率 ROLE_PCT% 以上）
//   set＝開天氣／場地的項目；warns＝搭配提醒 { id（推薦時比較加入前後用）, kind, ... }。sets：隊員 key → 登錄的配招（見 useOf）
function traitScan(keys, fmt, sets = {}) {
  const mine = keys.map((key, j) => {
    const m = MON[key], use = useOf(key, fmt, sets[key]);
    return { j, list: [...(use?.abils || []).map(([k, p]) => [k, p, false, false, use.reg?.abils]), ...m.megaAbils.filter(k => ABILS[k]).map(k => [k, 100, true]),
      ...(use?.moves || []).map(([k, p]) => [k, p, false, true, use.reg?.moves])] };
  }).filter(x => x.list.length);
  // reg＝這項是登錄的（不標使用率）
  const has = (abils = [], moves = []) => mine.flatMap(({ j, list }) => list.filter(([k, p, , move]) => p >= ROLE_PCT && (move ? moves : abils).includes(k))
    .map(([k, p, mega, move, reg]) => ({ j, k, p, mega, move, reg })));
  // 搭配檢查：靠天氣／場地的特性或招式沒人開、同時會開兩種天氣（或場地）、無關天氣抵消隊友的天氣、順風和戲法空間同隊、戲法空間但隊員偏快
  const setKeys = Object.keys(FIELD_SET), needKeys = Object.keys(FIELD_NEED);
  const set = has(setKeys, setKeys), need = has(needKeys, needKeys), warns = [];
  // 一隻只有一個特性：自己的特性開、自己的特性又要用不算；有一邊是招式就算
  need.forEach(h => {
    const f = FIELD_NEED[h.k];
    if (!set.some(s => FIELD_SET[s.k] === f && (s.j !== h.j || s.move || h.move))) warns.push({ id: `need:${h.j}:${h.k}`, kind: 'need', h, f });
  });
  [['天氣', f => WEATHERS.includes(f)], ['場地', f => !WEATHERS.includes(f)]].forEach(([zh, isKind]) => {
    const fs = [...new Set(set.map(s => FIELD_SET[s.k]))].filter(isKind);
    if (fs.length > 1) warns.push({ id: 'two:' + zh, kind: 'two', zh, fs });
  });
  const wxUse = [...set.filter(s => WEATHERS.includes(FIELD_SET[s.k])), ...need.filter(h => WEATHERS.includes(FIELD_NEED[h.k]))];
  has(NO_WEATHER).forEach(h => {
    if (wxUse.some(x => x.j !== h.j)) warns.push({ id: `nowx:${h.j}`, kind: 'nowx', h });
  });
  const tw = has([], ['tailwind']), tr = has([], ['trick-room']);
  if (tw.length && tr.length) warns.push({ id: 'twtr', kind: 'twtr', tw, tr });
  // 戲法空間：隊員比熱門前 THREAT_N 的一半以上快（只看速度種族值，不看投資；速度線看的是實際速度），超過一半這樣就提醒
  const top = topMons(fmt, THREAT_N), isFast = j => top.filter(t => t.spe < MON[keys[j]].spe).length * 2 >= top.length;
  if (tr.length) {
    const fast = keys.map((_, j) => j).filter(isFast);
    if (fast.length * 2 > keys.length) warns.push({ id: 'trfast', kind: 'trfast', fast, n: keys.length });
  }
  // 雙打：強化手（常帶強化招式）沒有隊友帶擊掌奇襲或引誘（跟我來、憤怒粉）掩護，強化那回合容易被集火
  const setup = has([], ROLE.setup.moves), cover = has([], ['fake-out', ...ROLE.redirect.moves]);
  if (fmt === 'd') setup.forEach(h => {
    if (!cover.some(c => c.j !== h.j) && !warns.some(w => w.id === `cover:${h.j}`)) warns.push({ id: `cover:${h.j}`, kind: 'cover', h });
  });
  // 攻擊搭配（列在卡片上，不算提醒）：syn＝[[名稱, 提供的一方 has 項目, 受惠的隊員索引]...]，兩邊要是不同隊員才算
  // 慢速打手＝不是輔助手、又不比熱門前 THREAT_N 的一半快（戲法空間下先動，順風 ×2 後也追得上）
  const slow = keys.map((k, j) => j).filter(j => !isFast(j) && roleOf(keys[j], fmt, sets[keys[j]])?.main !== 'sup');
  const syn = [...(fmt === 'd' ? [['擊掌奇襲掩護強化', has([], ['fake-out']), setup.map(h => h.j)], ['引誘掩護強化', has([], ROLE.redirect.moves), setup.map(h => h.j)]] : []),
    ['戲法空間＋慢速打手', tr, slow], ['順風＋慢速打手', tw, slow],
    ...[...new Set(need.map(h => FIELD_NEED[h.k]))].map(f => [`${FIELD_ZH[f]}＋靠${FIELD_ZH[f]}的`, set.filter(s => FIELD_SET[s.k] === f), need.filter(h => FIELD_NEED[h.k] === f).map(h => h.j)])]
    .map(([zh, by, js]) => [zh, by, [...new Set(js)].filter(j => by.some(b => b.j !== j))]).filter(([, by, js]) => by.length && js.length);
  return { mine, has, set, warns, syn };
}
// 推薦寶可夢用的搭配提醒短句
const warnShort = w => ({ need: () => `${zhOf(w.h.k)}沒有${FIELD_ZH[w.f]}`, two: () => `兩種${w.zh}`, nowx: () => '無關天氣抵消天氣',
  twtr: () => '順風＋戲法空間', trfast: () => '戲法空間下偏快', cover: () => `${zhOf(w.h.k)}沒有掩護` })[w.kind]();
// 推薦寶可夢補上的搭配（recommendMon 的 fix 項目），例如「開晴天（超級進化後日照）」「戲法空間下先動（速度 30）」「掩護強化（劍舞）」
const fixText = ({ w, by, spe }) => w.kind === 'need'
  ? `開${FIELD_ZH[w.f]}（${by.map(h => (h.mega ? '超級進化後' : '') + zhOf(h.k) + (h.mega ? '' : ` ${h.p}%`)).join('、')}）`
  : w.kind === 'trslow' ? `戲法空間下先動（速度 ${spe}）` : w.kind === 'cover' ? `掩護強化（${zhOf(w.h.k)}）` : warnShort(w);
function traitHTML(members) {
  const fz = FMT_ZH[team.fmt];
  const named = members.filter(([, i]) => team.mons[i]).map(([, i]) => i);
  const { mine, has, warns, syn } = traitScan(named.map(i => team.mons[i]), team.fmt, teamSets());
  const who = j => `${named[j] + 1} ${MON[team.mons[named[j]]].zh}`, whoList = hs => hs.map(h => who(h.j)).join('、');
  // 依隊員合併成「1 噴火龍（日照 96%・晴天）」；超級進化的隊員的特性分「出場時」（原型的常用特性）和「超級進化後」
  const abText = h => (h.move ? '' : h.mega ? '超級進化後 ' : MON[team.mons[named[h.j]]].base ? '出場時 ' : '') + zhOf(h.k) + (h.mega || h.reg ? '' : ` ${h.p}%`)
    + (h.k in FIELD_SET && fieldTag(h.k) ? '・' + fieldTag(h.k) : '');
  const label = hs => [...new Set(hs.map(h => h.j))].map(j => `${who(j)}（${hs.filter(h => h.j === j).map(abText).join('、')}）`);
  const names = list => list.filter(k => ABILS[k] || MOVES[k]).map(k => zhOf(k) + (fieldTag(k) ? `（${fieldTag(k)}）` : '')).join('、');
  const head = `<div class="res-head">隊伍特性與場地招式<span class="muted small">（依${fz}常用特性與招式；${mine.length} 隻有資料）</span></div>`;
  if (!mine.length) return head + `<p class="muted small b-intro">${named.length ? `挑了寶可夢的隊員在${fz}都沒有統計資料。`
    : '挑了寶可夢後，才會依常用特性與招式標出誰會開天氣、開場地、順風、戲法空間、反先制、抗威嚇等。'}</p>`;
  const text = w => ({
    need: () => `${label([w.h])[0]}只在${FIELD_ZH[w.f]}有效果，隊上沒有隊友或招式會開${FIELD_ZH[w.f]}`,
    two: () => `隊上會開 ${w.fs.length} 種${w.zh}（${w.fs.map(f => FIELD_ZH[f]).join('、')}），後出場的會蓋掉先開的${w.zh}`,
    nowx: () => `${label([w.h])[0]}在場時天氣沒有效果，會抵消隊友的天氣`,
    twtr: () => `隊上同時有順風（${whoList(w.tw)}）和戲法空間（${whoList(w.tr)}）：順風讓我方速度 ×2、戲法空間讓慢的先動，一起開會互相衝突`,
    trfast: () => `隊上有戲法空間，但 ${w.n} 隻裡有 ${w.fast.length} 隻比${fz}熱門前 ${THREAT_N} 的一半以上快（${w.fast.map(who).join('、')}），戲法空間下反而會比較晚動`,
    cover: () => `${label([w.h])[0]}是強化手，隊上沒有隊友帶擊掌奇襲或引誘（跟我來、憤怒粉）掩護，強化那回合容易被集火`,
  })[w.kind]();

  // 只列隊上有的分類，沒有的併成一行「沒有：…」（2026-11-19 使用者選「特性與場地只列有的」）
  const cats = TRAIT_CATS.map(c => ({ c, l: label(has(c.abils, c.moves)) })), none = cats.filter(x => !x.l.length).map(x => x.c.zh);
  return head
    + cats.filter(x => x.l.length).map(({ c, l }) => `<div class="x-line"><span class="x-msg">${c.zh}：</span>${l.map(s => `<span class="rtag">${s}</span>`).join('')}</div>`).join('')
    + (none.length ? `<div class="x-line"><span class="x-msg">沒有：</span><span class="none">${none.join('、')}</span></div>` : '')
    // 攻擊搭配：提供的一方（例如擊掌奇襲）→ 受惠的隊員（例如強化手）
    + `<div class="x-line"><span class="x-msg">攻擊搭配：</span>${syn.length ? '' : '<span class="none">（沒有）</span>'}</div>`
    + syn.map(([zh, by, js]) => `<div class="x-line"><span class="rtag">✔ ${zh}</span><span>${label(by).join('、')} → ${js.map(who).join('、')}</span></div>`).join('')
    + `<div class="x-line"><span class="x-msg">搭配檢查：</span>${warns.length ? '' : '<span class="none">（沒有問題）</span>'}</div>`
    + warns.map(w => `<div class="x-line"><span>⚠ ${text(w)}</span></div>`).join('')
    + `<details class="b-more" style="margin-top:10px" data-tfold="traitHow"${tFold.traitHow ? ' open' : ''}><summary>怎麼分類、怎麼檢查</summary><p class="note">`
    + `依 Showdown ${fz}統計的常用特性與招式（${USAGE_SRC.month}），使用率 ${ROLE_PCT}% 以上才算；登錄了配招的隊員照登錄的算（不標使用率）。`
    + '超級進化的隊員，特性分兩段：「出場時」是原型的常用特性（出場還沒超級進化），「超級進化後」是超級進化固定的特性。<br>'
    + TRAIT_CATS.map(c => `<b>${c.zh}</b>：${[c.abils && names(c.abils), c.moves && (c.abils ? '招式 ' : '') + names(c.moves)].filter(Boolean).join('；')}`).join('<br>')
    + `<br><b>搭配檢查</b>：${names(Object.keys(FIELD_NEED))}只在括號裡的天氣／場地有效果，隊上沒有隊友或招式會開就提醒`
    + '（一隻只有一個特性，自己的特性開、自己的特性又要用不算）；乾燥皮膚、收穫這類不靠天氣也有效果的不算。'
    + '同時會開兩種天氣（或兩種場地）、或有無關天氣又有隊友靠天氣，也會提醒。'
    + `順風和戲法空間在同一隊會提醒；有戲法空間，但超過一半的隊員比${fz}熱門前 ${THREAT_N} 的一半以上快（只比速度種族值），也會提醒。`
    + `雙打時，常帶強化招式（${names(ROLE.setup.moves.slice(0, 6))}等）的強化手，隊上沒有其他隊友帶擊掌奇襲或引誘（跟我來、憤怒粉）掩護，也會提醒。`
    + '<br><b>攻擊搭配</b>：箭頭左邊是提供的一方、右邊是受惠的隊員（要是不同隊員）。擊掌奇襲／引誘掩護強化（雙打才看）：讓強化手安心強化；'
    + `戲法空間、順風＋慢速打手：慢速打手＝隊伍角色不是輔助、又不比${fz}熱門前 ${THREAT_N} 的一半快的，戲法空間下先動、順風速度 ×2 後也追得上；`
    + '天氣／場地＋靠它的：開天氣／場地的特性或招式，和只在那種天氣／場地有效果的隊友。'
    + '精神場地只保護在地面上的寶可夢不被先制招式攻擊。</p></details>';
}
// 屬性篩選（隊伍分析、出戰選角、傷害計算共用）：屬性都符合的寶可夢，依 fmt 排名（沒排名的排後面，超級進化再排後面）
const monsOfTypes = (sel, fmt) => MONS.filter(m => sel.every(t => m.types.includes(t)))
  .sort((x, y) => !!x.base - !!y.base || (x.rank[fmt] || Infinity) - (y.rank[fmt] || Infinity));
// 目前格子選了屬性、還沒挑寶可夢時，列出屬性都符合的寶可夢讓使用者挑：同家族已在其他格子的不列；
// 全部列出（沒有打字搜尋，截斷的話單屬性又沒排名的會選不到），角色只在有排名時標（同 recommendMon：照挑了以後會登錄的預設配招）
function typeListHTML() {
  const sel = team.slots[team.cur];
  if (!sel.length || team.mons[team.cur]) return '';
  const fams = team.mons.filter((k, i) => k && i !== team.cur).map(k => family(MON[k]));
  const list = monsOfTypes(sel, team.fmt).filter(m => !fams.includes(family(m)));
  const meta = m => {
    const r = m.rank[team.fmt] && roleOf(m.key, team.fmt, defaultSet(m.key, team.fmt));
    return (m.rank[team.fmt] ? `#${m.rank[team.fmt]}` : '無排名') + (r ? '・' + MAIN_ZH[r.main] : '');
  };
  return `<div class="b-label">有${sel.map(id => T[id].zh).join('＋')}屬性的寶可夢<span class="muted small">共 ${list.length} 隻`
    + `${list.length ? `，依${FMT_ZH[team.fmt]}排名；點一下放進第 ${team.cur + 1} 隻` : ''}</span></div>`
    + (list.length
      ? `<div class="qpick">${list.map(m => `<button data-mon="${m.key}">${m.zh}${chips(m.types)}<span class="meta">${meta(m)}</span></button>`).join('')}</div>`
      : '<p class="muted small b-intro">名單裡沒有這種屬性組合的寶可夢；只選屬性也能看屬性分析。</p>');
}
// 目前格子挑了寶可夢時的配招登錄（team.sets，見 useOf）：4 招、特性、道具（超級進化的特性固定、道具固定是超級石，不能選；
// 一般型態的道具不列超級石，要超級進化就在格子選超級進化型態）、6 項能力點數、性格。
// 招式／特性／道具／性格選單先列這隻在 fmt 的 Showdown 常用（依使用率），其他依中文名排（性格照能力順序）；資料只收得到任一隻寶可夢使用率 5% 以上的招式／特性／道具，
// 也不檢查這隻學不學得會。能力點數可以從「常見配點」一次填好 6 格。性格是「↑哪項・↓哪項」（攻擊～速度，HP 沒有性格）
const NATURES = [1, 2, 3, 4, 5].flatMap(u => [1, 2, 3, 4, 5].filter(d => d !== u).map(d => [u, d]));
// 能力點數 [6 項] 寫成「HP 2・攻擊 32・速度 32」（0 的不寫）；性格 [↑, ↓] 寫成「速度 ↑・特攻 ↓」（隊伍分析、傷害計算共用）
const spText = sp => sp.map((v, n) => v ? `${STAT_ZH[n]} ${v}` : '').filter(Boolean).join('・') || '都沒投';
const natText = ([u, d]) => u && d && u !== d ? `${STAT_ZH[u]} ↑・${STAT_ZH[d]} ↓` : '性格不加減';
function setEditorHTML() {
  const i = team.cur, key = team.mons[i];
  if (!key) return '';
  const m = MON[key], s = team.sets[i] || emptySet(), use = useOf(key, team.fmt), fz = FMT_ZH[team.fmt];
  const opt = (v, zh, cur) => `<option value="${v}"${v === cur ? ' selected' : ''}>${zh}</option>`;
  const opts = (dict, common, cur, ok = () => true) => {
    const top = common.map(([k]) => k).filter(k => dict[k] && ok(k));
    const rest = Object.keys(dict).filter(k => !top.includes(k) && ok(k)).sort((x, y) => dict[x][0].localeCompare(dict[y][0], 'zh-Hant'));
    return opt('', '（未填）', cur) + (top.length ? `<optgroup label="${fz}常用">${top.map(k => opt(k, dict[k][0], cur)).join('')}</optgroup>` : '')
      + `<optgroup label="${top.length ? '其他' : '全部'}">${rest.map(k => opt(k, dict[k][0], cur)).join('')}</optgroup>`;
  };
  const sum = s.sp.reduce((a, v) => a + v, 0), nat = s.nat[0] ? s.nat.join('+') : '', top = !hasSpread(s) && topSpread(key, team.fmt);
  // 常見配點：Showdown 最常見的幾種點數（附使用率），選了就填好 6 格；和目前 6 格相同的那種顯示成選取
  const sps = use?.spreads || [], nats = (use?.natures || []).filter(([n]) => n[0]), natKeys = nats.map(([n]) => n.join('+'));
  const spPick = sps.length ? `<select class="sel" data-spq aria-label="常見配點">${opt('', `${fz}常見配點…`, '')}`
    + sps.map(([sp, p]) => opt(sp.join('+'), `${spText(sp)}（${p}%）`, s.sp.join('+'))).join('') + '</select>' : '';
  return `<div class="set-ed"><div class="b-label">第 ${i + 1} 隻 ${m.zh} 的配招<span class="muted small">挑好寶可夢時先填好 Showdown ${fz}使用率前 4 招、最常用的特性與道具、`
    + `最常見的能力點數＋性格組合（從雙打「推薦」放進來的照比賽名單），照自己的配招改；清空的欄位照 Showdown 統計；各分頁都照這份判斷</span></div>`
    + `<div class="c-f"><span class="c-l">招式</span>${s.moves.map((k, n) => `<select class="sel" data-mv="${n}" aria-label="招式 ${n + 1}">${opts(MOVES, use?.moves || [], k)}</select>`).join('')}</div>`
    + `<div class="c-f"><span class="c-l">特性</span>${m.base ? `<span>${m.megaAbils.map(abilZh).join('、')}<span class="meta">（超級進化後固定）</span></span>`
      : `<select class="sel" data-ab aria-label="特性">${opts(ABILS, use?.abils || [], s.ab)}</select>`}</div>`
    + `<div class="c-f"><span class="c-l">道具</span>${m.base ? `<span>${stoneOf(m) ? ITEMS[stoneOf(m)][0] : '專屬的超級石'}<span class="meta">（超級進化固定）</span></span>`
      : `<select class="sel" data-it aria-label="道具">${opts(ITEMS, use?.items || [], s.item, k => !isStone(k))}</select>`}</div>`
    + `<div class="c-f"><span class="c-l">能力點數</span><div class="c-sts">${spPick}${STAT_ZH.map((zh, n) => `<span class="c-st"><label for="tSp${n}">${zh}</label>`
      + `<input type="number" class="sel c-num" id="tSp${n}" data-sp="${n}" min="0" max="32" step="1" value="${s.sp[n]}"></span>`).join('')}`
    + `<span class="${sum > 66 ? 'x-msg' : 'muted small'}">${sum > 66 ? '⚠ ' : ''}合計 ${sum}／66${sum > 66 ? '，超過上限' : ''}</span></div></div>`
    + `<div class="c-f"><span class="c-l">性格</span><select class="sel" data-nat aria-label="性格">${opt('', '不加減', nat)}`
    + (nats.length ? `<optgroup label="${fz}常用">${nats.map(([n, p]) => opt(n.join('+'), `${natText(n)}（${p}%）`, nat)).join('')}</optgroup><optgroup label="其他">` : '')
    + NATURES.filter(n => !natKeys.includes(n.join('+'))).map(n => opt(n.join('+'), natText(n), nat)).join('') + (nats.length ? '</optgroup>' : '') + '</select></div>'
    + (top ? `<p class="muted small b-intro">能力點數和性格都沒填：照 Showdown ${fz}最常見的組合算（${spText(top.sp)}；${natText(top.nat)}）。</p>` : '')
    + `<div class="c-f"><button class="mini" data-setreset>恢復預設</button><span class="muted small">改回使用率前 4 招、最常用的特性與道具、最常見的能力點數與性格</span></div></div>`;
}
// 實戰：Showdown 對手 m 的敗於（剋星）／勝於名單裡有我方挑了寶可夢的隊員（named 是格子索引，同家族算）；
// 兩份名單都有的不列（看不出誰剋誰）。熱門威脅和出戰選角共用
function realHTML(m, named) {
  const u = useOf(m.key, team.fmt);
  const pick = (keys, other) => named.filter(i => keys.includes(family(MON[team.mons[i]])) && !other.includes(family(MON[team.mons[i]])))
    .map(i => `${i + 1} ${MON[team.mons[i]].zh}`).join('、');
  const lose = u ? pick(u.lose, u.win) : '', win = u ? pick(u.win, u.lose) : '';
  return lose || win ? `<span class="who">實戰：${[lose && `牠常敗給 ${lose}`, win && `牠常打倒 ${win}`].filter(Boolean).join('・')}</span>` : '';
}
// 對手的攻擊（monUnit 的 atk）寫成「地震、龍尾、流星群」；沒有統計看本系的寫「本系龍」
const oppAtkText = u => u.atk.length ? u.atk.map(a => a.zh || `本系${T[a.ty].zh}`).join('、') : '（沒有常用攻擊招式）';
// 對位（duel）替對手算的招式：Showdown 使用率前 4 招（topMoves）裡的攻擊招式；沒有招式統計回傳 ''
const top4Text = key => { const ks = topMoves(key, team.fmt); return ks.length ? ks.filter(k => MOVES[k][2] !== 'status').map(k => MOVES[k][0]).join('、') || '（前 4 招都是變化招式）' : ''; };
// 聯防搭檔：每隻隊員怕的屬性（受到 ×2 以上），隊上誰抵抗或免疫（×½ 以下）可以換上來扛；只看屬性（同弱點總表，不含特性）。
// 沒人扛的弱點集中列在最後
const MUL_ZH = { 4: '×4', 2: '×2', 0.5: '½', 0.25: '¼', 0: '免疫' };
function coreHTML(members) {
  const name = i => `${i + 1} ${slotName(i)}`, open = new Map();
  const rows = members.map(([s, i]) => {
    const weak = IDS.filter(ty => eff(ty, s) >= 2);
    return `<div class="x-line"><b>${name(i)}</b>${weak.length ? weak.map(ty => {
      const by = members.filter(([t, j]) => j !== i && eff(ty, t) <= 0.5);
      if (!by.length) open.set(ty, [...(open.get(ty) || []), i]);
      return `<span class="rtag">${chip(ty)}${MUL_ZH[eff(ty, s)]} → ${by.length ? by.map(([t, j]) => `${name(j)}（${MUL_ZH[eff(ty, t)]}）`).join('、') : '<span class="need no">沒人扛</span>'}</span>`;
    }).join('') : '<span class="none">沒有怕的屬性</span>'}</div>`;
  });
  return `<div class="res-head">聯防搭檔<span class="muted small">（怕的屬性 → 抵抗或免疫、可以換上來扛的隊友）</span></div>`
    + rows.join('')
    + (open.size ? [...open].map(([ty, who]) => `<div class="issue"><span class="need no">✘ 沒人扛</span><span>${chip(ty)}（${who.map(name).join('、')}怕）</span></div>`).join('')
      : '<p class="b-sum">✔ 每個弱點都有隊友抵抗或免疫。</p>')
    + noteHTML('core', '怕＝受到 ×2 以上，扛＝×½ 以下（含免疫）；只算屬性，不含特性（如飄浮、引火）與道具。');
}
// 可收合的區塊（熱門威脅的有解、速度線的排行、隊伍角色每隻的常用招式、兩張卡片的說明）：預設收起，點過就照點的（不存網址；重畫時保持）
const tFold = {};
const tFoldHTML = (k, summary, body) => `<details class="t-fold" data-tfold="${k}"${tFold[k] ? ' open' : ''}><summary>${summary}</summary>${body}</details>`;
$('#p-team').addEventListener('toggle', e => { const k = e.target.dataset?.tfold; if (k) tFold[k] = e.target.open; }, true);
// 跳轉列：捲到那張卡片（不用 #id 連結，網址的 # 是存狀態用的）
$('#tJump').addEventListener('click', e => { const b = e.target.closest('[data-jump]'); if (b) $('#' + b.dataset.jump).scrollIntoView({ block: 'start' }); });
// 熱門威脅：沒解的排前面，同一級再依排名；有解的收起來
function threatHTML(members) {
  const units = members.map(unitOf);
  const list = threatCheck(units, team.fmt, THREAT_N)
    .sort((x, y) => x.level - y.level || x.mon.rank[team.fmt] - y.mon.rank[team.fmt]);
  const who = idx => idx.length ? idx.map(j => `${members[j][1] + 1} ${slotName(members[j][1])}`).join('、') : '（無）';
  const LV = ['✘ 沒解', '△ 半解', '✔ 有解'], cnt = [0, 1, 2].map(l => list.filter(t => t.level === l).length);
  const named = members.filter(([, i]) => team.mons[i]).map(([, i]) => i);
  // 換上能扛的、只有正面打得贏的（換上能扛的一定也打得贏，不重複列）、會被牠先手一擊的；
  // 單打名字後面寫勝率（teamVs 的 p：換上能扛寫換上來那場、正面打得贏寫正面對打的；還在背景算的不寫）
  const whoP = (t, idx, k) => idx.length ? idx.map(j => `${members[j][1] + 1} ${slotName(members[j][1])}${t.p[j]?.[k] != null ? ` ${Math.round(t.p[j][k] * 100)}%` : ''}`).join('、') : '（無）';
  // 一隻一行（2026-11-19 使用者選「熱門威脅精簡」）：摘要只列結論（換上能扛／正面打得贏／會被先手一擊，沒有的不寫）；
  // 可能超級進化、牠的攻擊、實戰點開看（開合記在 tFold，重畫時保持）
  const row = t => {
    const mg = megaInfo(t.mon, team.fmt).filter(x => x.counted), hit = t.hit.filter(j => !t.safe.includes(j)), fold = 'thr.' + t.mon.key;
    const sum = `<span class="lv">${LV[t.level]}</span><span class="meta">#${t.mon.rank[team.fmt]}</span><b>${t.mon.zh}</b>${chips(t.mon.types)}`
      + (t.safe.length ? `<span class="thr-k">換上能扛：${whoP(t, t.safe, 'sw')}</span>` : '')
      + (hit.length ? `<span class="thr-k">正面打得贏：${whoP(t, hit, 'head')}</span>` : '')
      + (t.ohko.length ? `<span class="thr-k x-msg">⚠ 會被牠先手一擊：${who(t.ohko)}</span>` : '');
    return `<details class="threat lv${t.level}" data-tfold="${fold}"${tFold[fold] ? ' open' : ''}><summary>${sum}</summary>`
      + (mg.length ? `<span class="who">可能超級進化：${megaText(mg)}</span>` : '')
      + (top4Text(t.mon.key) ? `<span class="who">牠前 4 招的攻擊：${top4Text(t.mon.key)}</span>` : `<span class="who">牠的攻擊：${oppAtkText(monUnit(t.mon, team.fmt))}</span>`)
      + `${realHTML(t.mon, named)}</details>`;
  };
  const ok = list.filter(t => t.level === 2);
  return `<div class="res-head">熱門威脅檢查<span class="muted small">（${FMT_ZH[team.fmt]}排名前 ${THREAT_N}）</span></div>`
    + `<p class="b-sum">沒解 <b>${cnt[0]}</b> 隻、半解 <b>${cnt[1]}</b> 隻、有解 <b>${cnt[2]}</b> 隻。</p>`
    + pBgNote('熱門威脅') + list.filter(t => t.level < 2).map(row).join('')
    + (ok.length ? tFoldHTML('threat', `有解的 ${ok.length} 隻（點開看）`, ok.map(row).join('')) : '')
    + noteHTML('threat', '每隻點一下看可能超級進化、牠的攻擊招式與實戰；摘要只列有的（都打不贏的不寫）。'
    + '算法同「出戰選角」的對位表：「換上能扛」＝換上來先吃牠最痛的一招（取最高傷害），剩下的 HP 對打還打得贏；'
    + `「正面打得贏」＝雙方 HP 全滿正面對打先打倒牠：單打用「模擬對戰」的引擎 1 對 1 帶亂數打 ${SIM_DUEL_N} 場、勝率過半才算（變化招式、強化、反作用力、道具回復、換招補刀都算；`
    + '換上能扛也是從吃過一下剩下的 HP 再打一樣多場；名字後面的 % 是勝率，算法與誤差見「出戰選角」對位表下方的說明），雙打照速度和連用同一招幾下打倒（取打倒機率一半以上的次數）；'
    + '「會被牠先手一擊」＝打不贏，而且牠一下就打得倒這隻、又比這隻先出手（速度較快、同速或先制招式）。擊掌奇襲、迎頭一擊只有上場第一回合能用，只算一下打倒的。'
    + '有解＝有人換上能扛，半解＝只有人正面打得贏，沒解＝都打不贏。我方照登錄的配招，牠照 Showdown 最常見的配招（使用率前 4 招，同挑寶可夢時預填的）、道具、能力點數與性格；'
    + `威嚇有算（同「出戰選角」：正面對打雙方的都算、換上來只算我方的）；特性是變身者的百變怪照變成對面那隻算（HP、道具照自己的；抄到的威嚇也會發動）；謎擬Ｑ的畫皮有算（雙方剛出場畫皮還在：第一下沒有傷害、改扣 1/8，換上來吃的那一下也被畫皮擋下）；出場特性開的天氣、場地有算（正面對打速度慢的蓋掉快的、換上來的蓋掉牠的；單打的模擬另外算天氣場地招式與各種效果）；不含其他出場特性（雙打另外不含能力變化）。只選屬性沒挑寶可夢、或沒有招式統計的改看屬性：不怕牠${FMT_ZH[team.fmt]}常帶的攻擊又招式剋得到算換上能扛，`
    + `招式剋得到算正面打得贏（同屬性招式使用率加總 ${ROLE_PCT}% 以上才算，輔助用、固定傷害、反擊類招式不算）。`
    + `「可能超級進化」＝Showdown 統計佔全家族 ${ROLE_PCT}% 以上的超級進化型態（沒有統計的每種都算），要對進化前後每種型態都成立才算（⚠ 任一種成立就標）。`
    + `排名與常用招式為 Showdown 統計（${USAGE_SRC.month}）。`
    + '「實戰」＝Showdown 這隻的剋星（遇到時常被打倒或逼換下的，「牠常敗給」）、或牠常打倒或逼換下的（「牠常打倒」）前 10 名裡有我方隊員'
    + '（原型看家族裡最常見的型態）；兩份名單都有的不列，只供參考，不影響有解／沒解。');
}
// 速度線：我方（挑了寶可夢的才有速度）和熱門寶可夢依實際速度由快到慢排，同速時我方排前面；算法同熱門威脅檢查（battler＋speedOf）：
// 我方照登錄的配招，熱門寶可夢照 Showdown 最常見的能力點數＋性格、最常帶的道具。
// 熱門寶可夢常超級進化的（megaInfo 算進去的），超級進化型態另列一行；比幾隻快／慢時取進化前後較快的
// 帶講究圍巾的比例（Showdown 道具統計；set＝我方登錄的配招，登錄了道具就看登錄的）；超級進化要帶超級石，不標
const scarf = (m, set) => {
  const u = m.base ? null : useOf(m.key, team.fmt, set), p = u?.items.find(([k]) => k === 'choice-scarf')?.[1];
  return p ? `・講究圍巾${u.reg?.items ? '（登錄）' : ` ${p}%`}` : '';
};
// battler b 的實際速度（不含能力變化、順風、天氣場地）
const speOf = b => speedOf({ key: b.key, inv: b.speInv, sp: b.sp, nat: b.nat, st: 0, item: b.item, ab: b.ab }, { weather: '', terrain: '' }).v;
function speedHTML(members) {
  const fmt = team.fmt, top = topMons(fmt, THREAT_N), megas = new Map(top.map(m => [m, megaInfo(m, fmt).filter(x => x.counted)]));
  const row = (mon, b, more) => ({ mon, b, v: speOf(b), ...more });
  const theirs = top.map(mon => [row(mon, battler(mon.key, fmt)), ...megas.get(mon).map(x => row(x.mon, battler(x.mon.key, fmt), { p: x.p, mega: true }))]);
  const fastest = new Map(top.map((m, n) => [m, Math.max(...theirs[n].map(x => x.v))]));
  const mine = members.filter(([, i]) => team.mons[i]).map(([, i]) => row(MON[team.mons[i]], battler(team.mons[i], fmt, team.sets[i]), { i }));
  const rows = [...mine, ...theirs.flat()].sort((x, y) => y.v - x.v || (y.i != null) - (x.i != null) || x.mon.rank[fmt] - y.mon.rank[fmt]);
  const scarfText = x => x.b.item === 'choice-scarf' ? '・講究圍巾（已算 ×1.5）' : scarf(x.mon, x.i != null ? team.sets[x.i] : undefined);
  return `<div class="res-head">速度線<span class="muted small">（實際速度：我方＋${FMT_ZH[fmt]}排名前 ${THREAT_N}）</span></div>`
    + mine.map(x => {
      const n = f => top.filter(t => f(fastest.get(t), x.v)).length;
      return `<div class="x-line"><b>${x.i + 1} ${x.mon.zh}</b><span class="x-msg">速度 ${x.v}（種族 ${x.mon.spe}）：比 ${n((t, m) => t < m)} 隻快、`
        + `同速 ${n((t, m) => t === m)} 隻、比 ${n((t, m) => t > m)} 隻慢</span></div>`;
    }).join('')
    + (members.some(([, i]) => !team.mons[i]) ? '<p class="muted small b-intro">只選屬性的格子沒有速度資料，挑了寶可夢才會列進速度線。</p>' : '')
    + tFoldHTML('speed', `速度排行（我方＋熱門前 ${THREAT_N}，共 ${rows.length} 行，點開看）`,
      rows.map(x => `<div class="spd${x.i != null ? ' me' : ''}"><b class="v">${x.v}</b><b>${x.mon.zh}</b>${chips(x.mon.types)}`
      + `<span class="meta">${x.i != null ? `我方第 ${x.i + 1} 隻` : `#${x.mon.rank[fmt]}`}・種族 ${x.mon.spe}`
      + `${x.mega ? `・超級進化${x.p != null ? `（佔 ${x.p}%）` : ''}` : ''}${scarfText(x)}</span></div>`).join(''))
    + noteHTML('speed', '實際速度（Lv50），算法同熱門威脅檢查：我方照登錄的配招（能力點數、性格、道具、特性），'
    + `熱門寶可夢照 Showdown ${FMT_ZH[fmt]}最常見的能力點數＋性格、最常帶的道具；不含能力變化、順風、戲法空間、天氣與場地加速特性。`
    + '速度相同時實際誰先動各 50%，算同速。我方超級進化看超級進化後的速度；'
    + `熱門寶可夢 Showdown 統計有 ${ROLE_PCT}% 以上是超級進化的，超級進化型態另列一行（標「超級進化」，% 是佔全家族的比例），上方「比幾隻快／慢」取進化前後較快的那個。`
    + `「講究圍巾 N%」＝Showdown 統計有 N% 的人帶講究圍巾（速度 ×1.5），帶的話實際會更快（照最常帶的道具已經是講究圍巾的標「已算」）；超級進化要帶超級石，不標。`);
}
// 不在隊伍分析分頁時只記下要重畫（切過來時 showTab 再畫；開網頁、在別的分頁切單打／雙打或載入隊伍時不白算），網址照樣存
let teamDirty = false;
function renderTeam() {
  if (curTab !== 'team') { teamDirty = true; saveState(); return; }
  teamDirty = false;
  // 每格右上角的 × 只清那一格（空格不顯示）
  $('#tSlots').innerHTML = team.slots.map((s, i) => `<div class="slot-w"><button class="slot" data-i="${i}" aria-pressed="${i === team.cur}"><span class="slot-n">第 ${i + 1} 隻</span>`
    + `${team.mons[i] ? `<span class="slot-name">${MON[team.mons[i]].zh}</span>` : ''}${s.length ? chips(s) : '<span class="muted small">空</span>'}`
    + `${team.sets[i] ? '<span class="muted small">已登錄配招</span>' : ''}</button>`
    + `${s.length ? `<button class="slot-x" data-clear="${i}" title="清除第 ${i + 1} 隻" aria-label="清除第 ${i + 1} 隻">×</button>` : ''}</div>`).join('');
  renderPick($('#tPick'), team.slots[team.cur]);
  $('#tList').innerHTML = typeListHTML() || setEditorHTML();
  document.querySelectorAll('#tFmt button').forEach(b => b.setAttribute('aria-pressed', b.dataset.fmt === team.fmt));

  const members = team.slots.map((s, i) => [s, i]).filter(([s]) => s.length);
  $('#tSum').innerHTML = members.length ? summaryHTML(members)
    : '<p class="empty">選好隊員後，這裡會集中列出隊伍的問題（搭配、沒解的熱門威脅、屬性弱點）。</p>';
  $('#tRole').innerHTML = members.length ? roleHTML(members)
    : '<p class="empty">挑好隊員的寶可夢後，這裡會依 Showdown 常用招式判斷每隻是物攻、特攻輸出還是輔助，列出常用招式與效果，並標出隊伍還缺哪些角色。</p>';
  $('#tTrait').innerHTML = members.length ? traitHTML(members)
    : '<p class="empty">挑好隊員的寶可夢後，這裡會依 Showdown 常用特性與招式標出誰會開天氣、開場地、順風、戲法空間、反先制、抗威嚇等，並做搭配檢查。</p>';
  if (!members.length) {
    $('#tResult').innerHTML = '<p class="empty">選好隊員後，這裡會列出整隊被各屬性打的倍率，標出共同弱點與缺口，並建議下一隻補什麼屬性。</p>';
    $('#tThreat').innerHTML = `<p class="empty">選好隊員後，這裡會檢查${FMT_ZH[team.fmt]}排名前 ${THREAT_N} 的熱門寶可夢，看隊伍誰換上來扛得住、誰正面打得贏。</p>`;
    $('#tCore').innerHTML = '<p class="empty">選好隊員後，這裡會列出每隻怕的屬性、哪個隊友抵抗或免疫可以換上來扛，以及沒人扛的弱點。</p>';
  } else {
    const sg = stabGaps(members.map(([s]) => s));
    $('#tThreat').innerHTML = threatHTML(members);
    $('#tCore').innerHTML = coreHTML(members);
    const rows = teamProfile(members.map(([s]) => s)), warn = rows.filter(r => r.warn), gaps = teamGaps(rows);
    const sym = { 4: '4', 2: '2', 1: '', 0.5: '½', 0.25: '¼', 0: '0' };
    // 防守角度上色（2026-11-19 使用者選）：怕（×2、×4）紅、抗（×½、×¼）綠，和對戰中表格「綠＝對我方好」一致；克制表照舊用 MCLS 的攻擊方配色
    const DCLS = { 4: 'mq', 2: 'mh', 1: 'm1', 0.5: 'm2', 0.25: 'm4', 0: 'm0' };
    let h = '<thead><tr><th class="corner">攻擊 ↓<br>隊員 →</th>'
      + members.map(([s, i]) => `<th><span class="tcol"><span class="slot-n">${i + 1}</span><span class="duo">`
        + `${s.map(id => `<span class="vchip" style="${style(id)}">${T[id].zh}</span>`).join('')}</span></span></th>`).join('')
      + '<th class="cnt">怕</th><th class="cnt">抗</th></tr></thead><tbody>';
    rows.forEach(r => {
      h += `<tr><th><span class="chip rchip" style="${style(r.atk)}">${T[r.atk].zh}</span></th>`
        + r.ms.map(m => `<td class="${DCLS[m]}" title="${fmt(m)} ${MSG(m)}">${sym[m]}</td>`).join('')
        + `<td class="cnt${r.warn ? ' warn' : ''}">${r.warn ? '⚠' : ''}${r.weak}</td><td class="cnt">${r.resist}</td></tr>`;
    });
    $('#tResult').innerHTML = `<div class="res-head">隊伍弱點總表<span class="muted small">（${members.length} 隻）</span></div>`
      + (warn.length
        ? `<div class="x-line"><span class="x-msg">要注意：</span>${warn.map(r => chip(r.atk, `${r.weak}怕/${r.resist}抗`)).join('')}</div>`
        : '<p class="muted small b-intro">沒有 3 隻以上都怕、或 2 隻以上怕又沒人抗的屬性。</p>')
      + `<div class="x-line"><span class="x-msg">缺口（有人怕、沒人抗）：</span>${gaps.length ? gaps.map(id => chip(id)).join('') : '<span class="none">（無）</span>'}</div>`
      + `<div class="x-line"><span class="x-msg">本系打不出效果絕佳：</span>${sg.length ? sg.map(id => chip(id)).join('') : '<span class="none">（無）</span>'}</div>`
      + teamRecHTML(gaps, warn.length)
      + `<div class="mwrap cover" style="margin-top:10px"><table class="matrix team">${h}</tbody></table></div>`
      + '<p class="muted small">紅＝怕（×2、×4 深紅）、綠＝抗（×½、×¼ 深綠）、0＝沒有效果</p>'
      + noteHTML('weak', '怕＝受到 ×2 以上；抗＝×½ 以下（含沒有效果）。⚠ 標示 3 隻以上都怕，或 2 隻以上怕又沒人抗的屬性。本系＝隊員自己的屬性。'
      + '弱點總表只算屬性，不含特性；推薦的雙屬性組合不一定有對應寶可夢。');
  }
  $('#tSpeed').innerHTML = speedHTML(members);
  $('#tSim').innerHTML = tSimHTML();
  pBgFlush();
  saveState();
}
// 把屬性加進目前格子（手動改屬性就不再算是名單上的寶可夢）；留在這格，讓使用者從 typeListHTML 的清單挑寶可夢。
// 這格的寶可夢配招改過（和預設不同）時先確認，免得點錯屬性就把自己的配招丟掉
function pickTeamType(id) {
  const k = team.mons[team.cur];
  if (k && !isPreset(k, team.sets[team.cur], team.fmt)
    && !confirm(`改屬性會拿掉第 ${team.cur + 1} 隻的${MON[k].zh}和改過的配招，確定嗎？`)) return;
  team.mons[team.cur] = '';
  team.sets[team.cur] = null;
  toggleSel(team.slots[team.cur], id, 2);
  renderTeam();
}
// 把寶可夢放進目前格子，留在這格（下方接著顯示這隻的配招，可以馬上改；下一隻自己點格子）；
// 換了寶可夢就登錄預設配招（defaultSet：使用率前 4 招、最常用的特性與道具、最常見的能力點數與性格）
function pickTeamMon(key) {
  if (team.mons[team.cur] !== key) team.sets[team.cur] = presetSet(key, team.fmt);
  team.slots[team.cur] = MON[key].types.slice();
  team.mons[team.cur] = key;
  renderTeam();
}
$('#monsDate').textContent = MONS_DATE + ' 擷取';
$('#usageSrc').textContent = `${USAGE_SRC.month}，分數 ${USAGE_SRC.cutoff} 以上；單打 ${USAGE_SRC.s[0]} ${USAGE_SRC.s[1].toLocaleString()} 場、雙打 ${USAGE_SRC.d[0]} ${USAGE_SRC.d[1].toLocaleString()} 場`;
// 單打／雙打：隊伍分析的排名依據、出戰選角的帶幾隻、對戰中場上幾隻和傷害計算的常用招式、範圍招式、圖鑑的使用數據共用。
// 配招還是原本形式的預設（挑寶可夢時填的 defaultSet，沒改過）就換成新形式的預設（原本形式沒有統計、填不出預設的也是）；自己改過的保留
function setFmt(e) {
  const b = e.target.closest('button[data-fmt]');
  if (!b) return;
  const old = team.fmt, fmt = b.dataset.fmt;
  if (fmt !== old) team.sets = team.sets.map((s, i) => team.mons[i] && (s ? isPreset(team.mons[i], s, old) : !presetSet(team.mons[i], old)) ? presetSet(team.mons[i], fmt) : s);
  team.fmt = fmt;
  renderTeam(); renderBring(); renderBattle(); renderCalc(); renderDex();
}
$('#tFmt').addEventListener('click', setFmt);
$('#tSlots').addEventListener('click', e => {
  const x = e.target.closest('[data-clear]');
  if (x) { clearSlot(+x.dataset.clear); return; }
  const b = e.target.closest('.slot');
  if (b) { team.cur = +b.dataset.i; renderTeam(); }
});
// 只清一格（屬性、寶可夢、配招），其他格不動、不往前補；配招改過（和預設不同）時先確認，同改屬性
function clearSlot(i) {
  const k = team.mons[i];
  if (k && !isPreset(k, team.sets[i], team.fmt)
    && !confirm(`清除第 ${i + 1} 隻的${MON[k].zh}會丟掉改過的配招，確定嗎？`)) return;
  team.slots[i] = []; team.mons[i] = ''; team.sets[i] = null;
  renderTeam();
}
$('#tPick').addEventListener('click', e => {
  const b = e.target.closest('.tbtn');
  if (b) pickTeamType(b.dataset.id);
});
$('#tList').addEventListener('click', e => {
  const b = e.target.closest('[data-mon]');
  if (b) pickTeamMon(b.dataset.mon);
  if (e.target.closest('[data-setreset]')) { team.sets[team.cur] = presetSet(team.mons[team.cur], team.fmt); renderTeam(); }
});
// 配招登錄：同一招選到另一格時，原本那格清掉；點數限 0～32；什麼都沒填就當沒登錄
$('#tList').addEventListener('change', e => {
  const el = e.target, d = el.dataset, i = team.cur;
  if (!el.closest('.set-ed') || !team.mons[i]) return;
  const s = structuredClone(team.sets[i] || emptySet());
  if (d.mv != null) s.moves = s.moves.map((k, n) => n === +d.mv ? el.value : k === el.value ? '' : k);
  else if (d.ab != null) s.ab = el.value;
  else if (d.it != null) s.item = el.value;
  else if (d.sp != null) {
    const v = Math.round(Number(el.value)), prev = team.sets[i];
    s.sp[+d.sp] = Number.isFinite(v) ? Math.max(0, Math.min(32, v)) : 0;
    team.sets[i] = setFilled(s) ? s : null;
    // 點數欄只更新這格、合計、常見配點與網址，不整區重畫（打完數字直接點旁邊的選單或按鈕時，點的東西才不會被換掉；點數不影響其他卡片）；
    // 登錄有無、或點數＋性格有沒有填改變（要顯示／收起「照 Showdown 最常見的組合算」）時才重畫
    if (!prev || !team.sets[i] || !hasSpread(prev) || !hasSpread(s)) { renderTeam(); return; }
    const sum = s.sp.reduce((a, x) => a + x, 0), box = el.closest('.c-sts'), tot = box.lastElementChild, q = box.querySelector('[data-spq]');
    el.value = s.sp[+d.sp];
    tot.className = sum > 66 ? 'x-msg' : 'muted small';
    tot.textContent = `${sum > 66 ? '⚠ ' : ''}合計 ${sum}／66${sum > 66 ? '，超過上限' : ''}`;
    if (q) q.value = [...q.options].some(o => o.value === s.sp.join('+')) ? s.sp.join('+') : '';
    saveState();
    return;
  }
  else if (d.spq != null) { if (!el.value) return; s.sp = el.value.split('+').map(Number); }
  else if (d.nat != null) s.nat = el.value ? el.value.split('+').map(Number) : [0, 0];
  team.sets[i] = setFilled(s) ? s : null;
  renderTeam();
});
$('#tResult').addEventListener('click', e => {
  const b = e.target.closest('[data-add]');
  if (b) pickTeamType(b.dataset.add);
});
// 清除：隊伍有東西時先確認（清掉就存進網址與本機，救不回來）；記憶的隊伍名稱欄一起清掉，免得之後「記住這隊」蓋掉載入過的那筆
$('#tClear').addEventListener('click', () => {
  if (team.slots.some(s => s.length) && !confirm('清除整隊（6 隻與配招）？記憶的隊伍不受影響。')) return;
  team.slots = team.slots.map(() => []); team.mons = team.mons.map(() => ''); team.sets = team.sets.map(() => null); team.cur = 0;
  $('#tSaveName').value = '';
  renderTeam();
});
// ---------- 記憶的隊伍：存在這台電腦的瀏覽器（localStorage），[{ name 名稱, q 隊伍的網址片段（teamQuery：p、ps、f）}...]，新記住的排前面 ----------
const SAVED_KEY = 'pkmn-champions-teams';
const savedTeams = () => {
  try { const a = JSON.parse(localStorage.getItem(SAVED_KEY) || '[]'); return Array.isArray(a) ? a.filter(x => typeof x?.name === 'string' && typeof x.q === 'string') : []; }
  catch (e) { return []; }
};
const putSaved = list => { try { localStorage.setItem(SAVED_KEY, JSON.stringify(list)); return true; } catch (e) { return false; } };
const escHTML = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const qKv = q => Object.fromEntries(q.split('&').map(s => s.split('=')));
// 摘要「單打・烈咬陸鯊、噴火龍、水/飛行」（挑了寶可夢的寫名字，只選屬性的寫屬性）
function savedText(q) {
  const kv = qKv(q), mems = (kv.p || '').split(',').filter(Boolean)
    .map(s => s[0] === '@' ? MON[s.slice(1)]?.zh : s.split('.').map(id => T[id]?.zh).filter(Boolean).join('/')).filter(Boolean);
  return `${FMT_ZH[kv.f === 'd' ? 'd' : 's']}・${mems.join('、') || '（空）'}`;
}
function renderSaved() {
  const list = savedTeams();
  $('#tSavedBox').hidden = !list.length;
  $('#tSavedSum').textContent = `已記憶 ${list.length} 隊（點開載入或刪除）`;
  $('#tSavedList').innerHTML = list.map((x, n) => `<div class="x-line"><b>${escHTML(x.name)}</b><span class="meta">${savedText(x.q)}</span>`
    + `<button class="mini" data-load="${n}">載入</button><button class="mini" data-del="${n}">刪除</button></div>`).join('');
}
const savedMsg = text => { $('#tSaveMsg').textContent = text; clearTimeout(savedMsg.t); savedMsg.t = setTimeout(() => { $('#tSaveMsg').textContent = ''; }, 2500); };
// 記住這隊：名稱沒填用隊員名（slotName），同名的覆蓋原本那筆（內容不同時先確認）
$('#tSave').addEventListener('click', () => {
  const names = team.slots.map((s, i) => s.length ? slotName(i) : '').filter(Boolean);
  if (!names.length) { savedMsg('隊伍是空的，先選隊員'); return; }
  const name = $('#tSaveName').value.trim() || names.join('・'), list = savedTeams(), n = list.findIndex(x => x.name === name), q = teamQuery().join('&');
  if (n >= 0 && list[n].q !== q && !confirm(`已經有記憶的隊伍「${name}」（${savedText(list[n].q)}），要用目前的隊伍覆蓋嗎？`)) return;
  if (n >= 0) list[n].q = q; else list.unshift({ name, q });
  if (!putSaved(list)) { savedMsg('瀏覽器不允許儲存（無痕模式或封鎖了網站資料）'); return; }
  $('#tSaveName').value = name;
  renderSaved();
  savedMsg(n >= 0 ? `已更新「${name}」` : `已記住「${name}」`);
});
// 載入：換掉目前的 6 隻、配招和單打／雙打（各分頁一起重畫），名稱帶進名稱欄，改完再按「記住這隊」就是更新這筆；刪除先確認
$('#tSavedList').addEventListener('click', e => {
  const b = e.target.closest('[data-load], [data-del]');
  if (!b) return;
  const list = savedTeams(), n = +(b.dataset.load ?? b.dataset.del), x = list[n];
  if (!x) return;
  if (b.dataset.load != null) {
    loadTeam(qKv(x.q));
    team.cur = 0;
    $('#tSaveName').value = x.name;
    renderTeam(); renderBring(); renderBattle(); renderCalc();
    savedMsg(`已載入「${x.name}」`);
  } else if (confirm(`刪除記憶的隊伍「${x.name}」？`)) {
    list.splice(n, 1);
    putSaved(list);
    renderSaved();
  }
});
renderSaved();
