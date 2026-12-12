"""星火数科资料导航。只读查询和一致性检查，build 仅更新 ai/index。仅用 Python 标准库。"""
import argparse
import json
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PRD = ROOT / "docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md"
REV = ROOT / "docs/星火数科_启动评审"
MAP = REV / "课程与工单映射.json"
TABLE = REV / "课程与工单对照.md"
CARDS = ROOT / "ai/card-names.txt"
INDEX = ROOT / "ai/index"
BOARD = ROOT / "ai/BOARD.md"


def read(path):
    return path.read_text(encoding="utf-8-sig")


def require(ok, message):
    if not ok:
        raise ValueError(message)


def table_rows(lines):
    for n, line in enumerate(lines, 1):
        if line.startswith("|") and line.endswith("|"):
            yield n, [item.strip() for item in re.split(r"(?<!\\)\|", line[1:-1])]


def parse_prd(lines):
    chapters, stories, tiers, tests = [], {}, {}, []
    for n, line in enumerate(lines, 1):
        found = re.match(r"^(#{2,3}) (\d+(?:\.\d+)*)\s+(.+)$", line)
        if found:
            _, code, title = found.groups()
            chapters.append({"id": "P" + code, "title": title, "start": n})
    for i, chapter in enumerate(chapters):
        # P2 includes all P2.x, and P2.2 includes its own subheading P2.2.1.
        chapter["end"] = next((x["start"] - 1 for x in chapters[i+1:]
                               if not x["id"].startswith(chapter["id"] + ".")), len(lines))
    for n, row in table_rows(lines):
        story = re.fullmatch(r"(\d{2})《(.+)》", row[0])
        tier = re.fullmatch(r"(.+剧情)，(\d+) 集", row[0])
        if story:
            num = int(story[1])
            require(num not in stories and len(row) == 5 and all(row), f"PRD L{n} 集数重复或内容缺失")
            stories[num] = dict(episode=story[2], parts=row[1].split("、"), scene=row[2],
                                activity=row[3], next_beat=row[4], prd_line=n)
        elif tier:
            nums = [int(s) for s in row[1].split("、")]
            require(len(nums) == int(tier[2]), f"PRD L{n} 规格数量不一致")
            for num in nums:
                require(num not in tiers, f"第 {num} 集有多个制作规格")
                tiers[num] = tier[1]
        elif re.fullmatch(r"R\d+", row[0]):
            tests.append(dict(id=row[0], question=row[1], review=row[2], prd_line=n))
    require(list(stories) == list(range(1, 25)) and stories.keys() == tiers.keys(), "检查 24 集与制作规格")
    require([r["id"] for r in tests] == [f"R{n}" for n in range(1, 24)], "核对 PRD 的 R1–R23")
    require({"P2.4", "P6.7", "P7", "P8", "P10"} <= {r["id"] for r in chapters}, "PRD 章节缺失")
    return chapters, stories, tiers, tests


def card_names():
    result = {}
    for name in read(CARDS).splitlines():
        match = re.fullmatch(r"\d+_([^/\\]+)_(建设保存|未发布草稿)\.md", name)
        require(match and match[1] not in result, f"卡名无效或重名 {name}")
        result[match[1]] = (match[2], name)
    return result


def role_cards(items, tests):
    """Read the board once. Keep working status and assignee names out of shared indexes."""
    leads, jobs = {}, []
    for n, row in table_rows(read(BOARD).splitlines()):
        if re.fullmatch(r"[LDSUA]1", row[0]):
            require(row[0] not in leads and len(row) == 3, f"任务板 L{n} 的分工重复或缺列")
            leads[row[0]] = row[1].split("、")
        match = re.fullmatch(r"\[([LDSUAQ]1) (.+)\]\(\.\./work/([a-z]+)/TASK\.md\)", row[0])
        if not match:
            continue
        role, title, folder = match.groups()
        require(len(row) == 6, f"任务板 L{n} 的岗位记录缺列")
        card = f"work/{folder}/TASK.md"
        branch = row[3].strip(chr(96))
        output = row[4].strip(chr(96))
        require(output == f"work/{folder}/review.md" and branch == f"prep/{folder}",
                f"{role} 分支或交付范围与任务卡不符")
        body = read(ROOT / card)
        require(body.startswith("# " + role + " ") and output in body, f"{role} 卡片的编号或交付位置不符")
        query = re.findall(r"tools/context\.py ([A-Z0-9. ]+)", body)
        ids = [k for q in query for k in q.split()]
        require(ids and set(ids) <= items, f"{role} 卡片查询缺失或引用了无效编号 {set(ids)-items}")
        jobs.append(dict(id=role, title=title, task=card, suggested_branch=branch,
                         output=output, handoff_to=row[5].split("、"), read_ids=ids))
    roles = {j["id"] for j in jobs}
    require(roles == {"L1", "D1", "S1", "U1", "A1", "Q1"} and len(jobs) == 6,
            "任务板需要六张不同的任务卡")
    for key in ("output", "suggested_branch"):
        require(len({j[key].casefold() for j in jobs}) == len(jobs), f"有岗位共用 {key}")
    reviews = [r["id"] for r in tests]
    require(set(leads) == roles - {"Q1"} and Counter(r for ids in leads.values() for r in ids) == Counter(reviews),
            "验收分工需为每项指定且只指定一名主笔")
    for job in jobs:
        role = job["id"]
        require(set(job["handoff_to"]) <= (roles - {role}) | {"整合人"},
                f"{role} 的交接对象无效")
        job["review_ids"] = reviews if role == "Q1" else leads[role]
    return jobs


def compile_index():
    mapping = json.loads(read(MAP))
    lessons = mapping["sessions"]
    modules = mapping["modules"]
    chapters, stories, tiers, tests = parse_prd(read(PRD).splitlines())
    sections = {s["section"]: s for m in modules for s in m["sections"]}
    require(len(modules) == 8 and len(sections) == sum(len(m["sections"]) for m in modules) == 43,
            "检查 8 个模块、43 节和节次唯一性")
    require([x["session"] for x in lessons] == list(stories), "日历与剧情集序不符")
    hours = Counter()
    for x in lessons:
        hours[x["format"]] += x["periods"]
    require(hours == {"理论": 38, "实验": 10}, f"学时与基线不符 {hours}")
    require({s for x in lessons for s in x["sections"]} == set(sections), "课次未覆盖每节或含有未知节次")

    tab = list(table_rows(read(TABLE).splitlines()))
    ticket_rows = {r[0]: r for _, r in tab if re.fullmatch(r"\d{2}", r[0]) and not r[1].isdigit()}
    calendar = {int(r[0]): r for _, r in tab if r[0].isdigit() and r[1].isdigit()}
    require(len(calendar) == 24 and list(ticket_rows) == [f"{i:02}" for i in range(1, 11)], "检查工单与课次表")
    episodes, tickets, points = [], [], []
    for x in lessons:
        n = x["session"]
        row = calendar[n]
        expected = x["tickets"] if n not in (20, 21, 22) else ["08B" if n == 22 else "08A"]
        require(stories[n]["parts"] == expected and row[3].split("、") == x["tickets"]
                and int(row[1]) == x["week"], f"第 {n} 集的工单或周次不一致")
        require({sections[s]["ticket"] for s in x["sections"]} == set(x["tickets"]),
                f"第 {n} 课的节次和工单不一致")
        episodes.append(dict(id=f"E{n:02}", **x, **stories[n], tier=tiers[n]))
    for code, row in ticket_rows.items():
        nums = [x["session"] for x in lessons if code in x["tickets"]]
        units = [s for s, section in sections.items() if section["ticket"] == code]
        ids = [k["id"] for s in units for k in sections[s]["points"]]
        require(nums == [int(v) for v in row[2].split("、")] and units == row[3].split("、")
                and len(ids) == int(row[4]), f"工单 {code} 在对照表和 JSON 中不一致")
        tickets.append(dict(id="T" + code, title=row[1], sessions=nums, sections=units, points=ids))

    cards = card_names()
    for unit, section in sections.items():
        sessions = [x["session"] for x in lessons if unit in x["sections"]]
        for point in section["points"]:
            state, name = cards.pop(point["name"], ("未匹配", None))
            points.append(dict(id=point["id"], name=point["name"], section=unit,
                               topic=section["title"], ticket=section["ticket"],
                               section_sessions=sessions, suggested_prerequisite=point["prerequisite"],
                               card_state=state, card_name=name))
    require(not cards, f"存在未映射卡名 {list(cards)[:3]}")
    require([x["id"] for x in points] == [f"K{n:03}" for n in range(1, 176)], "核对 K001–K175")
    result = {"episodes": episodes, "tickets": tickets, "knowledge": points,
              "reviews": tests, "prd": chapters}
    result["roles"] = role_cards({r["id"] for group in result.values() for r in group}, tests)
    return result


def check_links(local):
    """Local file links only. Skip other machines' drive paths unless requested."""
    checked, external = 0, 0
    docs = list(ROOT.glob("*.md"))
    for folder in ("docs", "archive", "ai", "work"):
        docs.extend((ROOT / folder).rglob("*.md"))
    for doc in docs:
        for n, line in enumerate(read(doc).splitlines(), 1):
            for ref in re.findall(r"\]\(([^)]+)\)", line):
                if ref.startswith(("http://", "https://", "#")):
                    continue
                target = ref.split("#")[0]
                if re.match(r"^[A-Za-z]:[/\\]", target):
                    external += 1
                    if not local:
                        continue
                path = (doc.parent / target).resolve()
                require(path.exists(), f"{doc.name} L{n} 链接失效 {target}")
                checked += 1
    return checked, external


def main():
    parser = argparse.ArgumentParser(description=__doc__, epilog="例：python -X utf8 tools/context.py E09 T04 K160 R4 P6.6")
    parser.add_argument("keys", nargs="*", help="按编号查询，或 check / build")
    parser.add_argument("--local", action="store_true", help="额外核对本机外部文件和 Obsidian 卡名")
    args = parser.parse_args()
    data = compile_index()
    lookup = {row["id"]: row for rows in data.values() for row in rows}
    require(len(lookup) == sum(map(len, data.values())), "索引编号重复")
    if args.keys and args.keys not in (["check"], ["build"]):
        for key in map(str.upper, args.keys):
            require(key in lookup, f"无此编号 {key}。例 D1、E09、T04、K160、R4、P6.6")
            item = lookup[key]
            if "task" in item:
                print(read(ROOT / item["task"]).strip())
                print("\n交给 " + "、".join(item["handoff_to"]) + "。分派状态见 ai/BOARD.md。")
                print("交叉复核" if key == "Q1" else "主笔验收项")
                for review in item["review_ids"]:
                    print(review, lookup[review]["question"])
            elif key.startswith("P"):
                lines = read(PRD).splitlines()
                print("\n".join(lines[item["start"]-1:item["end"]]))
            else:
                print(json.dumps(item, ensure_ascii=False, indent=2))
        return

    # Deterministic UTF-8 / LF output. No writes during lookup or check.
    require(INDEX.resolve().is_relative_to(ROOT) and not INDEX.is_symlink(), "索引目录越界")
    outputs = {}
    for name, rows in data.items():
        file = INDEX / (name + ".jsonl")
        require(not file.is_symlink(), f"索引不接受链接 {file.name}")
        outputs[file] = "".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) + "\n"
                               for r in rows).encode("utf-8")
    if args.keys == ["build"]:
        INDEX.mkdir(exist_ok=True)
        for path, content in outputs.items():
            if not path.exists() or path.read_bytes() != content:
                path.write_bytes(content)
    stale = [p.name for p, content in outputs.items() if not p.exists() or p.read_bytes() != content]
    require(not stale, f"派生索引缺失或过时 {stale}，由整合人执行 python -X utf8 tools/context.py build")
    checked, external = check_links(args.local)
    if args.local:
        folder = Path("D:/知识库/20-课程/数据库原理与应用/智慧课程建设")
        require(folder.is_dir(), "本机未找到 Obsidian 课程目录，请使用普通 check 进行便携核对")
        known = {p["name"] for p in data["knowledge"]}
        actual = {f.name for f in folder.glob("*.md") if f.is_file()
                  and (m := re.fullmatch(r"\d+_(.+)_(建设保存|未发布草稿)\.md", f.name)) and m[1] in known}
        require(actual == set(read(CARDS).splitlines()), "Obsidian 同名卡有变化，请核实 ai/card-names.txt")
    print("OK", " ".join(f"{name}={len(rows)}" for name, rows in data.items()))
    print("卡名状态", dict(Counter(p["card_state"] for p in data["knowledge"])))
    print(f"文件链接通过 {checked} 处，外部路径 {external} 处" + ("已核对" if args.local else "已跳过"))
    print("仅核对资料结构与索引，不代表课程、程序或课堂实测验收。")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, KeyError, IndexError, TypeError) as error:
        sys.exit(f"资料核对失败：{error}")
