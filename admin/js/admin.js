/* MYTHORIA — ADMIN CORE */

const SUPABASE_URL = "https://zngagaolaiidgyxoldsh.supabase.co";
const SUPABASE_KEY = "sb_publishable_e0wd6fhM_Fr7gsKkKzT2RA_vAReV50F";

if (!window.supabase) {
  throw new Error("Supabase library did not load.");
}

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = id => document.getElementById(id);

let books = [];
let chapters = [];
let trashMode = false;
let currentCover = "";
let selectedCoverFile = null;
let loading = false;
let currentChapter = null;

const labels = {
  draft: "Draft",
  coming_soon: "Coming Soon",
  ongoing: "Ongoing",
  completed: "Completed",
  published: "Published",
  archived: "Archived"
};

function message(text) {
  const element = $("message");
  if (element) element.textContent = text;
}

function slugify(text) {
  return text.toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function makeButton(text, cls, fn) {
  const button = document.createElement("button");
  button.textContent = text;
  button.className = cls;
  button.type = "button";
  button.onclick = fn;
  return button;
}

/* BEYOND THE GENRES FLAG (works with or without a DB column) */

const BEYOND_GENRE_SLUGS = new Set([
  "the-queen-they-betrayed",
  "when-justice-dies"
]);

function isBeyondGenreBook(book) {
  if (!book) return false;
  if (typeof book.is_beyond_genre === "boolean") return book.is_beyond_genre;
  if (Array.isArray(book.tags)) return book.tags.includes("beyond_genres");
  return BEYOND_GENRE_SLUGS.has(book.slug);
}

function readBeyondCheckbox() {
  const box = $("bookBeyondGenre") || $("bookBeyondGenres");
  return Boolean(box?.checked);
}

function setBeyondCheckbox(book) {
  const box = $("bookBeyondGenre") || $("bookBeyondGenres");
  if (box) box.checked = isBeyondGenreBook(book);
}

/* ANNOUNCEMENTS (Notifications tab — localStorage, no DB table required) */

const ANNOUNCEMENT_STORAGE_KEY = "mythoria_announcement_v1";
const DEFAULT_ANNOUNCEMENT = {
  badge: "1-MONTH FREE READING",
  title: "Free Reading Pass Coming Soon",
  body: "Enjoy 1 month of free reading across eligible MYTHORIA stories on Home, Books, and Discover.",
  ctaText: "Explore Books",
  ctaHref: "books.html",
  enabled: true
};

function getAnnouncementConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem(ANNOUNCEMENT_STORAGE_KEY) || "null");
    if (saved && typeof saved === "object") {
      return { ...DEFAULT_ANNOUNCEMENT, ...saved };
    }
  } catch (_) {}
  return { ...DEFAULT_ANNOUNCEMENT };
}

function loadAnnouncements() {
  const ann = getAnnouncementConfig();
  if ($("announcementBadge")) $("announcementBadge").value = ann.badge;
  if ($("announcementTitle")) $("announcementTitle").value = ann.title;
  if ($("announcementBody")) $("announcementBody").value = ann.body;
  if ($("announcementCtaText")) $("announcementCtaText").value = ann.ctaText;
  if ($("announcementCtaHref")) $("announcementCtaHref").value = ann.ctaHref;
  if ($("announcementEnabled")) $("announcementEnabled").checked = ann.enabled !== false;
}

function saveAnnouncementFromForm() {
  const next = {
    badge: ($("announcementBadge")?.value || DEFAULT_ANNOUNCEMENT.badge).trim(),
    title: ($("announcementTitle")?.value || DEFAULT_ANNOUNCEMENT.title).trim(),
    body: ($("announcementBody")?.value || DEFAULT_ANNOUNCEMENT.body).trim(),
    ctaText: ($("announcementCtaText")?.value || DEFAULT_ANNOUNCEMENT.ctaText).trim(),
    ctaHref: ($("announcementCtaHref")?.value || DEFAULT_ANNOUNCEMENT.ctaHref).trim(),
    enabled: $("announcementEnabled") ? Boolean($("announcementEnabled").checked) : true
  };
  localStorage.setItem(ANNOUNCEMENT_STORAGE_KEY, JSON.stringify(next));
  window.MythoriaAnnouncements?.set?.(next);
  message("Announcement saved for MYTHORIA.");
}

function clearAnnouncementOverride() {
  localStorage.removeItem(ANNOUNCEMENT_STORAGE_KEY);
  window.MythoriaAnnouncements?.reset?.();
  loadAnnouncements();
  message("Announcement reset to default 1-Month Free Reading pass.");
}

/* ADMIN NAVIGATION */

const adminPages = {
  books: "booksPage",
  chapters: "chaptersPage",
  frontmatter: "frontMatterPage",
  media: "mediaPage",
  reviews: "reviewsPage",
  homepage: "homepagePage",
  genres: "genresPage",
  notifications: "notificationsPage",
  settings: "settingsPage",
  security: "securityPage"
};

async function showAdminPage(page, button) {
  Object.values(adminPages).forEach(id => {
    const section = $(id);
    if (section) section.classList.add("hidden");
  });

  $("editor")?.classList.add("hidden");

  document.querySelectorAll("nav button").forEach(item => {
    item.classList.remove("active");
  });

  button?.classList.add("active");

  const pageId = adminPages[page];
  if (pageId) $(pageId)?.classList.remove("hidden");

  const title = button?.textContent.trim() || page;
  if ($("pageTitle")) $("pageTitle").textContent = title;

  if (page === "books") {
    await loadBooks();
  }

  if (page === "chapters") {
    if (!books.length) await loadBooks();

    const select = $("chapterBook");
    if (select) {
      select.innerHTML = '<option value="">Choose a book</option>';

      books.forEach(book => {
        select.add(new Option(book.title, book.id));
      });
    }

    await loadChapters();
  }

  if (page === "frontmatter") {
    await loadFrontMatter();
  }

  if (page === "notifications") {
    loadAnnouncements();
  }
}

document.querySelectorAll("nav button[data-page]").forEach(button => {
  button.addEventListener("click", () => {
    showAdminPage(button.dataset.page, button);
  });
});

$("saveAnnouncementBtn")?.addEventListener("click", saveAnnouncementFromForm);
$("resetAnnouncementBtn")?.addEventListener("click", clearAnnouncementOverride);

$("resetAnnouncementBtn")?.addEventListener("click", clearAnnouncementOverride);
