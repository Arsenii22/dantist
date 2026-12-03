// Лендинг «Эльбрус» — меню, форма записи и анимации.

// FormSubmit пересылает заявки на адрес клиники после подтверждения получателя.
const FORM_ENDPOINT = "https://formsubmit.co/ajax/elbrustom@mail.ru";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

// ---------- цели Яндекс Метрики (счётчик 114179159, тип цели «JavaScript-событие») ----------
// form_hygiene — подтверждённая заявка на гигиену, form_sent — общая цель сайта.
const YM_ID = 114179159;
function goal(name) {
  try {
    if (name && typeof window.ym === "function") window.ym(YM_ID, "reachGoal", name);
  } catch {
    // Сбой аналитики не мешает записи и переходу по ссылкам.
  }
}
document.addEventListener("click", e => {
  const contact = e.target.closest('a[href^="tel:"], a[data-contact-goal]');
  if (contact) goal(contact.dataset.contactGoal || "phone_click");
});

// ---------- хедер ----------
const header = $(".header");
const onScroll = () => header.classList.toggle("is-solid", scrollY > 30);
addEventListener("scroll", onScroll, { passive: true }); onScroll();

const burger = $(".burger"), nav = $(".nav");
function setMenuOpen(open) {
  nav.classList.toggle("is-open", open);
  burger.setAttribute("aria-expanded", String(open));
}

burger.addEventListener("click", () => setMenuOpen(!nav.classList.contains("is-open")));
$$(".nav a").forEach(link => link.addEventListener("click", () => setMenuOpen(false)));
document.addEventListener("keydown", event => {
  if (event.key !== "Escape" || !nav.classList.contains("is-open")) return;
  setMenuOpen(false);
  burger.focus();
});

// ---------- источник заявки ----------
const campaignKeys = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "utm_id", "yclid"];
const campaignStorageKey = "elbrus.booking.campaign";
const unsafeText = /[<>\u0000-\u001f\u007f]/u;

function readCampaignParams(params) {
  const campaign = {};
  for (const key of campaignKeys) {
    const value = params.get(key);
    if (value?.trim() && value.length <= 256 && !unsafeText.test(value)) campaign[key] = value.trim();
  }
  return campaign;
}

function getBookingCampaign(current) {
  try {
    // Новый размеченный переход заменяет кампанию целиком, чтобы метки не смешивались.
    const query = new URLSearchParams(location.search);
    const tagged = campaignKeys.some(key => query.has(key));
    const navigation = performance.getEntriesByType("navigation")[0]?.type;
    const saved = sessionStorage.getItem(campaignStorageKey);
    if (saved !== null && (!tagged || navigation === "reload" || navigation === "back_forward")) {
      return readCampaignParams(new URLSearchParams(saved));
    }
    if (tagged) sessionStorage.setItem(campaignStorageKey, new URLSearchParams(current).toString());
  } catch {
    // При недоступном хранилище метки текущего перехода всё равно попадут в заявку.
  }
  return current;
}

const landingCampaign = readCampaignParams(new URLSearchParams(location.search));
const bookingCampaign = getBookingCampaign(landingCampaign);

// Свободный текст кампании остаётся в заявке. В публичный URL попадают только известные
// каналы и числовой идентификатор рекламного клика. Сохраняем рабочие якоря страницы.
function startAnalytics() {
  const page = new URL(location.pathname, location.origin);
  if (/^(yandex|ya|direct|google|vk|telegram|organic)$/i.test(landingCampaign.utm_source || "")) {
    page.searchParams.set("utm_source", landingCampaign.utm_source);
  }
  if (/^(cpc|ppc|organic|referral|social|email|display)$/i.test(landingCampaign.utm_medium || "")) {
    page.searchParams.set("utm_medium", landingCampaign.utm_medium);
  }
  if (/^\d{1,32}$/.test(landingCampaign.yclid || "")) page.searchParams.set("yclid", landingCampaign.yclid);
  if (document.getElementById(location.hash.slice(1))) page.hash = location.hash;
  if (page.href !== location.href) {
    history.replaceState(history.state, "", page);
  }

  window.ym = window.ym || function () { (window.ym.a ||= []).push(arguments); };
  window.ym.l = Date.now();
  window.ym(YM_ID, "init", {
    url: page.origin + page.pathname + page.search,
    referrer: document.referrer ? new URL(document.referrer).origin : "",
    webvisor: false, clickmap: true, accurateTrackBounce: true, trackLinks: true,
  });
  for (const src of ["https://mc.yandex.ru/metrika/tag.js?id=" + YM_ID, "https://cdn.callibri.ru/callibri.js"]) {
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    document.head.append(script);
  }
}

// ---------- финальная запись ----------
function normalizePhone(value) {
  const text = value.trim();
  if (!/^\+?[\d\s().–—-]+$/.test(text)) return "";
  const digits = text.replace(/\D/g, "");
  if (digits.length === 10 && !text.startsWith("+")) return "+7" + digits;
  if (/^[78]\d{10}$/.test(digits) && (!text.startsWith("+") || digits.startsWith("7"))) {
    return "+7" + digits.slice(1);
  }
  return "";
}

async function sendBooking(form, phone) {
  if (!FORM_ENDPOINT) return false;
  const { name, callTime } = form.elements;
  const source = bookingCampaign.utm_source || (bookingCampaign.yclid ? "Яндекс Директ" : "");
  const data = {
    "Имя": name.value.trim(),
    "Телефон": phone,
    "Форма": form.dataset.form,
    ...(callTime.value.trim() ? { "Удобное время для звонка": callTime.value.trim() } : {}),
    "Страница": location.origin + location.pathname,
    ...bookingCampaign,
    ...(source ? { "Источник обращения": source } : {}),
    _subject: "Заявка с сайта «Эльбрус»: " + form.dataset.form,
    _template: "table",
    _honey: form.elements._honey.value,
  };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(FORM_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(data),
      signal: controller.signal,
      redirect: "error",
    });
    if (!response.ok) return false;
    const result = await response.json();
    return result?.success === true || result?.success === "true";
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

function showFieldError(field, invalid) {
  const message = field.closest(".field, .form__consent").querySelector(".field__error");
  message.hidden = !invalid;
  if (invalid) field.setAttribute("aria-invalid", "true");
  else field.removeAttribute("aria-invalid");
}

const booking = $("#hygiene-booking form");
const bookingFields = booking.elements;
const bookingControls = $(".form__controls", booking);
const bookingButton = $('button[type="submit"]', booking);
const bookingButtonLabel = bookingButton.textContent;
const bookingStatus = $(".form__status", booking);
const bookingError = $(".form__err", booking);
const bookingChecks = [
  [bookingFields.name, () => bookingFields.name.value.length <= bookingFields.name.maxLength &&
    /^[\p{L}\p{M}]+(?:[ ’'ʼ.\p{Pd}]+[\p{L}\p{M}]+)*\.?$/u.test(bookingFields.name.value.trim())],
  [bookingFields.phone, () => bookingFields.phone.value.length <= bookingFields.phone.maxLength &&
    Boolean(normalizePhone(bookingFields.phone.value))],
  [bookingFields.callTime, () => bookingFields.callTime.value.length <= bookingFields.callTime.maxLength &&
    !unsafeText.test(bookingFields.callTime.value)],
  [bookingFields.agree, () => bookingFields.agree.checked],
];

bookingChecks.forEach(([field, check]) => {
  field.addEventListener("input", () => {
    if (field.hasAttribute("aria-invalid") && check()) showFieldError(field, false);
  });
});

booking.addEventListener("input", () => {
  if (!bookingStatus.classList.contains("form__ok")) return;
  bookingStatus.classList.remove("form__ok");
  bookingStatus.textContent = "";
  bookingButton.disabled = false;
});

booking.addEventListener("submit", async event => {
  event.preventDefault();
  if (bookingButton.disabled || bookingControls.disabled || bookingFields._honey.value) return;

  bookingStatus.textContent = "";
  bookingStatus.classList.remove("form__ok");
  bookingError.hidden = true;

  const invalidFields = bookingChecks.filter(([field, check]) => {
    const invalid = !check();
    showFieldError(field, invalid);
    return invalid;
  });
  if (invalidFields.length) {
    invalidFields[0][0].focus();
    return;
  }

  const phone = normalizePhone(bookingFields.phone.value);
  bookingControls.disabled = true;
  bookingButton.textContent = "Отправляем заявку…";
  bookingStatus.textContent = "Отправляем заявку…";

  const accepted = await sendBooking(booking, phone);
  bookingControls.disabled = false;
  bookingButton.textContent = bookingButtonLabel;
  bookingStatus.textContent = "";

  if (!accepted) {
    bookingError.hidden = false;
    bookingError.focus();
    return;
  }

  booking.reset();
  bookingButton.disabled = true;
  bookingStatus.classList.add("form__ok");
  bookingStatus.textContent = "Заявка принята. Администратор позвонит, чтобы согласовать время чистки.";
  goal("form_sent");
  goal(booking.dataset.goal);
});

booking.noValidate = true;
bookingButton.disabled = false;

// ---------- сравнение результата ----------
const approvedResultPairs = [];

if (approvedResultPairs.length) {
  const results = $("#results");
  const comparisons = $(".results__grid", results);
  const template = $("#comparison-template");

  approvedResultPairs.forEach(({ before, after }, index) => {
    const card = template.content.cloneNode(true);
    const comparison = $(".comparison", card);
    const range = $(".comparison__range", card);
    $(".comparison__before", card).src = before;
    $(".comparison__after", card).src = after;
    range.setAttribute("aria-label", `Сравнить снимки до и после, случай ${index + 1}`);

    const update = () => {
      const beforePercent = range.valueAsNumber;
      comparison.style.setProperty("--split", `${beforePercent}%`);
      range.setAttribute("aria-valuetext", `До: ${beforePercent} %, после: ${100 - beforePercent} %`);
    };

    range.addEventListener("input", update);
    update();
    comparisons.append(card);
  });

  results.hidden = false;
}

// ---------- появление блоков ----------
const io = "IntersectionObserver" in window && new IntersectionObserver(es => es.forEach(en => {
  if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
}), { threshold: .12 });
if (io) $$(".sec__title, .sec__sub, .step, .clinic__photo, .clinic__points li, .lead__card, .faq details").forEach((el, k) => {
  el.classList.add("reveal"); el.style.transitionDelay = (k % 3) * 80 + "ms"; io.observe(el);
});

$("[data-year]").textContent = new Date().getFullYear();
startAnalytics();
