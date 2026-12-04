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
const bookingHome = booking.parentElement;
const bookingDialog = $("#booking-dialog");
const dialogPanel = $(".booking-dialog__panel", bookingDialog);
const bookingFields = booking.elements;
const bookingControls = $(".form__controls", booking);
const bookingButton = $('button[type="submit"]', booking);
const bookingButtonLabel = bookingButton.textContent;
const bookingStatus = $(".form__status", booking);
const bookingError = $(".form__err", booking);
let bookingTrigger;

if (typeof bookingDialog.showModal === "function") {
  $$('a[href="#hygiene-booking"]').forEach(link => {
    link.setAttribute("aria-haspopup", "dialog");
    link.addEventListener("click", event => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      bookingTrigger = link.closest(".nav") && getComputedStyle(burger).display !== "none" ? burger : link;
      dialogPanel.append(booking);
      bookingDialog.showModal();
      $("#booking-dialog-title").focus({ preventScroll: true });
    });
  });

  $(".booking-dialog__close", bookingDialog).addEventListener("click", () => bookingDialog.close());
  let pressedBackdrop = false;
  bookingDialog.addEventListener("pointerdown", event => { pressedBackdrop = event.target === bookingDialog; });
  bookingDialog.addEventListener("click", event => {
    if (pressedBackdrop && event.target === bookingDialog) bookingDialog.close();
    pressedBackdrop = false;
  });
  bookingDialog.addEventListener("close", () => {
    bookingHome.append(booking);
    bookingTrigger?.focus({ preventScroll: true });
  });
}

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
  const submittedInDialog = bookingDialog.open;
  bookingControls.disabled = true;
  bookingButton.textContent = "Отправляем заявку…";
  bookingStatus.textContent = "Отправляем заявку…";

  const accepted = await sendBooking(booking, phone);
  bookingControls.disabled = false;
  bookingButton.textContent = bookingButtonLabel;
  bookingStatus.textContent = "";

  if (!accepted) {
    bookingError.hidden = false;
    if (!submittedInDialog || bookingDialog.open) bookingError.focus();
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

// ---------- фотографии до и после ----------
const approvedResultPairs = [];

function renderResults(pairs) {
  const results = $("#results");
  const cases = $("#results-slides");
  const template = $("#comparison-template");

  pairs.forEach((pair, index) => {
    const card = template.content.cloneNode(true);
    if (pair) {
      const photos = {};
      for (const [side, label] of [["before", "до"], ["after", "после"]]) {
        const placeholder = $(`.case__${side}`, card);
        const photo = document.createElement("img");
        photo.className = placeholder.className.replace(" photo-placeholder", "");
        photo.alt = `Снимок ${label}, случай ${index + 1}`;
        photo.loading = "lazy";
        photo.decoding = "async";
        photo.src = pair[side];
        photos[side] = photo;
        placeholder.replaceWith(photo);
      }

      const figure = $(".case", card);
      const toggle = $(".case__toggle", card);
      const tag = $(".case__tag", card);
      const caption = $("figcaption", card);
      if (pair.caption) {
        caption.textContent = pair.caption;
        caption.hidden = false;
      }

      function showBefore(before) {
        figure.classList.toggle("is-before", before);
        const label = before ? "Показать результат" : "Показать, как было";
        toggle.textContent = label;
        toggle.setAttribute("aria-label", `${label}, случай ${index + 1}`);
        tag.textContent = before ? "До" : "После";
        photos.before.setAttribute("aria-hidden", String(!before));
        photos.after.setAttribute("aria-hidden", String(before));
      }

      showBefore(false);
      toggle.addEventListener("click", () => showBefore(!figure.classList.contains("is-before")));
      toggle.hidden = false;
      tag.hidden = false;
    }
    cases.append(card);
  });

  results.hidden = false;
}

const localPreview = location.protocol === "file:" ||
  ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);

function loadLocalResults() {
  const source = document.createElement("script");
  source.src = "local-preview/results.js";

  function showLocalResults() {
    const pairs = window.elbrusLocalResultPairs;
    delete window.elbrusLocalResultPairs;
    source.remove();

    if (Array.isArray(pairs) && pairs.length) {
      $("#results-title").textContent = "До и после стоматологического лечения";
      $("#results-caption").hidden = true;
      renderResults(pairs);
    } else {
      $("#results-caption").textContent = "Предпросмотр. Здесь появятся фотографии до и после профессиональной гигиены.";
      renderResults(Array(3).fill(null));
    }
    if (location.hash === "#results") $("#results").scrollIntoView({ behavior: "instant" });
  }

  source.onload = showLocalResults;
  source.onerror = showLocalResults;
  document.head.append(source);
}

if (approvedResultPairs.length) {
  renderResults(approvedResultPairs);
} else if (localPreview) {
  loadLocalResults();
}

// ---------- галерея клиники ----------
const clinicGallery = $(".clinic__gallery");
const clinicTrack = $("#clinic-slides");
const clinicSlides = Array.from(clinicTrack.children);
const clinicControls = $("[data-carousel-controls]", clinicGallery);
let clinicSlide = 0;

function showClinicSlide(index) {
  clinicSlides[clinicSlide].hidden = true;
  clinicSlide = (index + clinicSlides.length) % clinicSlides.length;
  clinicSlides[clinicSlide].hidden = false;
  $("[data-position]", clinicControls).textContent = `${clinicSlide + 1} / ${clinicSlides.length}`;
}

$("[data-prev]", clinicControls).addEventListener("click", () => showClinicSlide(clinicSlide - 1));
$("[data-next]", clinicControls).addEventListener("click", () => showClinicSlide(clinicSlide + 1));
showClinicSlide(0);
clinicControls.hidden = false;

let clinicTouchStart;
clinicTrack.addEventListener("pointerdown", event => {
  if (event.isPrimary && event.pointerType === "touch") clinicTouchStart = event;
});
clinicTrack.addEventListener("pointercancel", () => { clinicTouchStart = null; });
clinicTrack.addEventListener("pointerup", event => {
  if (clinicTouchStart?.pointerId !== event.pointerId) return;
  const horizontal = event.clientX - clinicTouchStart.clientX;
  const vertical = event.clientY - clinicTouchStart.clientY;
  clinicTouchStart = null;
  if (Math.abs(horizontal) > 40 && Math.abs(horizontal) > Math.abs(vertical)) {
    showClinicSlide(clinicSlide + (horizontal < 0 ? 1 : -1));
  }
});

// ---------- движение первого экрана ----------
const hero = $(".hero");
const heroMedia = $(".hero__media", hero);
const heroMotion = matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");

function resetHeroMotion() {
  for (const property of ["--hero-tilt-x", "--hero-tilt-y", "--hero-shift-x", "--hero-shift-y"]) {
    heroMedia.style.removeProperty(property);
  }
}

hero.addEventListener("pointermove", event => {
  if (!heroMotion.matches || event.pointerType !== "mouse") return;
  const { left, top, width, height } = hero.getBoundingClientRect();
  const x = (event.clientX - left) / width - .5;
  const y = (event.clientY - top) / height - .5;
  heroMedia.style.setProperty("--hero-tilt-x", `${-y * 7}deg`);
  heroMedia.style.setProperty("--hero-tilt-y", `${x * 8}deg`);
  heroMedia.style.setProperty("--hero-shift-x", `${x * 22}px`);
  heroMedia.style.setProperty("--hero-shift-y", `${y * 18}px`);
});
hero.addEventListener("pointerleave", resetHeroMotion);
heroMotion.addEventListener("change", resetHeroMotion);

// ---------- появление блоков ----------
const io = "IntersectionObserver" in window && new IntersectionObserver(es => es.forEach(en => {
  if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
}), { threshold: .12 });
if (io) $$(".sec__title, .sec__sub, .lead__card").forEach((el, k) => {
  el.classList.add("reveal"); el.style.transitionDelay = (k % 3) * 80 + "ms"; io.observe(el);
});

$("[data-year]").textContent = new Date().getFullYear();
if (location.protocol !== "file:") startAnalytics();
