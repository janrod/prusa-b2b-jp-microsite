/* Prusa Japan B2B microsite. Plain JS, no build step. The page works without it (no animation, and the
   contact section falls back to the plain email address). */

const SITE = {
  // Where inquiries go. The inquiry form only builds an email; it never sends anything itself.
  contactEmail: "japan@prusa3d.com",
  contactSubject: "法人向けソリューションについて",
};

// Japanese text grows about 9× when URL-encoded, so a normal inquiry makes a mailto: link of 2,000 to 7,000
// characters. Current mail apps accept that, but some older Outlook / Windows setups cut long links. So the
// mail app always gets the full text, and the same click also copies the body to the clipboard as a safety net.
// Only past this hard cap (not reachable with the form's limits) does the link carry a short body instead.
const MAILTO_MAX = 8000;

document.documentElement.classList.add("js");

function setContact() {
  const email = SITE.contactEmail.trim();
  document.querySelectorAll("[data-contact]").forEach((a) => {
    const subject = a.dataset.subject || SITE.contactSubject;
    a.href = email ? `mailto:${email}?subject=${encodeURIComponent(subject)}` : "#contact";
  });
  document.querySelectorAll("[data-contact-text]").forEach((a) => { if (email) a.href = `mailto:${email}`; });
}

/* ---------- Inquiry form: fill in, review, send from the visitor's own mail ---------- */

const SUBJECT_PREFIX = { "導入のご相談": "【導入のご相談】", "お見積り": "【お見積りのご依頼】", "資料請求": "【資料請求】" };
const DRAFT_KEY = "prusa-b2b-inquiry";

function initInquiry() {
  const form = document.getElementById("inquiry");
  const review = document.getElementById("inquiry-review");
  if (!form || !review) return;
  form.hidden = false;

  const field = (name) => form.elements[name];
  const val = (name) => (field(name)?.value || "").trim();
  const nfkc = (s) => s.normalize("NFKC").trim();   // full-width ａｂｃ＠１２３ → abc@123
  let mail = null;                                     // { to, subject, body } of the last review

  // Draft: kept for this browser tab only, so a visitor who tries a mail app and comes back finds it filled in.
  function saveDraft() {
    const d = {};
    for (const el of form.elements) {
      if (!el.name) continue;
      if (el.type === "radio") { if (el.checked) d[el.name] = el.value; }
      else if (el.type === "checkbox") { (d[el.name] ||= []); if (el.checked) d[el.name].push(el.value); }
      else d[el.name] = el.value;
    }
    try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d)); } catch { /* storage blocked: no draft */ }
  }
  function loadDraft() {
    let d = null;
    try { d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || "null"); } catch { d = null; }
    if (!d) return;
    for (const el of form.elements) {
      if (!el.name || !(el.name in d)) continue;
      if (el.type === "radio") el.checked = d[el.name] === el.value;
      else if (el.type === "checkbox") el.checked = Array.isArray(d[el.name]) && d[el.name].includes(el.value);
      else el.value = d[el.name];
    }
  }

  const counter = document.querySelector("#count-message span");
  const updateCount = () => { counter.textContent = String(field("message").value.length); };

  function setError(name, msg) {
    const box = form.querySelector(`[data-field="${name}"]`);
    const err = document.getElementById(`err-${name}`);
    if (box) box.classList.toggle("invalid", Boolean(msg));
    if (err) err.textContent = msg || "";
    const input = name === "purpose" ? null : field(name);
    if (input) input.setAttribute("aria-invalid", msg ? "true" : "false");
  }
  const clearError = (name) => setError(name, "");

  function validate() {
    const errors = [];
    const check = (name, ok, msg) => { setError(name, ok ? "" : msg); if (!ok) errors.push(name); };
    check("purpose", Boolean(form.querySelector('input[name="purpose"]:checked')), "ご用件を選択してください。");
    check("company", val("company") !== "", "会社名を入力してください。");
    check("name", val("name") !== "", "お名前を入力してください。");
    const email = nfkc(val("email"));
    if (!email) check("email", false, "メールアドレスを入力してください。");
    else check("email", /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "メールアドレスの形式をご確認ください。");
    return errors;
  }

  function buildMail() {
    const purpose = form.querySelector('input[name="purpose"]:checked').value;
    const uses = [...form.querySelectorAll('input[name="uses"]:checked')].map((c) => c.value);
    const company = val("company");
    const lines = [
      "Prusa Research ご担当者様",
      "",
      "CORE One L+ 法人向けパッケージについて、以下の内容でお問い合わせします。",
      "",
      "――――――――――",
      `ご用件：${purpose}`,
      `会社名：${company}`,
    ];
    const opt = (label, v) => { if (v) lines.push(`${label}：${v}`); };
    opt("部署名", val("dept"));
    lines.push(`お名前：${val("name")}`);
    lines.push(`メール：${nfkc(val("email"))}`);
    opt("電話番号", nfkc(val("tel")));
    opt("用途", uses.join("、"));
    opt("材料", val("material"));
    opt("台数", val("qty"));
    opt("導入時期", val("when"));
    lines.push("――――――――――");
    const msg = val("message");
    if (msg) lines.push("", "ご質問・ご要望：", msg);
    lines.push("", "以上、よろしくお願いいたします。");
    return {
      to: SITE.contactEmail,
      subject: `${SUBJECT_PREFIX[purpose] || ""}CORE One L+ 法人向けパッケージ（${company}）`,
      body: lines.join("\n"),
    };
  }

  const enc = encodeURIComponent;
  const crlf = (s) => s.replace(/\n/g, "\r\n");   // what RFC 6068 expects in a mailto body
  const mailtoHref = (m, body) => `mailto:${m.to}?subject=${enc(m.subject)}&body=${enc(crlf(body))}`;
  function links(m) {
    const full = mailtoHref(m, m.body);
    const fits = full.length <= MAILTO_MAX;
    const short = "（お問い合わせ内容はクリップボードにコピーしました。ここに貼り付けてください。）";
    return {
      fits,
      mailto: fits ? full : mailtoHref(m, short),
      outlook: `https://outlook.office.com/mail/deeplink/compose?to=${enc(m.to)}&subject=${enc(m.subject)}&body=${enc(m.body)}`,
      gmail: `https://mail.google.com/mail/?view=cm&fs=1&to=${enc(m.to)}&su=${enc(m.subject)}&body=${enc(m.body)}`,
    };
  }

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* fall through to the old way */ }
    const ta = document.createElement("textarea");
    ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.append(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    ta.remove();
    return ok;
  }
  const status = review.querySelector('[data-r="copied"]');
  const say = (msg) => { status.textContent = msg; };

  function showReview() {
    mail = buildMail();
    const l = links(mail);
    review.querySelector('[data-r="to"]').textContent = mail.to;
    review.querySelector('[data-r="to2"]').textContent = mail.to;
    review.querySelector('[data-r="subject"]').textContent = mail.subject;
    review.querySelector('[data-r="body"]').textContent = mail.body;
    const mt = review.querySelector('[data-send="mailto"]');
    mt.href = l.mailto;
    mt.dataset.long = l.fits ? "" : "1";
    review.querySelector('[data-send="outlook"]').href = l.outlook;
    review.querySelector('[data-send="gmail"]').href = l.gmail;
    say("");
    form.hidden = true;
    review.hidden = false;
    review.scrollIntoView({ block: "start" });
    review.focus({ preventScroll: true });
  }
  function showForm(focus = true) {
    review.hidden = true;
    form.hidden = false;
    if (focus) { form.scrollIntoView({ block: "start" }); field("company").focus({ preventScroll: true }); }
  }

  // Buttons elsewhere on the page can preselect the purpose, e.g. 資料を請求する.
  document.querySelectorAll("[data-purpose]").forEach((a) => a.addEventListener("click", () => {
    const r = form.querySelector(`input[name="purpose"][value="${a.dataset.purpose}"]`);
    if (r) { r.checked = true; clearError("purpose"); saveDraft(); }
    showForm(false);
  }));

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const errors = validate();
    if (errors.length) {
      const first = errors[0] === "purpose" ? form.querySelector('input[name="purpose"]') : field(errors[0]);
      first.focus();
      return;
    }
    saveDraft();
    showReview();
  });
  form.addEventListener("input", (e) => {
    if (e.target.name === "message") updateCount();
    if (e.target.name && form.querySelector(`[data-field="${e.target.name}"].invalid`)) clearError(e.target.name);
    saveDraft();
  });
  form.addEventListener("change", saveDraft);

  review.querySelector("[data-back]").addEventListener("click", () => showForm());
  review.querySelector('[data-send="mailto"]').addEventListener("click", async (e) => {
    const long = Boolean(e.currentTarget.dataset.long);
    const ok = await copyText(mail.body);
    if (long) say(ok ? "本文が長いため、クリップボードにコピーしました。メール作成画面に貼り付けてください。"
                     : "本文が長いため、メールアプリには入りきりません。上の文面を選択してコピーしてください。");
    else say(ok ? "メール作成画面を開きます。本文が空、または途中で切れている場合は、コピー済みの本文を貼り付けてください。"
                : "メール作成画面を開きます。本文が空の場合は、上の文面を選択してコピーしてください。");
  });
  review.querySelector('[data-send="copy"]').addEventListener("click", async () => {
    const ok = await copyText(`宛先：${mail.to}\n件名：${mail.subject}\n\n${mail.body}`);
    say(ok ? "宛先・件名・本文をコピーしました。お使いのメールに貼り付けて送信してください。"
           : "コピーできませんでした。上の文面を選択してコピーしてください。");
  });

  loadDraft();
  updateCount();
}

document.addEventListener("DOMContentLoaded", () => {
  setContact();
  initInquiry();

  const items = document.querySelectorAll(".reveal");
  if (!("IntersectionObserver" in window)) { items.forEach((el) => el.classList.add("in")); return; }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
  }, { rootMargin: "0px 0px -10% 0px" });
  items.forEach((el) => io.observe(el));
});
