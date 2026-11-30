"""Import the local OCR workspace into a versioned HSK 2 study catalog."""
from pathlib import Path
import ast
import json
import re
import sys

source, target = map(Path, sys.argv[1:3])
recovery = ast.parse((source / "study.py").read_text(encoding="utf-8-sig"))
values = {
    node.targets[0].id: ast.literal_eval(node.value)
    for node in recovery.body
    if isinstance(node, ast.Assign) and isinstance(node.targets[0], ast.Name)
    and node.targets[0].id in {"lessons", "verified_dialogue"}
}
lessons = []
for index, (printed, chinese, arabic, grammar) in enumerate(values["lessons"]):
    next_page = values["lessons"][index + 1][0] if index < 14 else 141
    lessons.append(dict(id=index + 1, chinese=chinese, title=arabic, first=printed + 16,
                        last=next_page + 15, grammar=grammar.split(" · ")))
pages = []
glossary = {}
dialogue_headers = []
for number in range(1, 165):
    parsed = json.loads((source / f"rapid-{number:03}.json").read_text(encoding="utf8"))
    lines = [line["text"].strip() for line in parsed["lines"] if line["text"].strip()]
    pages.append(dict(number=number, confidence=parsed["confidence"], lines=lines))
    if 17 <= number <= 156:
        for match in {re.match(r"^课文\s*([1-4])\b", line) for line in lines} - {None}:
            dialogue_headers.append(dict(page=number, number=int(match.group(1))))
    if not 157 <= number <= 162:
        continue
    for i in range(len(lines)-2):
        term = lines[i].lstrip("★* ").replace(" ", "")
        reading, lesson = lines[i+1:i+3]
        if (re.fullmatch(r"[\u3400-\u9fff]{1,8}", term)
                and re.fullmatch(r"[A-Za-zÀ-žüÜ'’· -]+", reading)
                and re.fullmatch(r"(?:[1-9]|1[0-5])", lesson)
                and reading.lower() not in {"lesson", "pinyin"}):
            glossary.setdefault(term, dict(term=term, pinyin=reading, lesson=int(lesson), page=number))
verified = [
    dict(term="就", pinyin="jiù", ar="بالضبط؛ للتوكيد", en="exactly; precisely", pos="ظرف",
         example="你们就是她的学生吧？", examplePinyin="Nǐmen jiù shì tā de xuésheng ba?", exampleAr="أنتما طالبتاها، أليس كذلك؟"),
    dict(term="给", pinyin="gěi", ar="لـ؛ لتحديد متلقي الفعل", en="to; for", pos="حرف جر",
         example="一飞给我打电话了。", examplePinyin="Yīfēi gěi wǒ dǎ diànhuà le.", exampleAr="اتصلت بي ييفي."),
    dict(term="让", pinyin="ràng", ar="يطلب من؛ يسمح لـ", en="let; allow; ask someone to", pos="فعل",
         example="一飞让我来接你们。", examplePinyin="Yīfēi ràng wǒ lái jiē nǐmen.", exampleAr="طلبت مني ييفي أن آتي لاستقبالكما."),
    dict(term="接", pinyin="jiē", ar="يستقبل", en="meet; welcome; receive", pos="فعل",
         example="我来接你们。", examplePinyin="Wǒ lái jiē nǐmen.", exampleAr="أتيت لاستقبالكما.")
]
for word in verified:
    glossary[word["term"]] = {**word, "lesson": 1, "page": 18, "verified": True}
dialogue = [dict(speaker=who, text=zh, pinyin=py, ar=ar) for who,zh,py,ar in values["verified_dialogue"]]
target.parent.mkdir(parents=True, exist_ok=True)
target.write_text(json.dumps(dict(id="new-hsk-course-2-2026", title="New HSK Course 2",
    isbn="978-7-5213-6804-8", lessons=lessons, pages=pages,
    vocabulary=list(glossary.values()), textHeaders=dialogue_headers,
    dialogues=[dict(lesson=1,page=18,title="في المطار",lines=dialogue)]),
    ensure_ascii=False),encoding="utf8")
print(f"Pages {len(pages)}; lessons {len(lessons)}; glossary candidates {len(glossary)}; text headings {len(dialogue_headers)}")

