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

// 스크롤 리빌 관찰자 (갤러리에서도 쓰므로 공용)
let io = null;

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
  const hd = document.getElementById("hd");
  addEventListener("scroll", () => hd.classList.toggle("solid", scrollY > 40), {passive: true});
  hd.classList.toggle("solid", scrollY > 40);
}

function initHero() {
  const heroSlides = [...document.querySelectorAll("#heroBg .slide")];
  const heroDots = [...document.querySelectorAll("#heroDots i")];
  let heroIdx = 0, heroTimer;
  function heroGo(n) {
    heroIdx = (n + heroSlides.length) % heroSlides.length;
    heroSlides.forEach((s, i) => s.classList.toggle("on", i === heroIdx));
    heroDots.forEach((d, i) => d.classList.toggle("on", i === heroIdx));
  }
  function heroAuto() { clearInterval(heroTimer); heroTimer = setInterval(() => heroGo(heroIdx + 1), 6000); }
  heroDots.forEach((d, i) => d.addEventListener("click", () => { heroGo(i); heroAuto(); }));
  heroAuto();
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

function initReveal() {
  const obs = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add("in"); obs.unobserve(e.target); }
  }), {threshold: .14});
  io = obs;
  document.querySelectorAll(".rv, .stagger").forEach(el => obs.observe(el));
}

function initCounters() {
  const cio = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    const el = e.target, end = +el.dataset.count, t0 = performance.now();
    const tick = t => {
      const p = Math.min((t - t0) / 1400, 1);
      el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3))) + "+";
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    cio.unobserve(el);
  }), {threshold: .6});
  document.querySelectorAll("[data-count]").forEach(el => cio.observe(el));
}

function initBand() {
  const bandBg = document.getElementById("bandBg");
  addEventListener("scroll", () => {
    const r = bandBg.parentElement.getBoundingClientRect();
    if (r.bottom > 0 && r.top < innerHeight)
      bandBg.style.transform = `translateY(${(r.top - innerHeight / 2) * 0.12}px)`;
  }, {passive: true});
}

function initBeforeAfter() {
  document.querySelectorAll("[data-ba]").forEach(w => {
    const after = w.querySelector(".ba-after"), bar = w.querySelector(".ba-bar"), knob = w.querySelector(".ba-knob");
    const bTag = w.querySelector(".ba-tag.b"), aTag = w.querySelector(".ba-tag.a");
    const set = pct => {
      pct = Math.max(2, Math.min(98, pct));
      after.style.clipPath = `inset(0 0 0 ${pct}%)`;
      bar.style.left = knob.style.left = pct + "%";
      const tp = Math.max(24, Math.min(76, pct));   // 라벨은 손잡이를 따라가되 화면 밖으로 안 나가게
      bTag.style.left = aTag.style.left = tp + "%";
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
  const PAGE = 9;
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
  Object.entries(CATS).forEach(([k, label]) => {
    const b = document.createElement("button");
    b.textContent = label; b.dataset.cat = k;
    if (k === cat) b.classList.add("on");
    b.addEventListener("click", () => {
      cat = k; shown = PAGE;
      tabs.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b));
      render();
    });
    tabs.appendChild(b);
  });
  const items = () => cat === "all" ? all : all.filter(g => g.c === cat);
  function render() {
    const list = items();
    grid.replaceChildren();
    list.slice(0, shown).forEach((g, i) => {
      const a = document.createElement("a");
      a.href = g.u; a.target = "_blank"; a.rel = "noopener";
      a.className = "rv"; a.style.transitionDelay = (i % 3) * 0.08 + "s";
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
      if (io) io.observe(a); else a.classList.add("in");
    });
    moreBtn.style.display = shown < list.length ? "" : "none";
  }
  moreBtn.addEventListener("click", () => { shown += PAGE; render(); });
  render();
}

run("kakao", initKakao);
run("quoteForm", initQuoteForm);
run("header", initHeader);
run("hero", initHero);
run("why", initWhy);
run("reveal", initReveal);
run("counters", initCounters);
run("band", initBand);
run("beforeAfter", initBeforeAfter);
run("gallery", initGallery);
