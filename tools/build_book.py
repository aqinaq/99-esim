"""book/pages/pNN.md -> book/book.md (біріктірілген толық мәтін) + tools/parsed.json (аралық деректер)."""
import json, re, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGES = sorted((ROOT / "book/pages").glob("p*.md"))

KEEP_HYPHEN = {"Уайым-"}  # бет соңындағы нағыз дефис

body_lines, notes, page_of_line = [], {}, []
for f in PAGES:
    text = f.read_text(encoding="utf-8").strip()
    m = re.search(r"<!--\s*page\s+(\d+)", text)
    pno = int(m.group(1)) if m else None
    lines = [l.rstrip() for l in text.splitlines()]
    blines = []
    for l in lines:
        fm = re.match(r"^\[\^(\d+)\]:\s*(.*)", l)
        if fm:
            k = fm.group(1)
            if k in notes and notes[k] != fm.group(2):
                print("WARN duplicate footnote", k, f.name)
            notes[k] = fm.group(2)
        elif l.startswith("<!--"):
            continue
        else:
            blines.append(l)
    while blines and not blines[-1].strip():
        blines.pop()
    while blines and not blines[0].strip():
        blines.pop(0)
    if not blines:
        continue
    # бет арасында үзілген сөйлемді жалғау
    if body_lines and blines:
        prev, first = body_lines[-1], blines[0]
        cont = (prev.strip() and not prev.startswith(("|", "#")) and not re.search(r"[.!?:»)]\s*(\[\^\d+\])?$", prev)
                and first.strip() and not first.startswith(("#", "|")) and not re.match(r"^\d+\.\s", first))
        if cont:
            word = prev.split()[-1]
            if prev.endswith("-") and word not in KEEP_HYPHEN:
                body_lines[-1] = prev[:-1] + first
            else:
                body_lines[-1] = prev + ("" if prev.endswith("-") else " ") + first
            blines = blines[1:]
    for l in blines:
        body_lines.append(l)
        page_of_line.append(pno)
    body_lines.append("")
    page_of_line.append(pno)

# Толық кітап
md = "\n".join(body_lines)
md = re.sub(r"\n{3,}", "\n\n", md).strip() + "\n\n---\n\n" + "\n".join(
    f"[^{k}]: {v}" for k, v in sorted(notes.items(), key=lambda kv: int(kv[0]))) + "\n"
(ROOT / "book/book.md").write_text(md, encoding="utf-8")

# Кесте
table = []
for l in body_lines:
    m = re.match(r"^\|\s*(\d+)\s*\|\s*(.*?)\s*\|\s*(.*?)\s*\|\s*(.*?)\s*\|$", l)
    if m:
        table.append({"no": int(m.group(1)), "ar": m.group(2), "tr": m.group(3), "meaning": m.group(4)})

# Қасиеттер бөлімі
sections, cur, intro_parts, cur_intro = [], None, [], None
for l, p in zip(body_lines, page_of_line):
    h = re.match(r"^##\s+(\d+)\.\s*(.*)$", l)
    if h:
        cur = {"n": int(h.group(1)), "heading": h.group(2).strip(), "items": [], "pages": {p}}
        sections.append(cur)
        cur_intro = None
        continue
    h2 = re.match(r"^##\s+(.*)$", l)
    if h2:
        cur = None
        cur_intro = {"title": h2.group(1).strip(), "paras": []}
        intro_parts.append(cur_intro)
        continue
    if cur is not None:
        if not l.strip():
            continue
        cur["pages"].add(p)
        im = re.match(r"^(\d+)\.\s+(.*)$", l)
        if im:
            cur["items"].append(im.group(2).strip())
        elif cur["items"]:
            cur["items"][-1] += " " + l.strip()
        else:
            cur["items"].append(l.strip())
    elif cur_intro is not None and l.strip():
        cur_intro["paras"].append(l.strip())

for s in sections:
    s["pages"] = sorted(x for x in s["pages"] if x)

out = {"table": table, "sections": sections, "notes": notes, "intro": intro_parts}
(ROOT / "tools/parsed.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
print("table rows:", len(table), "sections:", len(sections), "notes:", len(notes), "intro:", [i["title"] for i in intro_parts])
print("section numbers missing:", sorted(set(range(1, 100)) - {s["n"] for s in sections}))
print("table numbers missing:", sorted(set(range(1, 100)) - {t["no"] for t in table}))
