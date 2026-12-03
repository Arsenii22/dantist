// Лендинг «Имплантация» — квиз, формы, попап, мелкая анимация.

// Куда отправлять заявки: FormSubmit пересылает их письмом на почту клиники.
// Первая заявка с сайта присылает на эту почту письмо «Confirm your email» — по ссылке в нём нужно один раз нажать подтверждение,
// после этого заявки приходят обычными письмами. Если адрес пустой — форма показывает «Спасибо», но никуда не отправляет.
const FORM_ENDPOINT = "https://formsubmit.co/ajax/elbrustom@mail.ru";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

// ---------- цели Яндекс Метрики (счётчик 114179159, тип цели «JavaScript-событие») ----------
// form_sent — любая отправленная заявка; плюс отдельная цель на каждую форму (data-goal у формы):
// quiz_sent, form_diagnostika, form_footer, form_popup.
// quiz_start — ответил на 1-й вопрос квиза, quiz_contacts — дошёл до шага с телефоном,
// modal_open — открыл попап «Записаться», phone_click — нажал на номер телефона.
const YM_ID = 114179159;
const goal = name => { try { if (typeof ym === "function") ym(YM_ID, "reachGoal", name); } catch {} };
const fired = new Set();
const goalOnce = name => { if (!fired.has(name)) { fired.add(name); goal(name); } };
document.addEventListener("click", e => { if (e.target.closest('a[href^="tel:"]')) goal("phone_click"); });

// ---------- хедер ----------
const header = $(".header");
const onScroll = () => header.classList.toggle("is-solid", scrollY > 30);
addEventListener("scroll", onScroll, { passive: true }); onScroll();

const burger = $(".burger"), nav = $(".nav");
burger.addEventListener("click", () => {
  const open = nav.classList.toggle("is-open");
  burger.setAttribute("aria-expanded", open);
});
$$(".nav a").forEach(a => a.addEventListener("click", () => { nav.classList.remove("is-open"); burger.setAttribute("aria-expanded", false); }));

// ---------- попап ----------
const modal = $("[data-modal-box]");
const openModal = () => { modal.hidden = false; document.body.style.overflow = "hidden"; setTimeout(() => $("input", modal).focus(), 50); };
const closeModal = () => { modal.hidden = true; document.body.style.overflow = ""; };
$$("[data-modal]").forEach(b => b.addEventListener("click", () => { openModal(); goal("modal_open"); }));
modal.addEventListener("click", e => { if (e.target === modal || e.target.closest("[data-close]")) closeModal(); });
addEventListener("keydown", e => { if (e.key === "Escape" && !modal.hidden) closeModal(); });

// ---------- маска телефона ----------
function formatPhone(v) {
  let d = v.replace(/\D/g, "");
  if (d.startsWith("8")) d = "7" + d.slice(1);
  if (!d.startsWith("7")) d = "7" + d;
  d = d.slice(0, 11);
  const p = [d.slice(1, 4), d.slice(4, 7), d.slice(7, 9), d.slice(9, 11)];
  let out = "+7";
  if (p[0]) out += " (" + p[0];
  if (p[0].length === 3) out += ")";
  if (p[1]) out += " " + p[1];
  if (p[2]) out += "-" + p[2];
  if (p[3]) out += "-" + p[3];
  return out;
}
$$("[data-phone]").forEach(inp => {
  inp.addEventListener("focus", () => { if (!inp.value) inp.value = "+7 ("; });
  inp.addEventListener("blur", () => { if (inp.value.replace(/\D/g, "").length <= 1) inp.value = ""; });
  inp.addEventListener("input", () => { inp.value = formatPhone(inp.value); inp.classList.remove("is-bad"); });
});
const phoneOk = inp => inp.value.replace(/\D/g, "").length === 11;

// ---------- отправка ----------
async function send(form, answers) {
  // плоские поля с русскими названиями — FormSubmit кладёт их в письмо таблицей
  const data = {
    "Имя": form.name.value.trim(),
    "Телефон": form.phone.value,
    "Форма": form.dataset.form,
    ...(answers || {}),
    "Страница": location.href,
    _subject: "Заявка с лендинга «Имплантация»: " + form.dataset.form,
    _template: "table",
    _captcha: "false",
  };
  if (!FORM_ENDPOINT) { console.info("Заявка (FORM_ENDPOINT не задан):", data); return true; }
  try {
    const r = await fetch(FORM_ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(data) });
    const j = await r.json().catch(() => ({}));
    // до подтверждения почты FormSubmit отвечает success: "false" и письмо не отправляет — поэтому подтвердить нужно до запуска рекламы
    if (j.success === "false" || j.success === false) console.warn("FormSubmit:", j.message);
    if (r.ok) { goal("form_sent"); if (form.dataset.goal) goal(form.dataset.goal); }
    return r.ok;
  } catch { return false; }
}

function validate(form) {
  const ph = form.phone;
  if (!phoneOk(ph)) { ph.classList.add("is-bad"); ph.focus(); return false; }
  if (!form.agree.checked) { form.agree.focus(); return false; }
  return true;
}

$$("form[data-form]").forEach(form => {
  if (form.closest("[data-quiz]")) return;
  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (!validate(form)) return;
    const btn = $("button[type=submit]", form); btn.disabled = true;
    const ok = await send(form);
    btn.disabled = false;
    $(".form__err", form)?.remove();
    if (ok) { form.reset(); $(".form__ok", form).hidden = false; }
    else form.insertAdjacentHTML("beforeend", '<p class="form__err">Не получилось отправить. Позвоните нам: <a href="tel:+79131934433">+7 (913) 193-44-33</a></p>');
  });
});

// ---------- квиз ----------
const quiz = $("[data-quiz]");
if (quiz) {
  const steps = $$("[data-q]", quiz);
  const QUESTIONS = 3;
  const next = $("[data-next]", quiz), prev = $("[data-prev]", quiz);
  const bar = $("[data-bar]", quiz), label = $("[data-step-label]", quiz);
  let i = 0;

  const answered = s => $$("input:checked", s).length > 0;
  const show = n => {
    steps[i].classList.remove("is-active");
    i = n;
    steps[i].classList.add("is-active");
    const isQ = i < QUESTIONS, done = steps[i].dataset.q === "done";
    if (i === QUESTIONS) goalOnce("quiz_contacts");
    bar.style.width = (done ? 100 : (i / QUESTIONS) * 100) + "%";
    label.textContent = isQ ? `Вопрос ${i + 1} из ${QUESTIONS}` : done ? "Готово" : "Последний шаг";
    next.hidden = !isQ;
    prev.hidden = i === 0 || done;
    next.disabled = isQ && !answered(steps[i]);
    next.textContent = i === QUESTIONS - 1 ? "Последний шаг" : "Далее";
    if (n > 0 && quiz.getBoundingClientRect().top < 0) quiz.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  quiz.addEventListener("change", e => {
    const inp = e.target, step = steps[i];
    if (i === 0) goalOnce("quiz_start");
    if (inp.type === "checkbox" && step.hasAttribute("data-multi") && inp.checked) {
      // «Ничего из перечисленного» и «Не знаю» снимают остальные галочки и наоборот
      $$("input", step).forEach(o => { if (o !== inp && (inp.hasAttribute("data-solo") || o.hasAttribute("data-solo"))) o.checked = false; });
    }
    if (i < QUESTIONS) next.disabled = !answered(step);
    // одиночный выбор — сразу дальше
    if (inp.type === "radio") setTimeout(() => show(i + 1), 280);
  });
  next.addEventListener("click", () => { if (answered(steps[i])) show(i + 1); });
  prev.addEventListener("click", () => show(i - 1));

  const form = $("form", quiz);
  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (!validate(form)) return;
    const answers = {};
    steps.slice(0, QUESTIONS).forEach(s => { answers[$("legend", s).textContent] = $$("input:checked", s).map(x => x.value).join(", "); });
    const btn = $("button[type=submit]", form); btn.disabled = true;
    const ok = await send(form, answers);
    btn.disabled = false;
    $(".form__err", form)?.remove();
    if (ok) show(steps.length - 1);
    else form.insertAdjacentHTML("beforeend", '<p class="form__err">Не получилось отправить. Позвоните нам: <a href="tel:+79131934433">+7 (913) 193-44-33</a></p>');
  });
  show(0);
}

// ---------- до/после ----------
$$(".case__toggle").forEach(b => b.addEventListener("click", () => {
  const c = b.closest(".case"), open = c.classList.toggle("is-open");
  b.textContent = open ? "Показать результат" : "Показать, как было";
  $(".case__tag", c).textContent = open ? "До" : "После";
}));

// ---------- первый экран: фото слегка следует за курсором ----------
const media = $(".hero__media");
if (media && matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) {
  const photo = $("[data-tilt]", media), img = $("img", photo), badges = $$("[data-float]", media);
  $(".hero").addEventListener("mousemove", e => {
    const x = e.clientX / innerWidth - .5, y = e.clientY / innerHeight - .5;
    photo.style.transform = `perspective(1200px) rotateY(${x * 6}deg) rotateX(${-y * 6}deg)`;
    img.style.transform = `scale(1.08) translate(${-x * 14}px, ${-y * 14}px)`;
    badges.forEach((b, k) => b.style.transform = `translate(${x * (k ? -22 : 26)}px, ${y * (k ? -18 : 20)}px)`);
  });
  $(".hero").addEventListener("mouseleave", () => { photo.style.transform = ""; img.style.transform = ""; badges.forEach(b => b.style.transform = ""); });
}

// ---------- появление блоков ----------
const io = "IntersectionObserver" in window && !location.search.includes("shot") && new IntersectionObserver(es => es.forEach(en => {
  if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
}), { threshold: .12 });
if (io) $$(".sec__title, .sec__sub, .why__item, .quiz, .step, .invite, .dpoints li, .dentium__media, .lead__card, .lead__media, .doc, .case, .faq details").forEach((el, k) => {
  el.classList.add("reveal"); el.style.transitionDelay = (k % 3) * 80 + "ms"; io.observe(el);
});

$("[data-year]").textContent = new Date().getFullYear();
