# -*- coding: utf-8 -*-
"""
블로그 RSS → 시공사례 갤러리 자동 갱신
- 두 네이버 블로그(supermans8157, superman1187)의 RSS에서 새 글을 찾아
  대표 사진을 내려받고 assets/gallery-data.js 를 갱신한다.
- 카테고리별 최신 KEEP_PER_CAT 건만 유지. 자동 수집 이미지(auto/)는 미참조분 삭제.
- RSS에서 사라진 글(내린 글)은 갤러리에서도 뺀다(한 번에 3건 이하일 때만).
GitHub Actions 에서 매일 실행 (로컬 수동 실행도 가능: python scripts/update_gallery.py)
  --dry-run : 조회만 하고 파일 저장·삭제 없이 변경 예정 내용만 출력
"""
import json, re, os, sys, time, tempfile, urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta
from email.utils import parsedate_to_datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "assets", "gallery-data.js")
AUTO_DIR = os.path.join(ROOT, "assets", "gallery", "auto")
BLOGS = ["supermans8157", "superman1187"]
KEEP_PER_CAT = 10
KST = timezone(timedelta(hours=9))
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/128.0 Safari/537.36"

MAX_TEXT = 3 * 1024 * 1024   # RSS·HTML 상한 3MB
MAX_IMG = 4 * 1024 * 1024    # 사진 상한 4MB (지금까지 가장 큰 사진이 1MB 미만)
MAX_TITLE = 120
MAX_TAKEDOWN = 3             # 한 번에 내릴 수 있는 글 수 (초과하면 오탐으로 보고 보류)
MIN_FEED_ITEMS = 5           # 내린 글 판정에 필요한 RSS 최소 항목 수
DRY = "--dry-run" in sys.argv


def fetch(url, binary=False, max_bytes=MAX_TEXT):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=25) as r:
        d = r.read(max_bytes + 1)
    if len(d) > max_bytes:
        raise ValueError(f"응답이 상한({max_bytes}바이트)을 넘음: {url}")
    return d if binary else d.decode("utf-8", errors="replace")


def clean_title(t):
    t = re.sub(r"[\x00-\x1f\x7f-\x9f]", " ", t or "")
    t = t.replace("<", "").replace(">", "")
    t = re.sub(r"\s+", " ", t).strip()
    return t[:MAX_TITLE].strip()


def image_ext(data):
    if data[:3] == b"\xff\xd8\xff":
        return ".jpg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return ".png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return ".webp"
    return None


def classify(cat_name, title):
    s = f"{cat_name} {title}"
    if any(k in s for k in ("로봇", "로청", "로보락", "드리미", "나르왈", "직배수")): return "robot"
    if any(k in s for k in ("연마", "광택", "디딤석", "UV", "uv")): return "polish"
    if any(k in s for k in ("타공", "절단", "메꿈", "구멍", "아트월", "인덕션")): return "cutting"
    if any(k in s for k in ("깨짐", "크랙", "실금", "상판수리", "상판 수리", "금이", "금 간")): return "crack"
    if any(k in s for k in ("후드", "싱크볼", "수전")): return "hood_sink"
    return "reform"


def cover_image(blog_id, log_no):
    html = fetch(f"https://m.blog.naver.com/{blog_id}/{log_no}").replace("&amp;", "&")
    for u in re.findall(r'https://(?:mblogthumb-phinf|postfiles|blogfiles)\.pstatic\.net/[^"\'\s<>]+', html):
        p = u.split("?")[0]
        if p.lower().endswith(".gif") or "profileimage" in p.lower():
            continue
        return p + "?type=w800"
    return None


def parse_date_str(d):
    m = re.match(r"(\d{4})\. ?(\d{1,2})\. ?(\d{1,2})", d or "")
    if m:
        return datetime(int(m.group(1)), int(m.group(2)), int(m.group(3)), tzinfo=KST)
    return datetime.now(KST)  # "N시간 전" 등은 오늘로 간주


def load_existing():
    raw = open(DATA, encoding="utf-8").read()
    return json.loads(raw[raw.index("=") + 1:].rstrip().rstrip(";"))


def last_seg(u):
    return u.split("?")[0].rstrip("/").split("/")[-1]


def parse_ts(ts):
    """시간대 있는 datetime 으로. 실패하면 None."""
    try:
        dt = datetime.fromisoformat(ts)
    except Exception:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=KST)
    return dt


def main():
    gallery = load_existing()
    original_count = len(gallery)
    known = {last_seg(g["u"]) for g in gallery}
    for g in gallery:
        g.setdefault("ts", parse_date_str(g.get("d")).isoformat())

    if DRY:
        print("[dry-run] 사진 저장·파일 쓰기·삭제를 하지 않습니다.")
    else:
        os.makedirs(AUTO_DIR, exist_ok=True)

    added = 0
    new_files = []   # 이번 실행에서 새로 쓴 사진 (중단하면 되돌린다)
    feeds_ok = 0
    failed_blogs = []
    feed_info = {}  # blog -> (글 번호 집합, 내린 글 판정 경계 날짜)
    for blog in BLOGS:
        try:
            rss = fetch(f"https://rss.blog.naver.com/{blog}.xml")
            root = ET.fromstring(rss)
        except Exception as e:
            print(f"::warning::[{blog}] RSS 실패: {e}")
            failed_blogs.append(blog)
            continue
        feeds_ok += 1
        feed_nos, feed_dts = set(), []
        for item in root.iter("item"):
            link = (item.findtext("guid") or item.findtext("link") or "").split("?")[0].rstrip("/")
            log_no = link.split("/")[-1]
            if not re.fullmatch(r"[0-9]{1,20}", log_no):   # ASCII 숫자만 (파일명으로 쓰인다)
                continue
            feed_nos.add(log_no)
            title = clean_title(item.findtext("title"))
            cat_name = (item.findtext("category") or "").strip()
            pub = item.findtext("pubDate")
            try:
                dt = parsedate_to_datetime(pub).astimezone(KST)
                feed_dts.append(dt)
            except Exception:
                dt = datetime.now(KST)
            if log_no in known:
                # 기존 항목의 상대 날짜("N시간 전")를 확정 날짜로 보정
                for g in gallery:
                    if last_seg(g["u"]) == log_no and not re.match(r"\d{4}\.", g.get("d", "")):
                        g["d"] = f"{dt.year}. {dt.month}. {dt.day}."
                        g["ts"] = dt.isoformat()
                continue
            # 이미 분류별 상한을 채웠고 그 분류의 가장 오래된 항목보다 옛 글이면 받아도 곧 밀려나므로 건너뜀
            cat = classify(cat_name, title)
            same = [parse_ts(g["ts"]) for g in gallery if g["c"] == cat]
            same = [x for x in same if x]
            if len(same) >= KEEP_PER_CAT and dt <= min(same):
                continue
            try:
                img_url = cover_image(blog, log_no)
                if not img_url:
                    print(f"[{blog}] {log_no} 이미지 없음 — 건너뜀")
                    continue
                data = fetch(img_url, binary=True, max_bytes=MAX_IMG)
                if len(data) < 3000:
                    continue
                ext = image_ext(data)
                if not ext:
                    print(f"[{blog}] {log_no} 지원하지 않는 사진 형식 — 건너뜀")
                    continue
                fn = f"{log_no}{ext}"
                if not DRY:
                    with open(os.path.join(AUTO_DIR, fn), "wb") as f:
                        f.write(data)
                    new_files.append(fn)
            except Exception as e:
                print(f"::warning::[{blog}] {log_no} 수집 실패: {e}")
                continue
            gallery.append({
                "c": classify(cat_name, title),
                "t": title,
                "d": f"{dt.year}. {dt.month}. {dt.day}.",
                "u": f"https://blog.naver.com/{blog}/{log_no}",
                "img": f"assets/gallery/auto/{fn}",
                "ts": dt.isoformat(),
            })
            known.add(log_no)
            added += 1
            print(f"[{blog}] + {title[:40]}{'  (dry-run: 저장 안 함)' if DRY else ''}")
            time.sleep(0.4)
        if len(feed_nos) >= MIN_FEED_ITEMS and len(feed_dts) >= MIN_FEED_ITEMS:
            # 피드에 옛 글이 한두 건 끼어도 범위가 넓어지지 않게 세 번째로 오래된 날짜를 경계로 쓴다
            feed_info[blog] = (feed_nos, sorted(feed_dts)[2])

    if feeds_ok == 0:
        print("::error::두 블로그 RSS를 모두 읽지 못했습니다. 파일을 쓰지 않고 종료합니다.")
        sys.exit(1)

    # 내린 글 빼기 (RSS만으로 판단)
    takedown = []
    for blog, (feed_nos, oldest) in feed_info.items():
        prefix = f"https://blog.naver.com/{blog}/"
        for g in gallery:
            if not g["u"].startswith(prefix):
                continue
            if last_seg(g["u"]) in feed_nos:
                continue
            ts = parse_ts(g.get("ts"))
            if ts is None:
                continue
            if ts > oldest:
                takedown.append(g)
    if len(takedown) > MAX_TAKEDOWN:
        print(f"::warning::내린 글 후보가 {len(takedown)}건(>{MAX_TAKEDOWN})이라 오탐으로 보고 하나도 빼지 않습니다.")
        for g in takedown:
            print(f"  후보(보류): {g['t'][:40]} {g['u']}")
        takedown = []
    elif takedown:
        ids = {id(g) for g in takedown}
        gallery = [g for g in gallery if id(g) not in ids]
        for g in takedown:
            print(f"- 내린 글 제외: {g['t'][:40]} {g['u']}")

    if failed_blogs:
        print(f"::warning::일부 블로그 RSS를 읽지 못함: {', '.join(failed_blogs)}")

    # 카테고리별 최신 KEEP_PER_CAT 건 유지
    gallery.sort(key=lambda g: g["ts"], reverse=True)
    kept, count = [], {}
    for g in gallery:
        c = g["c"]
        count[c] = count.get(c, 0) + 1
        if count[c] <= KEEP_PER_CAT:
            kept.append(g)
        elif DRY:
            print(f"- 상한({KEEP_PER_CAT}건) 초과 제외: {g['t'][:40]}")

    # 급감 방지
    if original_count >= 20 and len(kept) < original_count / 2:
        print(f"::error::결과 {len(kept)}건이 기존 {original_count}건의 절반 미만입니다. 파일을 쓰지 않고 종료합니다.")
        for fn in new_files:
            try:
                os.remove(os.path.join(AUTO_DIR, fn))
            except OSError:
                pass
        sys.exit(1)

    # auto/ 폴더에서 더 이상 참조되지 않는 이미지 (목록을 먼저 쓰고 나서 지운다)
    used = {os.path.basename(g["img"]) for g in kept if "/auto/" in g["img"]}
    stale = [fn for fn in os.listdir(AUTO_DIR) if fn not in used] if os.path.isdir(AUTO_DIR) else []

    if DRY:
        for fn in stale:
            print(f"- 지워질 사진: {fn}")
        print(f"[dry-run] 신규 {added}건, 유지 {len(kept)}건, 정리 대상 사진 {len(stale)}건 (아무것도 쓰지 않음)")
        return

    out = "const GALLERY = " + json.dumps(kept, ensure_ascii=False, indent=0) + ";"
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(DATA), prefix=".gallery-data.", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(out)
        os.replace(tmp, DATA)
    except Exception:
        if os.path.exists(tmp):
            os.remove(tmp)
        raise
    for fn in stale:
        os.remove(os.path.join(AUTO_DIR, fn))
    print(f"완료: 신규 {added}건, 유지 {len(kept)}건, 이미지 정리 {len(stale)}건")


if __name__ == "__main__":
    main()
