/* 슈퍼맨즈 홈페이지 스크립트 — 블록별로 격리해 한 곳이 죽어도 나머지가 돈다 */
"use strict";

/* ============ 설정 ============ */
const CONFIG = {
  // 카카오톡 채널/오픈채팅 URL (예: https://pf.kakao.com/_xxxxxx 또는 https://open.kakao.com/o/xxxx)
  KAKAO_URL: ""
};

const PHONE = "010-3834-8157";
const BLOG_URL = "https://blog.naver.com/supermans8157";
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
// "데스크톱 사이트 보기"를 켠 휴대폰도 잡는다 (터치가 주 입력인 기기)
const coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
const isMobile = isIOS || /Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && coarse);
function smsHref(body) {
  return (isIOS ? `sms:${PHONE}&body=` : `sms:${PHONE}?body=`) + encodeURIComponent(body);
}

function run(name, fn) {
  try { fn(); } catch (e) { console.error(name, e); }
}

/* ============ 1. 연락·견적 ============ */
function initKakao() {
  ["kakaoBtn", "kakaoFloat", "kakaoSticky"].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    if (CONFIG.KAKAO_URL) { el.href = CONFIG.KAKAO_URL; el.target = "_blank"; el.rel = "noopener"; }
    else if (isMobile) { el.href = smsHref("[견적문의] 사진과 함께 지역/작업내용을 보내주세요"); }
    else { el.href = "#quote"; }   // PC에는 문자 앱이 없으므로 견적 문구 만들기로 보낸다
  });
}

function initQuoteForm() {
  const qForm = document.getElementById("qForm");
  const result = document.getElementById("qResult");
  const msg = document.getElementById("qResultMsg");
  const text = document.getElementById("qResultText");
  const copyBtn = document.getElementById("qCopy");
  const openSms = document.getElementById("qOpenSms");
  const kakao = document.getElementById("qKakao");

  if (kakao && CONFIG.KAKAO_URL) {
    kakao.href = CONFIG.KAKAO_URL; kakao.target = "_blank"; kakao.rel = "noopener";
    kakao.hidden = false;
  }

  qForm.addEventListener("submit", e => {
    e.preventDefault();
    if (!qForm.reportValidity()) return;
    const v = n => qForm.elements[n].value.trim();
    const body = "[홈페이지 견적문의]\n성함: " + v("성함") + "\n지역: " + v("지역") +
      "\n작업: " + v("작업종류") + "\n내용: " + v("내용") +
      "\n(현장 사진을 이 문자에 첨부해 주세요)";
    text.value = body;
    result.hidden = false;
    if (isMobile) {
      msg.textContent = "문자 앱이 열립니다. 내용이 채워지지 않았으면 아래 문구를 복사해 붙여 넣어 주세요.";
      openSms.hidden = false;
      openSms.href = smsHref(body);
      location.href = smsHref(body);
    } else {
      msg.textContent = "PC에서는 문자를 보낼 수 없습니다. 아래 문구를 복사해 휴대폰 문자(" + PHONE + ")로 사진과 함께 보내 주세요.";
      openSms.hidden = true;
    }
  });

  let copyTimer;
  copyBtn.addEventListener("click", () => {
    const done = () => {
      copyBtn.textContent = "복사됨";
      clearTimeout(copyTimer);
      copyTimer = setTimeout(() => { copyBtn.textContent = "문구 복사"; }, 2000);
    };
    const manual = () => {   // 자동 복사가 막힌 브라우저: 문구를 선택해 두고 직접 복사하도록 알린다
      copyBtn.textContent = "문구를 길게 눌러 복사";
      clearTimeout(copyTimer);
      copyTimer = setTimeout(() => { copyBtn.textContent = "문구 복사"; }, 4000);
    };
    const fallback = () => {
      text.focus(); text.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch (err) { console.error("copy", err); }
      if (ok) done(); else manual();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text.value).then(done, fallback);
    } else {
      fallback();
    }
  });
}

/* ============ 2. 화면 효과 ============ */
function initHeader() {
  const hd = document.getElementById("hd"), on = () => {
    hd.classList.toggle("solid", scrollY > 40);
    document.body.classList.toggle("past", scrollY > innerHeight * .7);
  };
  addEventListener("scroll", on, {passive: true}); on();
}

/* 첫 화면 사진 슬라이드: 첫 장만 바로 받고, 다음 장은 차례가 오기 전에 받아 둔 뒤 넘긴다 */
function initHeroSlides() {
  const box = document.getElementById("heroSlides");
  if (!box) return;
  const imgs = [...box.querySelectorAll("img")], dots = box.querySelector(".man-d");
  if (imgs.length < 2) return;
  const marks = imgs.map((_, i) => {
    const d = document.createElement("i");
    if (!i) d.className = "on";
    if (dots) dots.appendChild(d);
    return d;
  });
  const GAP = 3000;
  let idx = 0, busy = false;
  const ready = im => {
    if (!im.getAttribute("src")) im.src = im.dataset.src;
    return im.decode ? im.decode() : new Promise((ok, no) => { im.onload = ok; im.onerror = no; });
  };
  const show = n => {
    idx = n;
    imgs.forEach((im, i) => im.classList.toggle("on", i === n));
    marks.forEach((d, i) => d.classList.toggle("on", i === n));
  };
  const step = () => {
    // 안 보이는 동안(다른 탭, 아래로 내려간 뒤)에는 넘기지 않는다
    if (busy || document.hidden || box.getBoundingClientRect().bottom < 0) return;
    const n = (idx + 1) % imgs.length;
    busy = true;
    ready(imgs[n]).then(() => show(n), () => { imgs.splice(n, 1); marks.splice(n, 1)[0].remove(); })
      .then(() => { busy = false; if (imgs.length > 1) ready(imgs[(idx + 1) % imgs.length]).catch(() => {}); });
  };
  const start = () => {
    ready(imgs[1]).catch(() => {});
    setInterval(step, GAP);
  };
  if (document.readyState === "complete") start(); else addEventListener("load", start, {once: true});
}

function initWhy() {
  const whyImgs = [...document.querySelectorAll("#whySlides img")];
  if (!whyImgs.length) return;
  let whyIdx = 0;
  setInterval(() => {
    whyIdx = (whyIdx + 1) % whyImgs.length;
    whyImgs.forEach((im, i) => im.classList.toggle("on", i === whyIdx));
  }, 4200);
}

function initBeforeAfter() {
  document.querySelectorAll("[data-ba]").forEach(w => {
    const after = w.querySelector(".ba-after"), bar = w.querySelector(".ba-bar"), knob = w.querySelector(".ba-knob");
    const set = pct => {
      pct = Math.max(2, Math.min(98, pct));
      after.style.clipPath = `inset(0 0 0 ${pct}%)`;
      bar.style.left = knob.style.left = pct + "%";
    };
    const move = x => {
      const r = w.getBoundingClientRect();
      set((x - r.left) / r.width * 100);
    };
    w.addEventListener("pointerdown", e => { try { w.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ } move(e.clientX); });
    w.addEventListener("pointermove", e => { if (e.buttons) move(e.clientX); });
    set(50);
  });
}

/* ============ 3. 갤러리 (맨 마지막) ============ */
function initGallery() {
  const CATS = {
    all: "전체", robot: "로봇청소기장", crack: "상판 깨짐·크랙", polish: "연마광택",
    hood_sink: "후드·싱크볼", reform: "싱크대 리폼", cutting: "타공·메꿈"
  };
  const PAGE = 8;
  const IMG_RE = /^assets\/gallery\/[\w\-\/]+\.(jpe?g|png|webp)$/i;
  const tabs = document.getElementById("tabs"), grid = document.getElementById("grid"), moreBtn = document.getElementById("moreBtn");

  const valid = g => g && typeof g === "object" &&
    typeof g.t === "string" &&
    typeof g.u === "string" && g.u.startsWith("https://blog.naver.com/") &&
    typeof g.img === "string" && IMG_RE.test(g.img);
  const all = (typeof GALLERY !== "undefined" && Array.isArray(GALLERY)) ? GALLERY.filter(valid) : [];

  if (all.length === 0) {
    tabs.style.display = "none";   // .tabs가 display:flex라 hidden 속성으로는 안 숨는다
    const p = document.createElement("p");
    p.textContent = "시공 사례는 블로그에서 볼 수 있습니다.";
    p.style.gridColumn = "1 / -1"; p.style.textAlign = "center"; p.style.color = "var(--sub)";
    grid.replaceChildren(p);
    moreBtn.href = BLOG_URL; moreBtn.target = "_blank"; moreBtn.rel = "noopener";
    moreBtn.textContent = "블로그에서 시공 사례 보기";
    moreBtn.style.display = "";
    moreBtn.onclick = null;
    return;
  }

  let cat = "all", shown = PAGE;
  const btns = {};
  Object.entries(CATS).forEach(([k, label]) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = label;
    b.setAttribute("aria-pressed", String(k === cat));
    b.addEventListener("click", () => {
      cat = k; shown = PAGE;
      tabs.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
      render();
    });
    tabs.appendChild(b); btns[k] = b;
  });
  // 수리 항목을 누르면 그 작업의 사례만 골라 보여 준다
  document.querySelectorAll(".svc [data-cat], .fx-s[data-cat]").forEach(a => a.addEventListener("click", e => {
    const b = btns[a.dataset.cat]; if (!b) return;
    e.preventDefault(); b.click();
    tabs.previousElementSibling.scrollIntoView({block: "start"});
  }));
  const items = () => cat === "all" ? all : all.filter(g => g.c === cat);
  function render() {
    const list = items();
    grid.replaceChildren();
    list.slice(0, shown).forEach(g => {
      const a = document.createElement("a");
      a.href = g.u; a.target = "_blank"; a.rel = "noopener";
      const im = document.createElement("div"); im.className = "im";
      const img = document.createElement("img");
      img.loading = "lazy"; img.src = g.img; img.alt = g.t;
      im.appendChild(img);
      const tx = document.createElement("div"); tx.className = "tx";
      const h4 = document.createElement("h4"); h4.textContent = g.t;
      const sp = document.createElement("span");
      sp.textContent = (CATS[g.c] || "") + " · " + (typeof g.d === "string" ? g.d : "");
      tx.append(h4, sp);
      a.append(im, tx);
      grid.appendChild(a);
    });
    moreBtn.style.display = shown < list.length ? "" : "none";
  }
  const more = () => { shown += PAGE; render(); };
  moreBtn.addEventListener("click", more);
  moreBtn.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); more(); } });
  render();
}

run("kakao", initKakao);
run("quoteForm", initQuoteForm);
run("header", initHeader);
run("heroSlides", initHeroSlides);
run("why", initWhy);
run("beforeAfter", initBeforeAfter);
run("gallery", initGallery);
