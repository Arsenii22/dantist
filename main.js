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

function readCampaignParams(params) {
  const campaign = {};
  for (const key of campaignKeys) {
    const value = params.get(key)?.trim();
    if (value) campaign[key] = value;
  }
  return campaign;
}

function getBookingCampaign() {
  const current = readCampaignParams(new URLSearchParams(location.search));
  try {
    // Новый размеченный переход заменяет кампанию целиком, чтобы метки не смешивались.
    if (Object.keys(current).length) {
      sessionStorage.setItem(campaignStorageKey, new URLSearchParams(current).toString());
    } else {
      return readCampaignParams(new URLSearchParams(sessionStorage.getItem(campaignStorageKey)));
    }
  } catch {
    // При недоступном хранилище метки текущего перехода всё равно попадут в заявку.
  }
  return current;
}

const bookingCampaign = getBookingCampaign();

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
    _captcha: "false",
  };
  try {
    const response = await fetch(FORM_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return false;
    const result = await response.json();
    return result?.success === true || result?.success === "true";
  } catch {
    return false;
  }
}

function showFieldError(field, invalid) {
  const message = document.getElementById(field.getAttribute("aria-describedby"));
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
  [bookingFields.name, () => /\p{L}/u.test(bookingFields.name.value)],
  [bookingFields.phone, () => Boolean(normalizePhone(bookingFields.phone.value))],
  [bookingFields.agree, () => bookingFields.agree.checked],
];

bookingChecks.forEach(([field, check]) => {
  field.addEventListener("input", () => {
    if (field.hasAttribute("aria-invalid") && check()) showFieldError(field, false);
  });
});

booking.addEventListener("submit", async event => {
  event.preventDefault();
  if (bookingControls.disabled) return;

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
const io = "IntersectionObserver" in window && !location.search.includes("shot") && new IntersectionObserver(es => es.forEach(en => {
  if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
}), { threshold: .12 });
if (io) $$(".sec__title, .sec__sub, .step, .clinic__photo, .clinic__points li, .lead__card, .faq details").forEach((el, k) => {
  el.classList.add("reveal"); el.style.transitionDelay = (k % 3) * 80 + "ms"; io.observe(el);
});

$("[data-year]").textContent = new Date().getFullYear();
