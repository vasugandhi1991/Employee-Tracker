"""Turns a downloaded copy of the database sheet into .data/sheet.json for local work.

In Google Sheets: File > Download > Microsoft Excel. Then: python -I scripts/snapshot.py path/to/file.xlsx
Values keep the form the Sheets API gives unformatted: dates are day numbers, percentages are fractions.
The output holds staff details. .data is ignored by git; keep it that way.
"""
import json, re, sys, zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

M = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
R = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"

def text(node):
    return "".join(t.text or "" for t in node.iter(M + "t"))

def column(ref):
    n = 0
    for c in re.match(r"[A-Z]+", ref)[0]:
        n = n * 26 + ord(c) - 64
    return n - 1

def value(cell, shared):
    kind, v = cell.get("t"), cell.find(M + "v")
    if kind == "inlineStr":
        return text(cell)
    if v is None or v.text is None:
        return ""
    if kind == "s":
        return shared[int(v.text)]
    if kind == "b":
        return v.text == "1"
    if kind in ("str", "e"):
        return v.text
    n = float(v.text)
    return int(n) if n.is_integer() else n

with zipfile.ZipFile(sys.argv[1]) as z:
    shared = [text(si) for si in ET.fromstring(z.read("xl/sharedStrings.xml"))] if "xl/sharedStrings.xml" in z.namelist() else []
    files = {r.get("Id"): r.get("Target") for r in ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))}
    tabs = {}
    for s in ET.fromstring(z.read("xl/workbook.xml")).iter(M + "sheet"):
        rows = []
        for row in ET.fromstring(z.read("xl/" + files[s.get(R)].removeprefix("/xl/"))).iter(M + "row"):
            cells = []
            for c in row.iter(M + "c"):
                i = column(c.get("r"))
                cells += [""] * (i + 1 - len(cells))
                cells[i] = value(c, shared)
            while cells and cells[-1] == "":
                cells.pop()
            at = int(row.get("r"))
            rows += [[] for _ in range(at - len(rows))]
            rows[at - 1] = cells
        while rows and not rows[-1]:
            rows.pop()
        tabs[s.get("name")] = rows

out = Path(__file__).resolve().parent.parent / ".data" / "sheet.json"
out.parent.mkdir(exist_ok=True)
out.write_text(json.dumps(tabs, ensure_ascii=False, indent=1), encoding="utf-8")
print(", ".join(f"{name}: {max(0, len(rows) - 1)}" for name, rows in tabs.items()))
