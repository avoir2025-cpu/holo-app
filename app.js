const APP_VERSION = "4.5"; // 版本標記：查線上是否已更新用
// ── 外框（頂列、主區、頁尾、提示條）由這支檔案畫出，外殼 index.html 只負責載入 ──
document.body.insertAdjacentHTML("afterbegin", `
<header class="appbar">
  <div class="appbar-in">
    <button class="brand" type="button" onclick="viewHome()" aria-label="回到名單">
      <svg width="30" height="30" viewBox="0 0 180 180" aria-hidden="true"><defs><linearGradient id="hg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4F8B7A"/><stop offset="1" stop-color="#264C42"/></linearGradient></defs><rect width="180" height="180" rx="44" fill="url(#hg)"/><path d="M36 92 90 44l54 48" fill="none" stroke="#F5F3EC" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><g fill="#F5F3EC"><rect x="64" y="84" width="52" height="52" rx="13"/><circle cx="90" cy="44" r="13"/><circle cx="36" cy="92" r="13"/><circle cx="144" cy="92" r="13"/></g></svg>
      <span style="min-width:0;display:flex;flex-direction:column;line-height:1.25"><b>全息圖速查</b><span class="crumb" id="crumb">名單</span></span>
    </button>
    <span id="barAct"></span>
  </div>
</header>
<main id="app"><div class="skel"></div><div class="skel"></div></main>
<footer>
  <nav aria-label="頁尾">
    <button type="button" onclick="viewAbout()">關於與使用說明</button>
    <button type="button" onclick="viewAbout('privacy')">資料與隱私</button>
    <a href="https://line.me/R/ti/p/%40281jgtlb" target="_blank" rel="noopener">聯絡我們</a>
  </nav>
  <div class="by"><span>設計與開發</span><img class="logo" src="logo-cainergy.svg" alt="采能 Cainergy" width="74" height="22"></div>
  <div class="copy">© 2026 采能 Cainergy</div>
</footer>
<div class="toast" id="toast" role="status" aria-live="polite"></div>
`);
document.getElementById("boot")?.remove();
document.querySelector("footer").insertAdjacentHTML("beforeend", `<div class="ver">v${APP_VERSION}</div>`);

// ══ 設定（部署時填入）═════════════════════════════
const CFG = {
  LIFF_ID: "2011346323-gv1KiHt5",                             // LINE Developers → LIFF app ID
  API: "https://wgxfhmhuxuwltvlvukie.supabase.co/functions/v1/api", // Supabase Edge Function URL
  DEV: location.protocol === "file:" || location.hostname === "localhost" || location.hostname === "127.0.0.1", // 本機開發：假資料
};
// ═══════════════════════════════════════════════

const $ = (s) => document.querySelector(s);
const app = $("#app");
let idToken = null;
const CATS = ["本人", "潛客", "客戶", "夥伴", "朋友", "家人"];
let curCat = "";   // 首頁分類篩選
let allPeople = [];

async function api(path, opt = {}) {
  if (CFG.DEV) return devApi(path, opt);
  const res = await fetch(CFG.API + path, {
    ...opt,
    headers: { Authorization: "Bearer " + idToken, "Content-Type": "application/json", ...(opt.headers || {}) },
  });
  if (res.status === 401) { liff.login(); throw new Error("登入逾時，正在重新登入…"); }
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || res.status);
  return data;
}

// ── 共用 ────────────────────────────────────────
function esc(s){return String(s??"").replace(/[&<>"']/g,(c)=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function toast(msg){const t=$("#toast");t.textContent=msg;t.classList.add("show");clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove("show"),2600)}
function setBar(crumb, actHtml=""){ $("#crumb").textContent=crumb; $("#barAct").innerHTML=actHtml; }
function top0(){ window.scrollTo({top:0}); }
const ICON = {
  search:`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`,
  plus:`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>`,
  back:`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>`,
  chev:`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>`,
  yes:`<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5 10 17 19 7"/></svg>`,
  no:`<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>`,
};
const backBtn = (fn, label="返回") => `<button class="iconbtn" type="button" onclick="${fn}" aria-label="${label}">${ICON.back}</button>`;
const chips = (arr, cls) => `<div class="chips">${(arr||[]).map((x) => `<span class="chip ${cls}">${cls==="like"?ICON.yes:cls==="hate"?ICON.no:""}${esc(x)}</span>`).join("")}</div>`;

// ── 名單首頁 ─────────────────────────────────────
async function viewHome(q = "") {
  setBar("名單", `<button class="btn sm" type="button" onclick="viewAdd()">${ICON.plus}建檔</button>`);
  app.innerHTML = `
    <search>
      <div class="search">${ICON.search}<label for="q" class="sr" hidden>搜尋名字</label>
        <input id="q" type="search" placeholder="搜尋名字" value="${esc(q)}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search"></div>
      <div class="filter" role="group" aria-label="分類篩選">${["", ...CATS].map((c) =>
        `<button type="button" aria-pressed="${c === curCat}" onclick="setCat('${c}')">${c || "全部"}</button>`).join("")}</div>
    </search>
    <div class="card mist" style="margin-top:14px">
      <h2>快速排盤 <small>不會存進名單</small></h2>
      <form class="row-form" onsubmit="event.preventDefault();quickAnalyze()" style="display:flex;gap:8px">
        <label for="qbd" hidden>生日（國曆）</label>
        <input id="qbd" name="birthday" type="date" required aria-describedby="qbd_h" style="flex:1;background:var(--sheet)">
        <button class="btn" type="submit">排盤</button>
      </form>
      <p class="muted" id="qbd_h" style="margin-top:8px">請輸入實際出生的國曆生日；只知道農曆的，先換成國曆</p>
    </div>
    <div class="listhead"><h2>我的名單</h2><span class="muted" id="count"></span></div>
    <div id="list"><div class="skel"></div><div class="skel"></div></div>`;
  $("#q").oninput = deb(() => loadList($("#q").value), 250);
  top0();
  loadList(q);
}
function setCat(c) {
  curCat = c;
  document.querySelectorAll(".filter button").forEach((b) => b.setAttribute("aria-pressed", String((b.textContent === "全部" ? "" : b.textContent) === c)));
  renderList();
}
function renderList() {
  const people = curCat ? allPeople.filter((p) => (p.tags || []).includes(curCat)) : allPeople;
  $("#count").textContent = people.length ? `${people.length} 位` : "";
  $("#list").innerHTML = people.length
    ? `<ul class="people">${people.map((p) => `<li><button class="person" type="button" onclick="viewPerson('${p.id}')">
        <span class="seal${p.main_n ? "" : " empty"}" aria-hidden="true">${p.main_n || "–"}</span>
        <span class="who"><b>${esc(p.name)}</b>
          <div>${p.doctrine ? `${esc(p.doctrine)}・` : ""}${esc(p.birthday)}</div></span>
        ${(p.tags || []).filter((t) => CATS.includes(t)).slice(0, 1).map((t) => `<span class="chip tag">${esc(t)}</span>`).join("")}
        <span class="go">${ICON.chev}</span></button></li>`).join("")}</ul>`
    : `<div class="empty"><span class="seal empty" aria-hidden="true">–</span>
        ${curCat ? `「${esc(curCat)}」分類還沒有人。` : `名單還是空的。<br>按右上角「建檔」加入第一位，<br>或先看看<a href="#" onclick="event.preventDefault();viewAbout()">使用說明</a>。`}</div>`;
}
async function loadList(q) {
  try {
    const { people } = await api("/people" + (q ? "?q=" + encodeURIComponent(q) : ""));
    allPeople = people;
    renderList();
  } catch (e) { $("#list").innerHTML = `<div class="err" role="alert">${esc(e.message)}</div>`; }
}

// ── 建檔／編輯 ───────────────────────────────────
function personForm(id, p, submitLabel) {
  return `<form class="card" onsubmit="event.preventDefault();${id}" novalidate>
      <div class="field"><label for="f_name">姓名</label>
        <input id="f_name" name="name" required autocomplete="off" enterkeyhint="next" value="${esc(p?.name || "")}"></div>
      <div class="field"><label for="f_bd">生日（國曆）</label>
        <input id="f_bd" name="birthday" type="date" required aria-describedby="f_bd_h" value="${esc(p?.birthday || "")}">
        <span class="muted" id="f_bd_h">請輸入實際出生的國曆生日；只知道農曆的，先換成國曆</span></div>
      ${p ? "" : `<div class="field"><label for="f_cat">分類</label>
        <select id="f_cat" name="cat"><option value="">未分類</option>${CATS.map((c) => `<option>${c}</option>`).join("")}</select></div>`}
      <button class="btn" type="submit" style="width:100%">${submitLabel}</button>
      <div id="msg" role="alert"></div></form>`;
}
function checkForm() {
  const name = $("#f_name").value.trim(), bd = $("#f_bd").value;
  if (!name) { $("#msg").innerHTML = `<div class="err">請填姓名。</div>`; $("#f_name").focus(); return null; }
  if (!bd) { $("#msg").innerHTML = `<div class="err">請選生日。</div>`; $("#f_bd").focus(); return null; }
  return { name, birthday: bd };
}
function viewAdd() {
  setBar("建檔", backBtn("viewHome()"));
  app.innerHTML = `<h1 style="font-size:1.3rem;margin:4px 2px 14px">新增一位</h1>${personForm("doAdd()", null, "儲存並排盤")}`;
  top0();
}
async function doAdd() {
  const v = checkForm(); if (!v) return;
  const btn = app.querySelector("button[type=submit]"); btn.disabled = true;
  try {
    const c = $("#f_cat").value;
    const { person } = await api("/people", { method: "POST", body: JSON.stringify({ ...v, tags: c ? [c] : [] }) });
    viewPerson(person.id);
  } catch (e) { $("#msg").innerHTML = `<div class="err">${esc(e.message)}</div>`; btn.disabled = false; }
}
function viewEdit() {
  const p = window.curPerson; if (!p) return;
  setBar("編輯", backBtn(`viewPerson('${p.id}')`));
  app.innerHTML = `<h1 style="font-size:1.3rem;margin:4px 2px 14px">編輯 ${esc(p.name)}</h1>${personForm(`doSaveEdit('${p.id}')`, p, "儲存並重新排盤")}`;
  top0();
}
async function doSaveEdit(id) {
  const v = checkForm(); if (!v) return;
  const btn = app.querySelector("button[type=submit]"); btn.disabled = true;
  try {
    await api("/people/" + id, { method: "PATCH", body: JSON.stringify(v) });
    toast("已更新");
    viewPerson(id);
  } catch (e) { $("#msg").innerHTML = `<div class="err">${esc(e.message)}</div>`; btn.disabled = false; }
}

// ── 排盤結果 ─────────────────────────────────────
async function quickAnalyze() {
  const bd = $("#qbd").value;
  if (!bd) { toast("請先選生日"); $("#qbd").focus(); return; }
  try { const { analysis } = await api("/analyze?birthday=" + bd); renderAnalysis(null, analysis); }
  catch (e) { toast(e.message); }
}
async function viewPerson(id, anchor) {
  app.innerHTML = `<div class="skel" style="height:140px"></div><div class="skel" style="height:320px"></div>`;
  try { const { person, analysis } = await api("/people/" + id); renderAnalysis(person, analysis);
    if (anchor) document.getElementById(anchor)?.scrollIntoView(); }
  catch (e) { app.innerHTML = `<div class="err" role="alert">${esc(e.message)}</div><button class="btn quiet" type="button" onclick="viewHome()">回到名單</button>`; }
}

function renderAnalysis(person, a) {
  window.curPerson = person;
  window.curBrief = person ? { name: person.name, a } : null;
  const c = a.chart, m = a.main, d = a.doctrine;
  const catOf = person ? (person.tags || []).find((t) => CATS.includes(t)) || "" : "";
  const isSelf = person && (person.tags || []).includes("本人");
  setBar(person ? person.name : "快速排盤", backBtn("viewHome()", "回到名單"));
  app.innerHTML = `
    <section class="card" aria-labelledby="pname">
      <div class="hero">
        <span class="seal lg" aria-label="主性格 ${m.n} 號">${m.n}</span>
        <div class="t">
          <h1 id="pname">${person ? esc(person.name) : "快速排盤"}</h1>
          <div class="doc">${m.n} 號人・${esc(d.label)}${d.note ? `<span class="dnote">（${esc(d.note)}）</span>` : ""}｜${esc(d.talk)}</div>
          <div class="meta">${esc(a.birthday || "")}・${esc(d.live)}・${esc(d.money)}</div>
          ${a.flowYear ? `<div class="fy"><span>${a.flowYear.year} 流年<span class="muted">（${esc(a.flowYear.period)}）</span></span><span>個人流年 <b class="num">${a.flowYear.n}</b><span class="muted">｜明年 ${a.flowYear.nextN ?? "—"}｜大環境 ${esc(a.flowYear.env)}</span></span></div>` : ""}
        </div>
      </div>
      ${a.flowYear && (a.flowYear.meaning || a.flowYear.note) ? `<div class="fyb">
        ${a.flowYear.meaning ? `<p><b>流年 ${a.flowYear.n}</b>｜${esc(a.flowYear.meaning)}</p>` : ""}
        ${a.flowYear.newTip ? `<p class="muted">${esc(a.flowYear.newTip)}</p>` : ""}
        ${a.flowYear.envNote ? `<p><b>大環境 ${esc(a.flowYear.env)}</b>｜${esc(a.flowYear.envNote)}</p>` : ""}
        ${a.flowYear.note ? `<p class="muted">${esc(a.flowYear.note)}</p>` : ""}
      </div>` : ""}
      ${person ? `<div class="actions">
        <label for="pcat" hidden>分類</label>
        <select id="pcat" class="pill" onchange="setPersonCat('${person.id}', this.value)">
          <option value="">未分類</option>${CATS.map((cat) => `<option${cat === catOf ? " selected" : ""}>${cat}</option>`).join("")}
        </select>
        <span style="flex:1"></span>
        <button class="btn sm quiet" type="button" onclick="viewEdit()">編輯</button>
        ${isSelf ? "" : `<div class="act2"><button class="btn sm" type="button" onclick="goCompare()">溝通建議</button><button class="btn sm quiet" type="button" onclick="copyBrief(this)">複製給夥伴</button></div>`}
      </div>` : `<p class="muted" style="margin-top:12px">這是快速排盤，不會存進名單。要留下來，請用「建檔」。</p>`}
    </section>

    <nav class="secnav" aria-label="本頁段落">
      <a href="#s-chart">全息圖</a><a href="#s-deal">溝通成交</a>${isSelf && a.seller ? `<a href="#s-sell">成交上的卡點</a>` : ""}<a href="#s-main">主性格</a>${(a.codes || []).length ? `<a href="#s-codes">聯合碼</a>` : ""}
      ${(a.deep || []).length || (a.combos || []).length || (a.haveMissing || []).length ? `<a href="#s-more">組合與細節</a>` : ""}
      ${person ? `<a href="#s-notes">複盤筆記</a>` : ""}
    </nav>

    <section class="card" id="s-chart" aria-labelledby="h-chart">
      <h2 id="h-chart">全息圖 <small>內圈權重：主性格 60%・左右星位各 10%・其餘各 5%</small></h2>
      ${chartSvg(c)}
      ${weightGrid(a)}
      <dl class="kv legend">
        <dt>多</dt><dd>${a.presence.many.join("、") || "—"}${a.presenceMeaning?.many ? `<span class="muted">｜${esc(a.presenceMeaning.many)}</span>` : ""}</dd>
        <dt>剛好</dt><dd>${a.presence.just.join("、") || "—"}${a.presenceMeaning?.just ? `<span class="muted">｜${esc(a.presenceMeaning.just)}</span>` : ""}</dd>
        <dt>內沒外有</dt><dd>${a.presence.outer_only.join("、") || "—"}</dd>
        <dt>內外皆無</dt><dd>${a.presence.none.join("、") || "—"}${a.presenceMeaning?.none ? `<span class="muted">｜${esc(a.presenceMeaning.none)}</span>` : ""}</dd>
      </dl>
    </section>

    <section class="card" id="s-deal" aria-labelledby="h-deal">
      <h2 id="h-deal">溝通成交</h2>
      <div class="callout"><span class="lab">溝通風格</span>${esc(d.style)}</div>
      ${a.persuasion ? `<div class="callout"><span class="lab">說服路線</span><b>${esc(a.persuasion)}</b>${a.close ? `<div class="muted" style="margin-top:4px">成交時：${esc(a.close)}</div>` : ""}</div>` : ""}
      ${a.tempo ? `<div class="callout"><span class="lab">節奏</span>${esc(a.tempo.text)}</div>` : ""}
      ${a.buy || a.consume ? `<div class="callout"><span class="lab">消費觀</span>${esc(a.buy || "")}${a.consume ? `<br>${m.n} 號：${esc(a.consume)}` : ""}</div>` : ""}
      ${a.visionaryTimeline ? `<p class="muted">${esc(a.visionaryTimeline)}</p>` : ""}
      <h3>他喜歡</h3>${chips(m.comm.like, "like")}
      <h3>他討厭（踩了就掉單）</h3>${chips(m.comm.hate, "hate")}
      <div class="pair">
        <div><span class="lab">${esc(a.icebreaker.note || "破冰切入（左星位 10%）")}</span>
          <div><span class="num">${a.icebreaker.n}</span>${esc(a.icebreaker.gift)}｜${esc(a.icebreaker.talent)}</div>
          ${a.icebreaker.tip ? `<div class="muted" style="margin-top:4px">${esc(a.icebreaker.tip)}</div>` : ""}
          ${a.icebreaker.high ? `<div style="margin-top:6px">${chips(a.icebreaker.high, "like")}</div>` : ""}</div>
        <div><span class="lab">${esc(a.innerCode.note || "右星位／內在碼 10%｜卡點")}</span>
          <div><span class="num">${a.innerCode.n}</span>${esc(a.innerCode.gift)}｜${esc(a.innerCode.talent || "")}</div>
          ${a.innerCode.expect ? `<div class="muted" style="margin-top:4px">期望「${esc(a.innerCode.expect)}」</div>` : ""}
          ${a.innerCode.innerTip ? `<div class="muted" style="margin-top:4px">${esc(a.innerCode.innerTip)}</div>` : ""}
          ${a.innerCode.tip ? `<div class="muted" style="margin-top:4px">${esc(a.innerCode.tip)}</div>` : ""}</div>
      </div>
      ${a.commOrder ? `<p class="muted" style="margin-top:10px">${esc(a.commOrder)}</p>` : ""}
      ${a.outerOnlyNote ? `<h3>內沒外有（${esc(a.outerOnlyNote.meaning)}）</h3>${chips(a.outerOnlyNote.gifts, "")}` : ""}
    </section>

    ${isSelf && a.seller ? `<section class="card" id="s-sell" aria-labelledby="h-sell">
      <h2 id="h-sell">成交上的卡點 <small>依你的主性格 ${m.n} 號</small></h2>
      <div class="sell">
        <div class="blk"><span class="lab">${ICON.no} 容易卡在</span><p>${esc(a.seller.block)}</p></div>
        <div class="fix"><span class="lab">${ICON.yes} 突破方法</span><p>${esc(a.seller.fix)}</p></div>
      </div>
      ${a.seller.more ? `<h3>另外也要留意</h3><div class="sell">
        ${a.seller.more.block ? `<div class="blk"><span class="lab">${ICON.no} 容易卡在</span><p>${esc(a.seller.more.block)}</p></div>` : ""}
        <div class="fix"><span class="lab">${ICON.yes} ${a.seller.more.block ? "突破方法" : "也可以這樣突破"}</span><p>${esc(a.seller.more.fix)}</p></div>
      </div>` : ""}
      ${a.seller.practice ? `<div class="callout" style="margin-top:12px"><span class="lab">怎麼練</span>${esc(a.seller.practice)}</div>` : ""}
      ${a.moneyWay ? `<h3>你的賺錢方式</h3><p>${esc(a.moneyWay)}</p>` : ""}
      ${a.seller.note ? `<p class="muted" style="margin-top:10px">${esc(a.seller.note)}</p>` : ""}
    </section>` : ""}

    <section class="card" id="s-main" aria-labelledby="h-main">
      <h2 id="h-main">主性格 ${m.n}・${esc(m.gift)} <small>五行屬${esc(m.five)}</small></h2>
      <dl class="kv"><dt>天賦</dt><dd>${esc(m.talent)}</dd><dt>個性</dt><dd>${esc(m.persona)}</dd><dt>自我期望</dt><dd><b>${esc(m.expect)}</b></dd></dl>
      <h3>高能量</h3>${chips(m.high, "like")}
      <h3>低能量</h3>${chips(m.low, "hate")}
      ${(m.depth || []).length ? `<h3>重點摘要</h3>${fold(m.depth.map((li) => `<li>${esc(li)}</li>`), 4, "digest")}
        ${m.depthNote ? `<p class="muted" style="margin-top:8px">${esc(m.depthNote)}</p>` : ""}` : ""}
    </section>

    ${codesSection(a)}

    ${moreSection(a)}

    ${person ? `<section class="card" id="s-notes" aria-labelledby="h-notes">
      <h2 id="h-notes">複盤筆記 <small>每次談完記一筆，下次就知道怎麼跟他談</small></h2>
      <div>${(person.notes || []).map((n) => `<div class="note">${n.verdict ? `<span class="verdict ${n.verdict === "準" ? "ok" : n.verdict === "不準" ? "no" : ""}">${esc(n.verdict)}</span>` : ""}${esc(n.text)}<div class="d">${esc(n.ts.slice(0, 10))}</div></div>`).join("") || `<p class="muted">還沒有筆記。</p>`}</div>
      <div class="divider"></div>
      <div class="field"><label for="newnote">這次聊完的觀察</label>
        <textarea id="newnote" rows="3" placeholder="哪裡準、哪裡不準、下一步…"></textarea></div>
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
        <span class="lab" id="vlab">這次判讀</span>
        <div class="seg" role="group" aria-labelledby="vlab">${["準", "部分", "不準"].map((v) => `<button type="button" aria-pressed="false" data-v="${v}" onclick="selVerd(this)">${v}</button>`).join("")}</div>
      </div>
      <div style="display:flex;gap:8px;margin-top:14px;justify-content:space-between">
        <button class="btn" type="button" onclick="addNote('${person.id}', this)">儲存筆記</button>
        <button class="btn sm danger" type="button" onclick="delPerson('${person.id}', this)">刪除這位</button>
      </div>
    </section>` : ""}`;
  top0();
}

// 組合與細節：組合特質／有無判讀／內在驅力（動機·能量·潛意識）／內圈 5% 位
// 外圈三階段已在「聯合碼」的運勢碼呈現，這裡不重複
// 長清單只露前 n 條，其餘收進「再看 N 條」；剩 1 條時直接全部顯示
function fold(items, n, cls, word = "再看") {
  if (items.length <= n + 1) return `<ul class="${cls}">${items.join("")}</ul>`;
  return `<ul class="${cls}">${items.slice(0, n).join("")}</ul>
    <details class="more fold"><summary>${word} ${items.length - n} 條</summary><ul class="${cls}">${items.slice(n).join("")}</ul></details>`;
}
// 建議句：第一句是重點，單獨一行加粗
function lead(t) {
  const i = t.indexOf("。");
  return i > 0 && i < 26 && i < t.length - 1 ? `<b class="lead1">${esc(t.slice(0, i + 1))}</b>${esc(t.slice(i + 1))}` : esc(t);
}
function moreSection(a) {
  const deep = (a.deep || []).filter((d) => !/^外圈/.test(d.title));
  const drives = deep.filter((d) => /^(動機|能量|潛意識)/.test(d.title));
  const inner5 = deep.find((d) => /5%/.test(d.title));
  const others = deep.filter((d) => d !== inner5 && !drives.includes(d));
  const combos = a.combos || [], hm = a.haveMissing || [];
  if (!combos.length && !hm.length && !deep.length) return "";
  const mini = (n) => `<span class="seal xs" aria-hidden="true">${n}</span>`;
  const has = hm.filter((h) => h.has), miss = hm.filter((h) => !h.has);
  const split = (t) => { const i = t.indexOf("＝"); return i < 0 ? [t, ""] : [t.slice(0, i), t.slice(i + 1)]; };
  return `<section class="card" id="s-more" aria-labelledby="h-more">
    <h2 id="h-more">組合與細節</h2>
    ${combos.length ? `<h3 class="first">組合特質 <small>內圈的號碼搭配</small></h3>
      ${fold(combos.map((cb) => `<li>
        ${cb.pattern ? `<span class="nums pat">盤型</span>`
          : `<span class="nums">${cb.nums.length ? `<span aria-label="${cb.nums.join("、")} 號">${cb.nums.map(mini).join("")}</span>` : ""}${cb.missing ? `<span class="off" aria-label="內圈沒有 ${cb.missing.join("、")} 號">${cb.missing.map(mini).join("")}</span>` : ""}</span>`}
        <span class="tx">${cb.label ? `<b>${esc(cb.label)}</b>` : cb.missing ? `<b>內圈沒有 ${cb.missing.join("、")}</b>` : ""}${esc(cb.text)}</span></li>`), 5, "combos")}` : ""}
    ${hm.length ? `<h3>有無判讀 <small>內圈有沒有這個號碼</small></h3>
      ${a.haveMissingNote ? `<p class="muted" style="margin:-2px 0 10px">${esc(a.haveMissingNote)}</p>` : ""}
      <div class="hm">
        ${has.length ? `<div><span class="lab">${ICON.yes} 有</span>${has.map((h) => `<div class="hmi">${mini(h.n)}<span>${esc(h.text)}</span></div>`).join("")}</div>` : ""}
        ${miss.length ? `<div class="miss"><span class="lab">${ICON.no} 沒有</span>${miss.map((h) => `<div class="hmi">${mini(h.n)}<span>${h.kind === "none" ? `<b>內外皆無</b>｜` : h.kind === "outer_only" ? `<b>內沒外有</b>｜` : ""}${esc(h.text)}</span></div>`).join("")}</div>` : ""}
      </div>` : ""}
    ${drives.length ? `<h3>內在驅力</h3>
      <div class="drives">${drives.map((d) => { const [name, how] = split(d.title); return `<div class="drive">
        <b>${esc(name)}</b>${how ? `<span class="lab">${esc(how)}</span>` : ""}
        <div class="dn">${d.nums.map((x) => `<div>${mini(x.n)}<span>${esc(x.gift)}</span></div>`).join("")}</div></div>`; }).join("")}</div>` : ""}
    ${inner5 ? `<h3>內圈 5% 位 <small>${esc(inner5.note || "")}</small></h3>
      <div class="inner5">${inner5.nums.map((x) => `<div>${x.tag ? `<span class="lab">${esc(x.tag)}</span>` : ""}<span class="num">${x.n}</span><span class="g">${esc(x.gift)}</span><span class="t">${esc(x.talent)}</span></div>`).join("")}</div>` : ""}
    ${others.map((d) => `<h3>${esc(d.title)}</h3>${d.nums.map((x) => `<div class="line"><span class="num">${x.n}</span>${esc(x.gift)}｜${esc(x.talent)}</div>`).join("")}`).join("")}
  </section>`;
}

// 聯合碼：三碼依序 起因→過程→結果；有名稱的 6 組展開，其餘收在「其他 6 組」
function codesSection(a) {
  const cs = a.codes || [];
  if (!cs.length) return "";
  const arrow = `<span class="arr" aria-hidden="true">→</span>`;
  const triple = (cd) => `<div class="steps3">${cd.steps.map((st, i) => `${i ? arrow : ""}<div class="st"><span class="lab">${esc(st.step)}</span><span class="num">${st.n}</span><span class="g">${esc(st.gift)}</span></div>`).join("")}</div>`;
  const named = cs.filter((c) => c.name), rest = cs.filter((c) => !c.name);
  // v13.1：老師叫過名字的組合（label 沒有時只放讀法）
  const tname = (cd) => cd.teacherName ? `<p class="cn-name">${cd.teacherName.label ? `<b>老師叫這組「${esc(cd.teacherName.label)}」</b>` : `<b>老師的讀法</b>`}${esc(cd.teacherName.text)}</p>` : "";
  return `<section class="card" id="s-codes" aria-labelledby="h-codes">
    <h2 id="h-codes">聯合碼 <small>${esc(a.codesMeta?.readingNote || "")}</small></h2>
    ${named.map((cd) => `<div class="code${cd.current ? " cur" : ""}">
      <div class="ch"><b>${esc(cd.name)}</b>${cd.alias ? `<span class="muted">（${esc(cd.alias)}）</span>` : ""}
        ${cd.current ? `<span class="chip like">目前走這組</span>` : ""}<span class="key">${esc(cd.key)}</span></div>
      ${cd.look ? `<p class="muted">${esc(cd.look)}</p>` : ""}
      ${triple(cd)}${tname(cd)}${cd.totalNote ? `<p class="muted tn">${esc(cd.totalNote)}</p>` : ""}</div>`).join("")}
    ${a.codesMeta?.stageNote ? `<p class="muted" style="margin-top:10px">${esc(a.codesMeta.stageNote)}</p>` : ""}
    ${rest.length ? `<details class="more"><summary>其他 ${rest.length} 組</summary>
      ${rest.map((cd) => `<div class="line"><span class="muted">${esc(cd.zoneLabel)}　</span>${cd.steps.map((st) => `<span class="num">${st.n}</span>${esc(st.gift)}`).join(" → ")}${cd.teacherName ? `<div class="cn-name sm">${cd.teacherName.label ? `<b>「${esc(cd.teacherName.label)}」</b>` : ""}${esc(cd.teacherName.text)}</div>` : ""}</div>`).join("")}
    </details>` : ""}
  </section>`;
}

function weightGrid(a) {
  const w = a.presence?.weight || {}; // 內圈 7 位權重加總（主60/星10·10/其餘各5）
  const nums = Array.from({ length: 9 }, (_, i) => i + 1);
  return `<div class="grid9" role="list" aria-label="1 到 9 號的內圈權重">${nums.map((n) => `<div class="cell${w[n] ? "" : " zero"}" role="listitem" aria-label="${n} 號 ${w[n] || 0}%${w[n] ? "" : "，內圈缺少"}">
      <span class="n">${n}</span><span class="p">${w[n] || 0}%</span><div class="bar"><i style="width:${Math.min(100, w[n] || 0)}%"></i></div></div>`).join("")}</div>`;
}

function chartSvg(c) {
  const t = (x, y, v, size = 20, color = "var(--ink)", w = 500) =>
    `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle" font-weight="${w}" fill="${color}">${v}</text>`;
  const dim = "var(--ink-3)", acc = "var(--celadon)", rule = "var(--rule-strong)";
  return `<svg class="chart" viewBox="0 0 360 310" role="img" aria-label="全息圖：主性格 ${c.O}，左星位 ${c.I}，右星位 ${c.L}">
    <path d="M88 116 L180 42 L272 116" fill="none" stroke="${rule}" stroke-width="1.2" stroke-linejoin="round"/>
    ${t(180, 30, c.R, 20, acc, 700)}
    ${t(152, 88, c.Q, 18)} ${t(208, 88, c.P, 18)}
    ${t(20, 127, c.S, 18, acc, 700)} ${t(38, 127, "=", 13, dim)} ${t(56, 127, c.X, 16, dim)} ${t(76, 127, c.W, 16, dim)}
    ${t(284, 127, c.V, 16, dim)} ${t(304, 127, c.U, 16, dim)} ${t(322, 127, "=", 13, dim)} ${t(340, 127, c.T, 18, acc, 700)}
    <rect x="152" y="98" width="56" height="56" rx="14" fill="var(--celadon-mist)" stroke="${acc}" stroke-opacity=".45"/>
    ${t(180, 138, c.O, 32, acc, 700)}
    <text x="180" y="172" font-size="11" text-anchor="middle" fill="${dim}" style="font-family:var(--sans)">主性格</text>
    <line x1="96" y1="186" x2="264" y2="186" stroke="${rule}" stroke-width="1"/>
    ${t(140, 214, c.M, 22)} ${t(220, 214, c.N, 22)}
    <line x1="60" y1="230" x2="300" y2="230" stroke="${rule}" stroke-width="1"/>
    ${t(96, 262, c.I, 22, acc, 700)} ${t(152, 262, c.J, 22)} ${t(208, 262, c.K, 22)} ${t(264, 262, c.L, 22, acc, 700)}
    <text x="96" y="280" font-size="10.5" text-anchor="middle" fill="${acc}" style="font-family:var(--sans)">破冰</text>
    <text x="264" y="280" font-size="10.5" text-anchor="middle" fill="${acc}" style="font-family:var(--sans)">卡點</text>
    ${t(180, 304, c.digits.join(" "), 13, dim, 500)}
  </svg>`;
}

async function setPersonCat(id, cat) {
  const keep = (window.curPerson?.tags || []).filter((t) => !CATS.includes(t)); // 保留非分類的舊標籤
  const tags = cat ? [cat, ...keep] : keep;
  try {
    await api("/people/" + id, { method: "PATCH", body: JSON.stringify({ tags }) });
    if (window.curPerson) window.curPerson.tags = tags;
    toast(cat ? `已改為「${cat}」` : "已改為未分類");
  } catch (e) { toast(e.message); }
}
function selVerd(el) {
  const on = el.getAttribute("aria-pressed") === "true";
  el.parentElement.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", "false"));
  if (!on) el.setAttribute("aria-pressed", "true");
}
async function addNote(id, btn) {
  const text = $("#newnote").value.trim();
  if (!text) { toast("先寫下這次的觀察"); $("#newnote").focus(); return; }
  const verdict = document.querySelector('.seg [aria-pressed="true"]')?.dataset.v || null;
  btn.disabled = true;
  try {
    await api("/people/" + id, { method: "PATCH", body: JSON.stringify({ add_note: text, verdict }) });
    toast("筆記已儲存");
    await viewPerson(id);
    document.getElementById("s-notes")?.scrollIntoView();
  } catch (e) { toast(e.message); btn.disabled = false; }
}
async function goCompare() {
  const other = window.curPerson;
  if (!other) return;
  try {
    const { people } = await api("/people");
    const selfP = people.find((p) => (p.tags || []).includes("本人"));
    if (!selfP) return toast("請先替自己建檔，分類選「本人」，就能看溝通建議。");
    const [meR, otR] = await Promise.all([api("/people/" + selfP.id), api("/people/" + other.id)]);
    renderCompare(meR, otR);
  } catch (e) { toast(e.message); }
}
function renderCompare(meR, otR) {
  const me = meR.analysis, ot = otR.analysis, name = esc(otR.person.name);
  const sameDoc = me.doctrine.key === ot.doctrine.key;
  const tempoWord = (tp) => tp ? (tp.kind === "fast" ? "快" : "慢") : "—";
  const watch = me.seller && (me.seller.watch || []).includes(ot.main.n);
  // 配對提醒條件（規則在伺服器端，這裡只比對）：O 主性格、has 內圈全有、any 有其一、lacks 內圈全無、atLeast 至少幾個
  const fit = (cond, a) => !cond || ((!cond.O || cond.O.includes(a.main.n))
    && (!cond.has || cond.has.every((n) => a.inner.includes(n)))
    && (!cond.any || cond.any.some((n) => a.inner.includes(n)))
    && (!cond.lacks || cond.lacks.every((n) => !a.inner.includes(n)))
    && (!cond.atLeast || cond.atLeast.of.filter((n) => a.inner.includes(n)).length >= cond.atLeast.n));
  const pairs = (me.pairTips || []).filter((t) => fit(t.me, me) && fit(t.ot, ot))
    .map((t) => `<li><b>${esc(t.title.replace("{ot}", ot.main.n))}</b>${esc(t.text)}</li>`);
  const cn = me.compareNotes || {};
  const tips = [
    watch ? `<li><b>你 ${me.main.n} 號、他 ${ot.main.n} 號</b>你容易「${esc(me.seller.block)}」。${esc(me.seller.fix)}。</li>` : "",
    ot.tempo && me.tempo && me.tempo.kind !== ot.tempo.kind ? `<li><b>節奏不一樣</b>你${tempoWord(me.tempo)}、他${tempoWord(ot.tempo)}。${esc(ot.tempo.text.replace(/^節奏[^：]*：/, ""))}</li>` : "",
    ...pairs,
    ot.compareNotes?.born2000 ? `<li><b>2000 年以後出生</b>${esc(ot.compareNotes.born2000.replace(/^他是 2000 年以後出生的：/, ""))}</li>` : "",
    !sameDoc ? `<li><b>主義不一樣</b>你是${esc(me.doctrine.label)}（${esc(me.doctrine.talk)}），他是${esc(ot.doctrine.label)}（${esc(ot.doctrine.talk)}）。能打動你的說法，不一定打得動他。</li>` : "",
  ].filter(Boolean);
  window.curBrief = { name: otR.person.name, a: ot };
  setBar("溝通建議", backBtn(`viewPerson('${otR.person.id}')`));
  app.innerHTML = `
    <section class="card duo">
      <div class="duo-pair">
        <div class="who"><span class="seal lg">${me.main.n}</span><b>我</b><span>${esc(me.doctrine.label)}</span></div>
        <div class="link" aria-hidden="true"><i></i></div>
        <div class="who"><span class="seal lg">${ot.main.n}</span><b>${name}</b><span>${esc(ot.doctrine.label)}</span></div>
      </div>
      <h1>和 ${name} 的溝通建議</h1>
      ${cn.intro ? `<p class="duo-intro">${esc(cn.intro)}</p>` : ""}
      <div class="duo-tags">
        <span class="chip tag${sameDoc ? "" : " diff"}">主義${sameDoc ? "相同" : "不同"}</span>
        ${ot.tempo ? `<span class="chip tag${me.tempo && me.tempo.kind !== ot.tempo.kind ? " diff" : ""}">他節奏${tempoWord(ot.tempo)}</span>` : ""}
      </div>
      <button class="btn sm quiet" type="button" style="margin-top:12px" onclick="copyBrief(this)">複製給夥伴</button>
    </section>

    <section class="card">
      <h2>談的順序 <small>入口碼 → 內在碼 → 主性格</small></h2>
      <ol class="plan">
        <li><span class="pn">1</span><div>
          <span class="lab">破冰｜入口碼</span>
          <div class="pt"><span class="num">${ot.icebreaker.n}</span><b>${esc(ot.icebreaker.gift)}</b></div>
          ${ot.icebreaker.tip ? `<p class="muted">${esc(ot.icebreaker.tip)}</p>` : ""}
          ${ot.icebreaker.high ? chips(ot.icebreaker.high, "like") : ""}
          ${ot.emotion ? `<p class="howto"><span class="lab">他的情緒怎麼接</span>${lead(ot.emotion)}</p>` : ""}</div></li>
        <li class="warn"><span class="pn">2</span><div>
          <span class="lab">卡點｜內在碼</span>
          <div class="pt"><span class="num">${ot.innerCode.n}</span><b>${esc(ot.innerCode.gift)}</b></div>
          <p class="muted">談不動時，卡的多半在這${ot.innerCode.expect ? `；他期望「${esc(ot.innerCode.expect)}」` : ""}。</p>
          ${ot.innerCode.innerTip ? `<p class="muted">${esc(ot.innerCode.innerTip)}</p>` : ""}</div></li>
        <li><span class="pn">3</span><div>
          <span class="lab">主軸｜主性格 ${ot.main.n} 號・${esc(ot.doctrine.label)}</span>
          <div class="pt"><b>${esc(ot.doctrine.talk)}</b>｜${esc(ot.doctrine.money)}</div>
          ${ot.approach ? `<p class="howto"><span class="lab">${ot.main.n} 號怎麼接</span>${lead(ot.approach)}</p>` : ""}
          ${ot.buy ? `<p class="muted">${esc(ot.buy)}</p>` : ""}
          ${ot.visionaryTimeline ? `<p class="muted">${esc(ot.visionaryTimeline)}</p>` : ""}</div></li>
        ${ot.persuasion ? `<li><span class="pn">4</span><div>
          <span class="lab">說服與成交</span>
          <div class="pt"><b>${esc(ot.persuasion)}</b></div>
          ${ot.close ? `<p class="muted">成交時：${esc(ot.close)}</p>` : ""}
          ${ot.tempo ? `<p class="muted">${esc(ot.tempo.text)}</p>` : ""}</div></li>` : ""}
      </ol>
    </section>

    <section class="card">
      <h2>做這些、別踩這些</h2>
      <div class="dodont">
        <div class="do"><span class="lab">${ICON.yes} 他喜歡</span><ul>${(ot.main.comm.like || []).map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>
        <div class="dont"><span class="lab">${ICON.no} 他討厭</span><ul>${(ot.main.comm.hate || []).map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>
      </div>
      ${(ot.haveMissing || []).length ? `<h3>應對要點</h3>${ot.haveMissing.map((h) => `<div class="line"><b>${h.has ? "有" : h.kind === "none" ? "內外皆無" : h.kind === "outer_only" ? "內沒外有" : "沒有"} ${h.n}</b>｜${esc(h.text)}</div>`).join("")}` : ""}
    </section>

    <section class="card">
      <h2>你們之間要留意</h2>
      ${tips.length ? fold(tips, 5, "tips", "還有") : ""}
      <h3${tips.length ? "" : ` style="margin-top:0"`}>在他面前收斂</h3>
      ${cn.restrain ? `<p class="muted" style="margin:-2px 0 8px">${esc(cn.restrain)}</p>` : ""}${chips(me.main.low, "hate")}
      <p class="muted" style="margin-top:8px">你低能量時的樣子剛好是他討厭的，單就容易掉。</p>
      ${me.seller ? `<button class="btn sm quiet" type="button" style="margin-top:14px" onclick="viewPerson('${meR.person.id}', 's-sell')">看我成交上的卡點</button>` : ""}
    </section>
    ${cn.footer ? `<p class="muted" style="text-align:center;margin:4px 16px 0">${esc(cn.footer)}</p>` : ""}`;
  top0();
}
async function delPerson(id, el) {
  if (el && !el.classList.contains("armed")) {  // 按兩次確認（LINE 內建瀏覽器可能擋 confirm 彈窗）
    el.classList.add("armed"); el.textContent = "再按一次確認刪除";
    setTimeout(() => { el.classList.remove("armed"); el.textContent = "刪除這位"; }, 3000);
    return;
  }
  try { await api("/people/" + id, { method: "DELETE" }); toast("已刪除"); viewHome(); }
  catch (e) { toast(e.message); }
}

// ── 關於與使用說明 ───────────────────────────────
function viewAbout(anchor) {
  setBar("關於與使用說明", backBtn("viewHome()", "回到名單"));
  app.innerHTML = `
    <article class="about">
      <section class="card">
        <span class="lab">關於這個工具</span>
        <h1>見客戶前，<br>三十秒複習他的溝通方式</h1>
        <p class="lead">輸入生日排出全息圖，再把結果整理成「怎麼開場、談什麼、哪裡別踩」的重點。適合業務、顧問與需要經營人脈的人。</p>
      </section>

      <section class="card">
        <h2>怎麼用</h2>
        <ol class="steps">
          <li><div><b>建檔</b><div class="muted">填姓名、生日，選個分類（潛客、客戶、夥伴…）。只想看一下，用首頁的「快速排盤」，不會存進名單。</div></div></li>
          <li><div><b>見面前看重點</b><div class="muted">「溝通成交」區塊整理了溝通風格、說服路線、他喜歡與討厭的事、破冰點與卡點。</div></div></li>
          <li><div><b>先替自己建檔，分類選「本人」</b><div class="muted">之後在任何人的頁面按「溝通建議」，就會列出談的順序、你們之間要留意的地方；你自己頁面也會多一塊「成交上的卡點」。</div></div></li>
          <li><div><b>談完記一筆複盤</b><div class="muted">記下哪裡準、哪裡不準，下次見面前一起看。</div></div></li>
        </ol>
      </section>

      <section class="card">
        <h2>怎麼讀全息圖</h2>
        <p class="muted">內圈七個位置的影響力不同：</p>
        <div class="weights"><div><b>60%</b><span class="muted">主性格</span></div><div><b>各 10%</b><span class="muted">左右星位</span></div><div><b>各 5%</b><span class="muted">其餘四位</span></div></div>
        <dl class="kv" style="margin-top:14px">
          <dt>左星位（入口碼）</dt><dd>破冰切入點</dd>
          <dt>右星位（內在碼）</dt><dd>卡點：談不動時多半卡在這</dd>
          <dt>多</dt><dd>內圈權重加起來 10% 以上，特質明顯</dd>
          <dt>剛好</dt><dd>加起來 5%，適中</dd>
          <dt>內沒外有</dt><dd>先天沒有、後天練出來，多半表現在工作與對外</dd>
          <dt>內外皆無</dt><dd>真正缺少的特質</dd>
        </dl>
      </section>

      <section class="card" id="privacy">
        <h2>資料與隱私</h2>
        <ul style="padding-inline-start:1.2em" class="stack">
          <li>用 LINE 帳號登入，不另外設密碼。</li>
          <li>你建的名單和筆記，只有你自己的 LINE 帳號看得到。</li>
          <li>排盤只需要生日，不需要對方的電話或其他資料。</li>
          <li>刪除一個人，他的生日和筆記會一起刪掉。</li>
        </ul>
      </section>

      <section class="card mist">
        <h2>使用提醒</h2>
        <p>排盤結果是溝通時的參考，不是對一個人的定論。實際相處的觀察，請記在複盤筆記裡，以你看到的為準。</p>
        <p style="margin-top:10px">號碼用來了解性格傾向；身心狀況請找專業醫師。</p>
        <p class="muted" style="margin-top:10px">內容整理自上課筆記，供個人學習與溝通參考，不代表原課程或任何機構的官方說法。</p>
      </section>
    </article>`;
  if (anchor) document.getElementById(anchor)?.scrollIntoView(); else top0();
}

// ── 複製給夥伴：把這位客人怎麼談排成純文字，貼到 LINE 就能傳 ──
// 只放這位客人自己的盤；「你們之間要留意」是依我的號碼算的，換人去談就不準，所以不放
function briefText(name, a) {
  const m = a.main, dc = a.doctrine, L = [];
  L.push(`【${name}｜${m.n} 號・${dc.label}】`);
  if (a.birthday) L.push(`生日：${a.birthday.replaceAll("-", "/")}`);
  if (a.tempo) L.push(a.tempo.text);
  L.push("");
  L.push(`1 破冰（入口碼 ${a.icebreaker.n}・${a.icebreaker.gift}）`);
  if (a.emotion) L.push(`  ${a.emotion}`);
  L.push(`2 卡點（內在碼 ${a.innerCode.n}・${a.innerCode.gift}）`);
  L.push(`  談不動時多半卡在這${a.innerCode.expect ? `；他期望「${a.innerCode.expect}」` : ""}。`);
  L.push(`3 主軸（${m.n} 號・${dc.talk}）`);
  if (a.approach) L.push(`  ${a.approach}`);
  if (a.persuasion) L.push(`4 說服：${a.persuasion}`);
  if (a.close) L.push(`  成交時：${a.close}`);
  L.push("");
  if ((m.comm?.like || []).length) L.push(`他喜歡：${m.comm.like.join("、")}`);
  if ((m.comm?.hate || []).length) L.push(`別踩：${m.comm.hate.join("、")}`);
  if (a.consume) L.push(`花錢：${a.consume}`);
  L.push("", "— 來自 全息圖速查");
  return L.join("\n");
}
// 先用 clipboard；LINE 內建瀏覽器常不給，就改用隱藏 textarea 複製
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) {}
  try {
    const ta = document.createElement("textarea");
    ta.value = text; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;left:-9999px;top:0";
    document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy"); ta.remove(); return ok;
  } catch (e) { return false; }
}
async function copyBrief(btn) {
  const b = window.curBrief;
  if (!b) return;
  const text = briefText(b.name, b.a);
  const ok = await copyText(text);
  if (ok) {
    const old = btn.textContent; btn.textContent = "已複製";
    setTimeout(() => (btn.textContent = old), 1600);
    toast("已複製，貼到 LINE 就能傳給夥伴");
    return;
  }
  // 兩種都失敗：把文字放出來，讓他長按自己複製
  const host = btn.closest(".act2") || btn;
  host.nextElementSibling?.classList.contains("brief") && host.nextElementSibling.remove();
  host.insertAdjacentHTML("afterend", `<textarea class="brief" readonly rows="10" aria-label="要傳給夥伴的文字">${esc(text)}</textarea>`);
  host.nextElementSibling.select();
  toast("沒辦法自動複製，請長按文字複製");
}

function deb(fn, ms) { let h; return (...a) => { clearTimeout(h); h = setTimeout(() => fn(...a), ms); }; }

// ── DEV 假資料（僅本機看版面用，非真規則文案）──
function devApi(path, opt) {
  const A = { birthday: "1980-10-06",
    chart: { digits: [0,6,1,0,1,9,8,0], I:6,J:1,K:1,L:8,M:7,N:9,O:7,P:5,Q:7,R:3,S:3,T:9,U:8,V:1,W:8,X:4 },
    presence: { many: [1,6,7,8], just: [9], outer_only: [3,4,5], none: [2],
      weight: {1:10, 2:0, 3:0, 4:0, 5:0, 6:10, 7:65, 8:10, 9:5} },
    doctrine: { key: "x", label: "示意主義", talk: "談XX", live: "活在示意中", money: "示意金錢觀", style: "示意溝通風格文案" },
    main: { n: 7, gift: "示意 特質", five: "示", talent: "示意能力", persona: "示意個性", expect: "示意期望",
      high: ["示意高1","示意高2"], low: ["示意低1","示意低2"], comm: { like: ["示意喜歡A","示意喜歡B"], hate: ["示意討厭A"] },
      depth: ["示意課堂筆記一", "示意課堂筆記二"] },
    persuasion: "示意路線", buy: "示意消費軸", consume: "示意消費觀", visionaryTimeline: null,
    combos: [{ nums: [], pattern: true, label: "示意盤型", text: "示意盤型說明" }, { nums: [], missing: [2,7,9], text: "示意都沒有的組合" }, { nums: [1,3,5,8], label: "示意組", text: "示意組合說明比較長一點，看換行的樣子" }, { nums: [1,6,8], label: null, text: "示意組合" }, { nums: [1,8], text: "示意組合二" }],
    haveMissing: [{ n: 2, has: false, text: "示意沒2" }, { n: 3, has: false, text: "示意沒3" }, { n: 6, has: true, text: "示意有6，說明長一點" }],
    icebreaker: { n: 6, gift: "示意", talent: "示意能力", high: ["示意高1","示意高2"], note: "左星位／入口碼 10%｜破冰切入", tip: "示意入口碼提醒" },
    innerCode: { n: 8, gift: "示意", talent: "示意能力", expect: "示意期望", note: "右星位／內在碼 10%｜卡點", tip: "示意卡點原則" },
    motivation: [6,1], energy: [1,8], subconscious: [6,8,7],
    presenceMeaning: { many: "示意明顯", just: "示意適中", outer_only: "示意外有", none: "示意缺" },
    deep: [
      { title: "內圈 5% 位", note: "示意說明", nums: [{tag:"下排",n:1,gift:"示意",talent:"示意能力"},{tag:"中排",n:7,gift:"示意",talent:"示意能力"}] },
      { title: "動機（起心動念）＝下排左邊兩碼", nums: [{n:6,gift:"示意",talent:"示意能力"},{n:1,gift:"示意",talent:"示意能力"}] },
      { title: "能量＝下排右邊兩碼", nums: [{n:1,gift:"示意",talent:"示意能力"},{n:8,gift:"示意",talent:"示意能力"}] },
      { title: "潛意識＝兩星位＋主性格", nums: [{n:6,gift:"示意",talent:"示意能力"},{n:8,gift:"示意",talent:"示意能力"},{n:7,gift:"示意",talent:"示意能力"}] },
      { title: "外圈 21–40 歲｜工作·人際", note: "示意外圈說明", nums: [{n:4,gift:"示意",talent:"示意能力"},{n:8,gift:"示意",talent:"示意能力"},{tag:"總",n:3,gift:"示意",talent:"示意能力"}] },
    ],
    outerOnlyNote: { nums: [3,4,5], meaning: "示意說明", gifts: ["3＝示意","4＝示意","5＝示意"] },
    flowYear: { year: 2027, period: "2026/10–2027/9", env: "292", n: 9, nextN: 1, note: "示意流年通則說明，長度跟正式一句話差不多，看換行的樣子。", meaning: "示意流年說明：大約一句話的長度，看換行的樣子", newTip: "示意本來沒有的提示", envNote: "示意大環境說明。" },
    tempo: { kind: "slow", text: "示意節奏：慢。", mismatch: "示意節奏不同提醒。" }, close: "示意成交時一句",
    seller: { block: "示意業務卡點", fix: "示意突破方法", note: "示意總原則。" }, moneyWay: "示意賺錢方式一句話",
    haveMissingNote: "示意有無總提醒，一句話的長度。", compareNotes: { intro: "示意蓋牌", restrain: "示意收斂", footer: "示意頁尾小字" },
    commOrder: "示意溝通順序：先甲、再乙、最後丙",
    codesMeta: { readingNote: "示意讀法", stageNote: "示意運勢說明" },
    codes: ["IJM","KLN","MNO","IMX","JMW","XWS","NOQ","MOP","QPR","KNV","LNU","VUT"].map((key, i) => ({ key,
      zone: "z", zoneLabel: "示意分區", name: [0,1,2,5,8,11].includes(i) ? `示意碼${i}` : null, alias: i === 1 ? "示意別名" : null,
      look: [0,1,2,5,8,11].includes(i) ? "示意說明" : null, current: key === "QPR", totalNote: key === "QPR" ? "示意：最後一碼一定跟主性格的主義一致。" : null,
      steps: key.split("").map((pos, j) => ({ pos, step: ["一","二","三"][j], n: (i + j) % 9 + 1, gift: "示意" })) })) };
  const Bme = { ...A, doctrine: { ...A.doctrine, key: "y", label: "示意主義乙", talk: "談YY", note: "示意附註" }, main: { ...A.main, n: 3 } };
  const P = { id: "00000000-0000-4000-8000-000000000000", name: "測試客戶", birthday: "1980-10-06",
    tags: ["客戶"], main_n: 7, doctrine: "示意主義",
    notes: [{ ts: "2026-08-31T00:00:00Z", text: "示意筆記", verdict: "準" }] };
  const S = { ...P, id: "11111111-0000-4000-8000-000000000000", name: "我自己", tags: ["本人"], main_n: 3, doctrine: "示意主義乙", notes: [] };
  const Q = { ...P, id: "22222222-0000-4000-8000-000000000000", name: "一位名字比較長的潛在客戶", tags: ["潛客"], main_n: 5, notes: [] };
  const R = window.DEV_REAL;
  if (R) {
    if (path.startsWith("/people/1111")) return { person: { ...S, birthday: R.me.birthday, main_n: R.me.main.n }, analysis: R.me };
    if (path.startsWith("/people/2222")) return { person: { ...Q, birthday: R.cu.birthday, main_n: R.cu.main.n }, analysis: R.cu };
    if (path.startsWith("/people/")) return opt.method ? {} : { person: { ...P, birthday: R.ot.birthday, main_n: R.ot.main.n }, analysis: R.ot };
  }
  if (path.startsWith("/analyze")) return { analysis: A };
  if (path.startsWith("/people/1111")) return { person: S, analysis: { ...Bme, seller: A.seller } };
  if (path.startsWith("/people/2222")) return { person: Q, analysis: A };
  if (path.startsWith("/people/")) return opt.method ? {} : { person: P, analysis: A };
  if (path.startsWith("/people")) return opt.method === "POST" ? { person: P } : { people: [P, S, Q] };
  return {};
}

// ── 啟動 ────────────────────────────────────────
(async () => {
  if (CFG.DEV) {   // 本機看版面用：#dev:more 直接開某段落；?real 讀本機 dev_real.json（不進 repo）
    if (location.search.includes("real")) { try { window.DEV_REAL = await (await fetch("dev_real.json")).json(); } catch {} }
    const h = location.hash.replace("#dev:", "");
    if (["chart", "deal", "main", "codes", "more", "notes"].includes(h)) {
      await viewPerson("00000000-0000-4000-8000-000000000000");
      if (!location.search.includes("noscroll")) document.getElementById("s-" + h)?.scrollIntoView();
      if (location.search.includes("openall")) document.querySelectorAll("details").forEach(x => x.open = true);
    } else viewHome();
    return;
  }
  try {
    await liff.init({ liffId: CFG.LIFF_ID });
    if (!liff.isLoggedIn()) { liff.login(); return; }
    idToken = liff.getIDToken();
    viewHome();
  } catch (e) { app.innerHTML = `<div class="err" role="alert">LINE 登入沒成功，請關掉頁面，從 LINE 重新打開。<small style="display:block;margin-top:6px;opacity:.7">${esc(e.message)}</small></div>`; }
})();
