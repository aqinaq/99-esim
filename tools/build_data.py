"""tools/parsed.json -> data/names.json (сайт деректері)."""
import json, re, pathlib, html, unicodedata

ROOT = pathlib.Path(__file__).resolve().parent.parent
P = json.loads((ROOT / "tools/parsed.json").read_text(encoding="utf-8"))

# --- Арабша жазу: стандарт (тексерілген) нұсқа, кестедегі № бойынша ---
# Кітаптағы жазумен салыстырылады; айырмашылық болса төменде шығарылады.
AR = {
 1:"اَلْعَدْلُ", 2:"اَلْعَزِيزُ", 3:"اَلْعَظِيمُ", 4:"اَللّٰهُ", 5:"اَلْعَلِيمُ", 6:"اَلْعَلِيُّ", 7:"اَلْعَفُوُّ",
 8:"اَلْآخِرُ", 9:"اَلْأَوَّلُ", 10:"اَلْبَاعِثُ", 11:"اَلْبَدِيعُ", 12:"اَلْبَاقِي", 13:"اَلْبَارِئُ", 14:"اَلْبَرُّ",
 15:"اَلْبَاسِطُ", 16:"اَلْبَصِيرُ", 17:"اَلْبَاطِنُ", 18:"اَلْغَنِيُّ", 19:"اَلْغَفُورُ", 20:"اَلْغَفَّارُ", 21:"اَلضَّارُّ",
 22:"اَلْجَبَّارُ", 23:"اَلْجَلِيلُ", 24:"اَلْجَامِعُ", 25:"اَلظَّاهِرُ", 26:"ذُو الْجَلَالِ وَالْإِكْرَامِ", 27:"اَلْكَبِيرُ",
 28:"اَلْكَرِيمُ", 29:"اَلْقَابِضُ", 30:"اَلْقَادِرُ", 31:"اَلْقَيُّومُ", 32:"اَلْقَوِيُّ", 33:"اَلْقَهَّارُ", 34:"اَلْقُدُّوسُ",
 35:"اَللَّطِيفُ", 36:"اَلْمَجِيدُ", 37:"اَلْمَاجِدُ", 38:"اَلْمَلِكُ", 39:"مَالِكُ الْمُلْكِ", 40:"اَلْمَانِعُ", 41:"اَلْمَتِينُ",
 42:"اَلْمُؤَخِّرُ", 43:"اَلْمُبْدِئُ", 44:"اَلْمُعِيدُ", 45:"اَلْمُغْنِي", 46:"اَلْمُعِزُّ", 47:"اَلْمُجِيبُ", 48:"اَلْمُذِلُّ",
 49:"اَلْمُقَدِّمُ", 50:"اَلْمُقِيتُ", 51:"اَلْمُؤْمِنُ", 52:"اَلْمُمِيتُ", 53:"اَلْمُقْتَدِرُ", 54:"اَلْمُقْسِطُ", 55:"اَلْمُنْتَقِمُ",
 56:"اَلْمُصَوِّرُ", 57:"اَلْمُتَكَبِّرُ", 58:"اَلْمُتَعَالِي", 59:"اَلْمُحْيِي", 60:"اَلْمُحْصِي", 61:"اَلْمُهَيْمِنُ", 62:"اَلنَّافِعُ",
 63:"اَلنُّورُ", 64:"اَلرَّزَّاقُ", 65:"اَلرَّقِيبُ", 66:"اَلرَّؤُوفُ", 67:"اَلرَّحْمَنُ", 68:"اَلرَّحِيمُ", 69:"اَلرَّافِعُ",
 70:"اَلرَّشِيدُ", 71:"اَلصَّبُورُ", 72:"اَلصَّمَدُ", 73:"اَلسَّلَامُ", 74:"اَلسَّمِيعُ", 75:"اَلتَّوَّابُ",
 76:"اَلْوَالِي",   # кітапта қателесіп اَلْوَلِيُّ басылған (№81-мен орны ауысқан)
 77:"اَلْوَاحِدُ", 78:"اَلْوَدُودُ", 79:"اَلْوَاجِدُ", 80:"اَلْوَكِيلُ",
 81:"اَلْوَلِيُّ",   # кітапта اَلْوَالِي басылған
 82:"اَلْوَارِثُ", 83:"اَلْوَاسِعُ", 84:"اَلْوَهَّابُ", 85:"اَلْفَتَّاحُ", 86:"اَلْخَبِيرُ", 87:"اَلْحَيُّ", 88:"اَلْحَكَمُ",
 89:"اَلْحَكِيمُ", 90:"اَلْحَقُّ", 91:"اَلْخَالِقُ", 92:"اَلْحَلِيمُ", 93:"اَلْحَمِيدُ", 94:"اَلْحَسِيبُ", 95:"اَلْخَافِضُ",
 96:"اَلْحَفِيظُ", 97:"اَلْهَادِي", 98:"اَلشَّكُورُ", 99:"اَلشَّهِيدُ",
}

# --- Латынша оқылуы (стандарт транслитерация), кестедегі № бойынша ---
ROM = {
 1:"Al-ʿAdl", 2:"Al-ʿAzīz", 3:"Al-ʿAẓīm", 4:"Allāh", 5:"Al-ʿAlīm", 6:"Al-ʿAliyy", 7:"Al-ʿAfuww", 8:"Al-Ākhir",
 9:"Al-Awwal", 10:"Al-Bāʿith", 11:"Al-Badīʿ", 12:"Al-Bāqī", 13:"Al-Bāriʾ", 14:"Al-Barr", 15:"Al-Bāsiṭ", 16:"Al-Baṣīr",
 17:"Al-Bāṭin", 18:"Al-Ghaniyy", 19:"Al-Ghafūr", 20:"Al-Ghaffār", 21:"Aḍ-Ḍārr", 22:"Al-Jabbār", 23:"Al-Jalīl", 24:"Al-Jāmiʿ",
 25:"Aẓ-Ẓāhir", 26:"Dhul-Jalāli wal-Ikrām", 27:"Al-Kabīr", 28:"Al-Karīm", 29:"Al-Qābiḍ", 30:"Al-Qādir", 31:"Al-Qayyūm",
 32:"Al-Qawiyy", 33:"Al-Qahhār", 34:"Al-Quddūs", 35:"Al-Laṭīf", 36:"Al-Majīd", 37:"Al-Mājid", 38:"Al-Malik",
 39:"Mālik al-Mulk", 40:"Al-Māniʿ", 41:"Al-Matīn", 42:"Al-Muʾakhkhir", 43:"Al-Mubdiʾ", 44:"Al-Muʿīd", 45:"Al-Mughnī",
 46:"Al-Muʿizz", 47:"Al-Mujīb", 48:"Al-Mudhill", 49:"Al-Muqaddim", 50:"Al-Muqīt", 51:"Al-Muʾmin", 52:"Al-Mumīt",
 53:"Al-Muqtadir", 54:"Al-Muqsiṭ", 55:"Al-Muntaqim", 56:"Al-Muṣawwir", 57:"Al-Mutakabbir", 58:"Al-Mutaʿālī",
 59:"Al-Muḥyī", 60:"Al-Muḥṣī", 61:"Al-Muhaymin", 62:"An-Nāfiʿ", 63:"An-Nūr", 64:"Ar-Razzāq", 65:"Ar-Raqīb",
 66:"Ar-Raʾūf", 67:"Ar-Raḥmān", 68:"Ar-Raḥīm", 69:"Ar-Rāfiʿ", 70:"Ar-Rashīd", 71:"Aṣ-Ṣabūr", 72:"Aṣ-Ṣamad",
 73:"As-Salām", 74:"As-Samīʿ", 75:"At-Tawwāb", 76:"Al-Wālī", 77:"Al-Wāḥid", 78:"Al-Wadūd", 79:"Al-Wājid",
 80:"Al-Wakīl", 81:"Al-Waliyy", 82:"Al-Wārith", 83:"Al-Wāsiʿ", 84:"Al-Wahhāb", 85:"Al-Fattāḥ", 86:"Al-Khabīr",
 87:"Al-Ḥayy", 88:"Al-Ḥakam", 89:"Al-Ḥakīm", 90:"Al-Ḥaqq", 91:"Al-Khāliq", 92:"Al-Ḥalīm", 93:"Al-Ḥamīd",
 94:"Al-Ḥasīb", 95:"Al-Khāfiḍ", 96:"Al-Ḥafīẓ", 97:"Al-Hādī", 98:"Ash-Shakūr", 99:"Ash-Shahīd",
}
# Қаратпа түрі (зікірде айтылатыны): «Yā …»
ROM_SAY = {4: "Yā Allāh", 26: "Yā Dhal-Jalāli wal-Ikrām", 39: "Yā Mālikal-Mulk"}
def rom_say(no):
    if no in ROM_SAY: return ROM_SAY[no]
    return "Yā " + re.sub(r"^A[a-zḍṣṭẓ]{1,2}-", "", ROM[no])
assert len(ROM) == 99

AR_NOTE = {
 16: "Кітаптағы арабша жазу сканда анық оқылмайды; стандарт жазылуы берілді.",
 27: "Кітапта бұл есімнің арабша жазуы басылмай қалған; стандарт жазылуы берілді.",
 76: "Кітапта арабша жазуы №81 «Әл-Уәли» есімімен орын ауысып басылған; мағынасына сәйкес түзетілді.",
 81: "Кітапта арабша жазуы №76 «Әл-Уаали» есімімен орын ауысып басылған; мағынасына сәйкес түзетілді.",
}

def skeleton(s):  # харакатсыз араб қаңқасы (салыстыру үшін)
    s = re.sub(r"[ً-ٰٟـ]", "", s or "")
    return s.replace("ٱ", "ا").replace("أ", "ا").replace("آ", "ا").replace(" ", "")

for t in P["table"]:
    book = re.sub(r"\s*\[\?\]|<!--.*?-->", "", t["ar"]).strip()
    if skeleton(book) != skeleton(AR[t["no"]]):
        print(f"AR DIFF #{t['no']} {t['tr']}: book={book!r} std={AR[t['no']]}")

# --- Есімді сәйкестендіру ---
FOLD = str.maketrans("әғқңөұүһіыйэ", "агкноууhиииe")
def key(s):
    s = re.sub(r"\(.*?\)|«|»|есімінің қасиеті\.?", "", s).lower().strip(" .")
    s = s.replace("уү", "уу").translate(FOLD)
    s = re.sub(r"^(ал|ар|ас|аз|ад|ан|ат|аш|зул)-", "", s)
    return re.sub(r"[^a-zа-яh]", "", s)

tkeys = {}
for t in P["table"]:
    tkeys.setdefault(key(t["tr"]), []).append(t)
MANUAL = {37: 36, 38: 37, 17: 11}  # «Әл-Мәжид» (المجيد) және «Әл-Мажид» (الماجد) — кітаптағы ретпен
pairs = {}
for s in P["sections"]:
    if s["n"] in MANUAL:
        pairs[s["n"]] = next(t for t in P["table"] if t["no"] == MANUAL[s["n"]]); continue
    c = tkeys.get(key(s["heading"]), [])
    if len(c) == 1: pairs[s["n"]] = c[0]
    else: print("UNMATCHED section", s["n"], s["heading"], key(s["heading"]), [x["tr"] for x in c])
used = [p["no"] for p in pairs.values()]
assert len(set(used)) == len(used) == 99, "duplicate/missing match"

# --- Категориялар ---
CATS = [
 ("rizq",    "💰", "Ризық, береке, табыс", r"ризы|ризқ|берек|байы|бай бол|табыс|кедей|қарыз|сауда|кәсіп|жұмыс|несібе|мұқтаж|таршылы|дүние-мүлік|мал-мүлік|байлы|ақша|дүкен"),
 ("forgive", "🤲", "Кешірім, тәубе", r"кешір|күнә|тәубе|ғафу"),
 ("dua",     "✨", "Дұғаның қабыл болуы, тілек", r"қабыл бол|тілег|тілек|қалағаны орындал|мұрат|қажеті|хажат"),
 ("health",  "🌿", "Денсаулық, шипа", r"ауру|ауыр|шипа|дерт|сырқат|дәрі|денсаулы|сау бол|емде|ем бол"),
 ("protect", "🛡️", "Қорғаныс, қауіптен сақтану", r"қорға|жаулар|жауы[нмң ]|жауға|дұшпан|қауіп|зұлым|бәле|сиқыр|жын|пәле|апат|көз тию|ұры|залым|аман бол|аман-есен|қастандық"),
 ("heart",   "💚", "Жүрек тыныштығы, иман", r"жүрег|жүрек|иман|күдік|уайым|қайғы|тыныш|мұң|қорқыныш|үрей|сенім"),
 ("know",    "📖", "Білім, ақыл, даналық", r"білім|ғылым|ілім|ақыл|жатта|зерде|хикмет|даналы|кітап|шәкірт|сабақ|ұмыт"),
 ("family",  "👨‍👩‍👧", "Отбасы, бала, неке", r"бала|перзент|жұбай|ерлі-зайып|отбасы|үйлен|әйел|күйеу|жүкті|ұрпақ|ата-ана|неке"),
 ("honor",   "👑", "Абырой, құрмет, махаббат", r"абырой|құрмет|сүйіспен|сүйікті|махаббат|жақсы көр|беделі|мәртебе|қадірі|сыйла|мерей"),
 ("success", "🚀", "Істің сәттілігі, жол ашылу", r"сәтті|сәттілік|жеңіс|жетістік|жолы ашыл|ісі алға|істері|бастаған|мақсатына|кедергі|ісі оңға"),
 ("patience","🌊", "Сабыр, мінез", r"сабыр|ашу|мінез|ашуланшақ|нәпсі|тәкаппар|менмен|кекшіл"),
 ("hard",    "🔓", "Қиыншылықтан құтылу", r"қиыншылы|қиын жағдай|құтыл|тығырық|түрме|тұтқын|қамау|жала"),
 ("akhirah", "🌙", "Ақирет, жаннат, қабір", r"жаннат|ақирет|ақірет|қабір|тозақ|өлім|о дүние|қиямет"),
 ("worship", "🕌", "Ғибадат, зікір, рухани өсу", r"ғибадат|құлшылы|тақуа|рухани|хидаят|тура жол|ихлас"),
]
cat_re = [(c[0], re.compile(c[3], re.I)) for c in CATS]

# --- Уақыт категориялары: кітапта нақты уақыты көрсетілген зікірлер ---
TIME_CATS = [
 ("t_fajr",  "🌅", "Таңертең, таң намазы", r"таңғы\w*|таңертең\w*|таңерең\w*|таң намаз\w*|таң ата\w*|ұйқысынан тұр\w*"),
 ("t_salah", "🕌", "Намаздан бұрын / кейін", r"намаз\w*\s+(?:кейін|соң\w*|бұрын|алдында)|бесін\w*|сәжде\w*|рәкат"),
 ("t_juma",  "🕋", "Жұма күні", r"жұма\w*"),
 ("t_night", "🌙", "Кешке, түнде, ұйқы алдында", r"кешке|түн\w*|ұйықта\w*|ұйқыға\w*|жатар\w*"),
 ("t_wudu",  "💧", "Дәрет, ғұсылдан кейін", r"дәрет\w*|ғұсыл\w*"),
 ("t_fast",  "🍽️", "Ораза, ауызашар", r"ораза\w*|ауызашар\w*|ауыз аш\w*|айдың \d+"),
 ("t_start", "🚪", "Іс бастарда, сапарда", r"бастағанда|бастайтын|кірісер\w*|сапар\w*"),
]
time_re = [(c[0], re.compile(r"(?<!\w)(?:" + c[3] + ")", re.I)) for c in TIME_CATS]

# --- Санағыштар ---
NUM = r"(\d[\d\s]{0,6}\d|\d)"
CNT = re.compile(NUM + r"\s*(?:рет|рег\b|мәрте|мәртебе)|" + NUM + r"\s+(?=қайтала|оқ|айт|зікір)|саны\s*[–-]\s*" + NUM + r"|" + NUM + r"(?=\s+немесе\s+\d+\s*рет)", re.I)
note_re = re.compile(r"\[\^(\d+)\]")

def md_inline(s):
    s = html.escape(s, quote=False)
    s = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", s)
    s = re.sub(r"(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)", r"<i>\1</i>", s)
    return s

names = []
for s in P["sections"]:
    t = pairs[s["n"]]
    virtues, counters = [], {}
    for idx, item in enumerate(s["items"], 1):
        notes = [P["notes"][k].replace("[?]", "") for k in note_re.findall(item) if k in P["notes"]]
        text = note_re.sub("", item).replace("**", "").replace("[?]", "").strip()
        text = re.sub(r"\s+([.,;:!?])", r"\1", text)
        virtues.append({"text": text, "notes": notes})
        for m in CNT.finditer(text):
            n = int(re.sub(r"\s", "", next(g for g in m.groups() if g)))
            if n < 3: continue
            counters.setdefault(n, []).append(idx)
    tr = t["tr"].replace("уү", "уу").replace("Уү", "Уу")
    meaning = t["meaning"].strip()
    blob = " ".join([meaning] + [v["text"] for v in virtues]).lower()
    cats = [cid for cid, rx in cat_re if rx.search(blob)]
    # категорияның салмағы: мағынасында болса +5, әр қасиетте кездессе +1 (таныстырудағы ұсыныс үшін)
    cat_w = {}
    for cid, rx in cat_re:
        w = (5 if rx.search(meaning.lower()) else 0) + sum(1 for v in virtues if rx.search(v["text"].lower()))
        if w: cat_w[cid] = w
    times = []  # [{cat, item, phrase}]
    for idx, v in enumerate(virtues, 1):
        for cid, rx in time_re:
            m = rx.search(v["text"])
            if m: times.append({"cat": cid, "item": idx, "phrase": m.group(0)})
    for t_ in times:
        if t_["cat"] not in cats: cats.append(t_["cat"])
    clist = [{"target": n, "items": idxs, "label": ("Қасиет " + ", ".join(f"№{i}" for i in idxs) + " бойынша")}
             for n, idxs in sorted(counters.items())]
    if not clist:
        clist = [{"target": 33, "label": "Кітапта сан көрсетілмеген — еркін зікір", "free": True}]
    pages = s["pages"]
    names.append({
        "id": s["n"], "order": s["n"], "tableNo": t["no"],
        "tr": tr, "heading": re.sub(r"\s*есімінің қасиеті\.?$", "", s["heading"]).strip("«» "),
        "ar": AR[t["no"]], "arNote": AR_NOTE.get(t["no"]),
        # ʿ/ʾ белгілері көп қаріпте жоқ — оларды ‘ ’ тырнақшаларымен көрсетеміз
        "rom": ROM[t["no"]].replace("ʿ", "‘").replace("ʾ", "’"), "romSay": rom_say(t["no"]).replace("ʿ", "‘").replace("ʾ", "’"),
        "meaning": meaning.rstrip("."),
        "say": "Я, " + re.sub(r"^(Әл|Ал|Ар|Ас|Аз|Ад|Ән|Әт|Әш|Әс|Әр)-", "", re.sub(r"\s*\(.*?\)", "", tr)),
        "virtues": virtues, "counters": clist, "cats": cats, "catW": cat_w, "times": times,
        "pages": f"{pages[0]}–{pages[-1]}" if len(pages) > 1 and pages[0] != pages[-1] else str(pages[0]),
    })

# --- Кіріспе мәтіндер (жиырылып тұрады) ---
SKIP = {"МАЗМҰНЫ"}
intro = []
for part in P["intro"]:
    if part["title"] in SKIP: continue
    paras = [p for p in part["paras"] if not p.startswith("|")]
    if not paras: continue
    refs, out, in_ol = [], [], False
    for p in paras:
        for k in note_re.findall(p):
            if k not in refs: refs.append(k)
        p2 = note_re.sub(lambda m: f'<sup>{refs.index(m.group(1)) + 1}</sup>', md_inline(p))
        m = re.match(r"^(\d+)\.\s+(.*)", p2)
        if m:
            if not in_ol: out.append("<ol>"); in_ol = True
            out.append(f"<li>{m.group(2)}</li>")
        else:
            if in_ol: out.append("</ol>"); in_ol = False
            out.append(f"<p>{p2}</p>")
    if in_ol: out.append("</ol>")
    if refs:
        out.append('<ol class="notes">' + "".join(f"<li>{html.escape(P['notes'][k])}</li>" for k in refs if k in P["notes"]) + "</ol>")
    title = part["title"].rstrip(":")
    title = title[0] + title[1:].lower() if title.isupper() else title
    intro.append({"title": title, "html": "".join(out)})

data = {
 "book": {"title": "Алланың ұлы есімдерінің сырлары", "compiler": "Мадина Жумадиллаева", "city": "Алматы",
          "year": "2019", "pages": "68 бет", "isbn": "978-601-7926-04-5",
          "note": "Сайттағы есімдердің мағыналары, қасиеттері, зікір сандары және сілтемелер осы кітаптан сөзбе-сөз алынды. Арабша жазу стандарт жазылуымен тексерілді."},
 "categories": [{"id": c[0], "icon": c[1], "title": c[2]} for c in CATS]
             + [{"id": c[0], "icon": c[1], "title": c[2], "group": "time"} for c in TIME_CATS],
 "names": names, "intro": intro,
}
(ROOT / "data/names.json").write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
from collections import Counter
cc = Counter(c for n in names for c in n["cats"])
print("names:", len(names), "| counters:", sum(len(n["counters"]) for n in names),
      "| free:", sum(1 for n in names if n["counters"][0].get("free")), "| no-cat:", [n["tr"] for n in names if not n["cats"]])
print({c[2]: cc[c[0]] for c in CATS + TIME_CATS})

