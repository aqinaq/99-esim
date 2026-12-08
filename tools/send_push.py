"""Зікір хабарламаларын жібереді (GitHub Actions іске қосады).

Құпиялар:
  VAPID_PRIVATE_KEY — хабарлама кілтінің құпия бөлігі (PEM)
  PUSH_CONFIG       — сайттағы «Хабарламалар» бөлімінен көшірілген баптау жазбасы (JSON)

Режимдер:
  python tools/send_push.py schedule   # уақыты келген еске салғыштарды жібереді (әр 10 минут)
  python tools/send_push.py test       # бірден тексеру хабарламасын жібереді
"""
import json, os, sys, datetime as dt, pathlib

WINDOW_MIN = 45          # GitHub кестесі кешіксе де жіберілуі үшін
SENT = pathlib.Path("sent.json")
SUBJECT = "https://aqinaq.github.io/99-esim/"


def out(key, val):
    path = os.environ.get("GITHUB_OUTPUT")
    if path:
        with open(path, "a") as f:
            f.write(f"{key}={val}\n")


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "schedule"
    raw_cfg, key = os.environ.get("PUSH_CONFIG", "").strip(), os.environ.get("VAPID_PRIVATE_KEY", "").strip()
    if not raw_cfg or not key:
        print("Хабарлама бапталмаған (PUSH_CONFIG немесе VAPID_PRIVATE_KEY жоқ) — өткізіп жібереміз.")
        return
    cfg = json.loads(raw_cfg)
    pem = pathlib.Path("vapid.pem"); pem.write_text(key + "\n")

    from pywebpush import webpush, WebPushException

    def send(title, body, url="./#/fav", tag="zikr"):
        try:
            webpush(subscription_info=cfg["sub"],
                    data=json.dumps({"title": title, "body": body, "url": url, "tag": tag}, ensure_ascii=False),
                    vapid_private_key=str(pem), vapid_claims={"sub": SUBJECT}, ttl=3600)
            print("Жіберілді:", title)
            return True
        except WebPushException as e:
            print("Қате:", e, getattr(e.response, "status_code", ""))
            return False

    tz = dt.timezone(dt.timedelta(minutes=int(cfg.get("tzOffsetMin", 300))))
    now = dt.datetime.now(tz)
    today = now.date().isoformat()

    if mode == "test":
        send("99 есім", "Тексеру: GitHub-тан хабарлама келді. Зікір уақыты келгенде осылай еске салады.", tag="test")
        return

    sent = json.loads(SENT.read_text()) if SENT.exists() else {}
    if sent.get("day") != today:
        sent = {"day": today, "ids": []}
    changed = False
    for r in cfg.get("reminders", []):
        if r["id"] in sent["ids"]:
            continue
        if r.get("days") == "fri" and now.weekday() != 4:
            continue
        hh, mm = map(int, r["time"].split(":"))
        at = now.replace(hour=hh, minute=mm, second=0, microsecond=0)
        if at <= now < at + dt.timedelta(minutes=WINDOW_MIN):
            if send(r["title"], r["body"], r.get("url", "./#/fav"), r["id"]):
                sent["ids"].append(r["id"]); changed = True
    if changed:
        SENT.write_text(json.dumps(sent))
        out("sent", "1")
    print(f"{now:%Y-%m-%d %H:%M} — тексерілді, жаңа жіберілгені: {changed}")


if __name__ == "__main__":
    main()
