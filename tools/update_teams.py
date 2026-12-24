# 雙打實戰隊伍：從 Limitless 比賽平台的公開 API（docs.limitlesstcg.com/developer，不用金鑰，每 5 分鐘 50 次）抓目前規則（如 M-D）的比賽，
# 每隊 6 隻、配招、戰績整理成 index.html 旁邊的 teams-data.js，給隊伍分析雙打的「大家常用的組合」（js/ui/teamcore.js）用。
# 收哪些比賽：平台上最近 LIST_N 場 VGC 比賽裡，格式欄或名稱標了目前規則的（主辦常把格式欄留在舊規則或自訂，所以也看名稱），
# 不收特殊規則的（SPECIAL），取人數最多的 EVENT_N 場。目前規則＝API 規則清單最前面（最新）、又至少有 5 場的那個。
# 同一個人用同樣 6 隻打好幾場算一隊（戰績加總），免得常打的人把數字灌高。不存選手名字。
# 寶可夢、招式、道具、特性的 key 對照 mons-data.js，所以更新資料時先跑 update_mons.py 再跑這支。
# 用法：python tools/update_teams.py（約半分鐘）
import collections
import concurrent.futures
import datetime
import json
import os
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from update_mons import DEX_FIX, HEADERS, NATURES, alnum, dex_id, load_dex, sd_keys, section  # noqa: E402

API = 'https://play.limitlesstcg.com/api/'
LIST_N, EVENT_N = 500, 40
SPECIAL = re.compile(r'MONOTYPE|BAN\s?LIST|DRAFT|RANDOM|THEORY|NO MEGA|NO LEGEND|LITTLE CUP')
BEST_MIN, BEST_TOP = 3, 8  # 附完整配招的整隊：至少幾個人用過同樣 6 隻，或拿過前幾名
SETS_N = 4  # 每隻存幾種常見配招（道具都不一樣，同一隊不能帶重複的道具）


def get(path):
    for _ in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(API + path, headers=HEADERS), timeout=60) as r:
                return json.loads(r.read().decode('utf-8'))
        except urllib.error.HTTPError as e:
            if e.code != 429:
                raise
            m = re.search(r't=(\d+)', e.headers.get('RateLimit') or '')
            wait = int(m.group(1)) + 1 if m else 60
            print('超過 Limitless 的次數限制，等 %d 秒' % wait, flush=True)
            time.sleep(wait)
    raise SystemExit('Limitless 一直回超過次數限制，晚點再跑')


def reg_of(x, regs):
    # 比賽的規則：名稱有標的看名稱（M-D、MD、M/D、M D），沒標的看格式欄
    s = unicodedata.normalize('NFKC', x['name']).upper()
    for r in regs:
        if re.search(r'(?<![A-Z0-9])M\s?[-/ ]?\s?%s(?![A-Z0-9])' % r[2], s):
            return r
    return x['format']


def load_mons(root):
    with open(os.path.join(root, 'mons-data.js'), encoding='utf-8') as f:
        txt = f.read()
    keys = lambda name: {json.loads(l[:l.index(':')]): json.loads(l[l.index(':') + 1:].rstrip(',')) for l in section(txt, name)}
    return [json.loads(l.rstrip(',')) for l in section(txt, 'MONS_RAW')], {n: keys(n) for n in ('MOVES', 'LEARN_MOVES', 'ABILS', 'LEARN_ABILS', 'ITEMS')}


def main(root):
    rows, D = load_mons(root)
    dex, sid, fam = load_dex(), sd_keys(rows), {r[0]: r[5] or r[0] for r in rows}
    # 超級石（Showdown requiredItem）→ 超級進化型態
    stone = {}
    for r in rows:
        if r[5]:
            e = next((dex[c] for c in (DEX_FIX.get(r[0]), dex_id(r[0])) if c in dex), None)
            if e and e.get('requiredItem'):
                stone[alnum(e['requiredItem'])] = r[0]
    mv = {alnum(k): k for n in ('LEARN_MOVES', 'MOVES') for k in D[n]}
    ab = {alnum(k): k for n in ('LEARN_ABILS', 'ABILS') for k in D[n]}
    it = {alnum(k): k for k in D['ITEMS']}

    regs = [k for g in get('games') if g['id'] == 'VGC' for k in g['formats'] if re.fullmatch(r'M-[A-Z]', k)]
    lst = get('tournaments?game=VGC&limit=%d' % LIST_N)
    by = collections.defaultdict(list)
    for x in lst:
        if not SPECIAL.search(unicodedata.normalize('NFKC', x['name']).upper()):
            by[reg_of(x, regs)].append(x)
    reg = next((r for r in sorted(regs, reverse=True) if len(by[r]) >= 5), None)
    if not reg:
        raise SystemExit('最近 %d 場比賽找不到標了規則的' % LIST_N)
    ev = sorted(by[reg], key=lambda x: -x['players'])[:EVENT_N]
    print('規則 %s：%d 場，取人數最多的 %d 場（%d～%d 人）' % (reg, len(by[reg]), len(ev), ev[0]['players'], ev[-1]['players']), flush=True)
    with concurrent.futures.ThreadPoolExecutor(4) as ex:
        res = list(ex.map(lambda x: get('tournaments/%s/standings' % x['id']), ev))

    # 每隻 → 型態 key：帶超級石的是超級進化；道具亂填的（只填 X 之類）先記原型，最後照這隻大多數人的型態補
    miss, raw = collections.Counter(), []
    for n, st in enumerate(res):
        for s in st:
            dl, rec = s.get('decklist') or [], s.get('record') or {}
            if len(dl) != 6:
                continue
            mons = []
            for m in dl:
                item, nat = alnum(m.get('item') or ''), NATURES.get((m.get('nature') or '').strip().capitalize())
                key = stone.get(item) or sid.get(alnum(m['id'])) or sid.get(alnum(m['id']) + 'male')
                if not key:
                    miss[m['id']] += 1
                    break
                ms = [mv.get(alnum(a)) for a in m.get('attacks') or []]
                ok = (item in stone or item in it) and all(ms) and 1 <= len(ms) <= 4 and nat is not None and alnum(m.get('ability') or '') in ab
                mons.append([key, item in stone or item in it,
                             ('+'.join(sorted(ms)), '' if item in stone else it[item], '' if item in stone else ab[alnum(m['ability'])], '%d+%d' % nat if nat[0] else '') if ok else None])
            if len(mons) == 6 and len({fam[m[0]] for m in mons}) == 6:
                raw.append((mons, rec.get('wins') or 0, rec.get('losses') or 0, s.get('placing') or 0, n, s.get('player') or s.get('name')))
    if miss:
        print('名單裡對不上的寶可夢（那隊不收）：%s' % dict(miss.most_common(20)))
    form = collections.defaultdict(collections.Counter)
    for mons, *_ in raw:
        for key, known, _ in mons:
            if known:
                form[fam[key]][key] += 1
    team = collections.defaultdict(dict)  # 6 隻 → 選手 → [勝, 負]
    best, sets, use = {}, collections.defaultdict(collections.Counter), collections.Counter()
    for mons, w, l, place, n, who in raw:
        for m in mons:
            if not m[1] and form[fam[m[0]]]:
                m[0] = form[fam[m[0]]].most_common(1)[0][0]
        mons.sort(key=lambda m: m[0])
        six = tuple(m[0] for m in mons)
        t = team[six].setdefault(who, [0, 0])
        t[0] += w
        t[1] += l
        for key, _, st in mons:
            if st:
                sets[key][st] += 1
        if all(m[2] for m in mons):
            # 同樣 6 隻裡戰績最好的一隊當範例：先比勝敗差，再比名次
            sc = (w - l, -place)
            if place and (six not in best or sc > best[six][0]):
                best[six] = (sc, n, place, w, l, [m[2] for m in mons])
    for six, who in team.items():
        for k in six:
            use[k] += len(who)
    keys = [k for k, _ in use.most_common()]
    idx = {k: i for i, k in enumerate(keys)}
    order = sorted(team, key=lambda s: (-len(team[s]), -sum(w for w, _ in team[s].values()), s))
    pack = lambda k, st: '%s.%s.%s..%s' % st
    rows_js, best_js, used = [], [], set()
    for r, six in enumerate(order):
        who = team[six]
        rows_js.append('%s:%d:%d:%d' % ('.'.join(str(idx[k]) for k in six), len(who), sum(w for w, _ in who.values()), sum(l for _, l in who.values())))
        b = best.get(six)
        if b and (len(who) >= BEST_MIN or b[2] <= BEST_TOP):
            best_js.append([r, b[1], b[2], b[3], b[4], [pack(k, st) for k, st in zip(six, b[5])]])
            used.update(b[5])
    # 每隻的常見配招：招式＋道具＋特性＋性格都一樣的算同一種，依次數，道具不重複的取前 SETS_N 種（超級進化的道具固定，只會有一種）
    sets_js = {}
    for k in keys:
        out, seen, tot = [], set(), sum(sets[k].values())
        for st, c in sets[k].most_common():
            if st[1] not in seen and len(out) < SETS_N:
                seen.add(st[1])
                out.append('%s:%d' % (pack(k, st), max(1, round(c / tot * 100))))
                used.add(st)
        if out:
            sets_js[k] = ' '.join(out)
    new_m = sorted({m for st in used for m in st[0].split('+')} - set(D['MOVES']))
    new_a = sorted({st[2] for st in used if st[2]} - set(D['ABILS']))

    wins, losses = (sum(t[i] for who in team.values() for t in who.values()) for i in (0, 1))
    src = {'reg': reg, 'from': min(x['date'] for x in ev)[:10], 'to': max(x['date'] for x in ev)[:10], 'min': ev[-1]['players'],
           'teams': sum(len(w) for w in team.values()), 'win': round(wins / max(1, wins + losses) * 100, 1), 'date': datetime.date.today().isoformat()}
    dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(',', ':'))
    js = ('// 雙打實戰隊伍：%s 從 Limitless（play.limitlesstcg.com）的比賽名單擷取。這個檔由 tools/update_teams.py 產生，勿手改\n'
          '// 來源：reg 規則、from～to 比賽日期、min 收的比賽最少幾人、teams 隊數（同一個人用同樣 6 隻只算一隊）、win 全部隊伍的勝率%%（比較用）、date 擷取日期\n'
          'const TEAMS_SRC = %s;\n'
          '// 比賽：[Limitless 比賽 id, 名稱, 日期, 人數]\n'
          'const TEAM_EVENTS = [\n%s\n];\n'
          '// 寶可夢型態 key（帶超級石的是超級進化），依使用隊數由多到少；下面用索引\n'
          'const TEAM_KEYS = %s;\n'
          '// 隊伍組成：「6 隻的索引（. 分隔）:隊數:勝:負」以空白分隔，依隊數由多到少\n'
          'const TEAM_ROWS = "%s";\n'
          '// 整隊範例（%d 人以上用過、或拿過前 %d 名的組成，取戰績最好的那隊）：[TEAM_ROWS 第幾筆, TEAM_EVENTS 第幾場, 名次, 勝, 負, [6 隻的配招]]；\n'
          '//   配招同網址 ps 的格式「招式+招式+招式+招式.道具.特性.能力點數.↑能力+↓能力」（比賽名單沒有能力點數，空著；超級進化的道具特性固定，也空著）\n'
          'const TEAM_BEST = [\n%s\n];\n'
          '// 每隻最常見的配招（同上格式）:佔這隻幾 %%，道具不重複的前 %d 種，空白分隔\n'
          'const TEAM_SETS = {\n%s\n};\n'
          '// 上面配招用到、但 mons-data.js 的 MOVES／ABILS 沒有的（新規則剛開始，使用率統計還沒出來）：js/engine/core.js 從 LEARN_MOVES／LEARN_ABILS 補進去\n'
          'const TEAM_MOVES = %s;\n'
          'const TEAM_ABILS = %s;\n') % (
        src['date'], dump(src), '\n'.join(dump([x['id'], x['name'], x['date'][:10], x['players']]) + ',' for x in ev), dump(keys), ' '.join(rows_js),
        BEST_MIN, BEST_TOP, '\n'.join(dump(b) + ',' for b in best_js), SETS_N, '\n'.join('%s:%s,' % (dump(k), dump(v)) for k, v in sets_js.items()), dump(new_m), dump(new_a))
    path = os.path.join(root, 'teams-data.js')
    # 換行沿用既有的檔（Windows 上 git 取出來是 CRLF），還不存在就用 LF
    if os.path.exists(path):
        with open(path, encoding='utf-8', newline='') as f:
            if f.readline().endswith('\r\n'):
                js = js.replace('\n', '\r\n')
    with open(path, 'w', encoding='utf-8', newline='') as f:
        f.write(js)
    print('寫入 teams-data.js：%d 隊、%d 種組成、附配招的整隊 %d 種、%d 種型態，%d bytes' % (src['teams'], len(order), len(best_js), len(keys), len(js.encode())))
    print('%s～%s，全部隊伍勝率 %s%%；補進的招式 %s、特性 %s' % (src['from'], src['to'], src['win'], new_m, new_a))


if __name__ == '__main__':
    main(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
