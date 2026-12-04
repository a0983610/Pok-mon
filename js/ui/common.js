// ---------- 畫面共用：選取元素、屬性色塊 ----------
const $ = s => document.querySelector(s);

// 依底色挑對比較高的字色
function lum(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
TYPES.forEach(t => {
  const L = lum(t.color);
  t.fg = 1.05 / (L + 0.05) >= (L + 0.05) / 0.06 ? '#ffffff' : '#1a1a1a';
});

const style = id => `--c:${T[id].color};--fg:${T[id].fg}`;
const chip = (id, sub = '') => `<span class="chip" style="${style(id)}">${T[id].zh}${sub ? `<small>${sub}</small>` : ''}</span>`;
const chips = ids => `<span class="duo">${ids.map(id => chip(id)).join('')}</span>`;
const MCLS = { 4: 'm4', 2: 'm2', 1: 'm1', 0.5: 'mh', 0.25: 'mq', 0.125: 'mq', 0: 'm0' };
const mtag = m => `<span class="mtag ${MCLS[m]}">${fmt(m)}</span>`;
// 長說明收合：卡片的「※」說明改成點開看（2026-11-19 使用者：「減少操作動作 更方便看各種資訊」）；
// 開合記在 noteFold（鍵＝k，重畫時保持；不存網址）
const noteFold = {};
const noteHTML = (k, body, summary = '說明（點開看）') => `<details class="b-more note-fold" data-nfold="${k}"${noteFold[k] ? ' open' : ''}><summary>${summary}</summary><p class="note">${body}</p></details>`;
document.addEventListener('toggle', e => { const k = e.target.dataset?.nfold; if (k) noteFold[k] = e.target.open; }, true);

// ---------- 分頁 ----------
const TABS = ['table', 'build', 'team', 'bring', 'battle', 'calc', 'sim', 'dex'];
let curTab = 'table';
// 分頁分兩層（2026-12-04 使用者：「查資料跟組隊建議＆模擬對戰混在一起很雜亂」）：上排選類別（查資料／組隊／對戰），
// 下排只列該類別的分頁；點類別回到該類別上次看的分頁（groupLast，不存網址），沒看過就第一頁
const groupLast = {};
function showTab(name) {
  curTab = name;
  const g = $(`#subTabs button[data-tab="${name}"]`).dataset.group;
  groupLast[g] = name;
  document.querySelectorAll('#tabGroups button').forEach(b => b.setAttribute('aria-selected', b.dataset.group === g));
  document.querySelectorAll('#subTabs button').forEach(b => { b.hidden = b.dataset.group !== g; b.setAttribute('aria-selected', b.dataset.tab === name); });
  TABS.forEach(n => { $('#p-' + n).hidden = n !== name; });
  // 出戰選角沿用隊伍分析的隊伍、對戰中與傷害計算的快選列出隊伍與對手、模擬對戰要看有沒有隊伍與對手，切過來時重畫；
  // 隊伍分析在別的分頁時不畫（renderTeam 記下 teamDirty），切過來才畫
  if (name === 'team' && teamDirty) renderTeam();
  if (name === 'bring') renderBring();
  if (name === 'battle') renderBattle();
  if (name === 'calc') renderCalc();
  if (name === 'sim') renderSim();
  if (name === 'dex') renderDex();
  saveState();
}
$('#tabGroups').addEventListener('click', e => {
  const b = e.target.closest('button[data-group]');
  if (b) showTab(groupLast[b.dataset.group] || $(`#subTabs button[data-group="${b.dataset.group}"]`).dataset.tab);
});
$('#subTabs').addEventListener('click', e => {
  const b = e.target.closest('button[data-tab]');
  if (b) showTab(b.dataset.tab);
});
