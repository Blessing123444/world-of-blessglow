/* MYTHORIA — CHAPTER STUDIO */

let chapterShowTrash = false;

function syncEditorDeleteButtons(ch) {
  const hasSavedId = Boolean(ch?.id || $("chapterId")?.value);
  $("trashChapter")?.classList.toggle("hidden", !hasSavedId);
  $("deleteChapterPermanent")?.classList.toggle("hidden", !hasSavedId);
}

/* LOAD CHAPTERS */
async function loadChapters() {
  const bookId = $("chapterBook")?.value;
  const area = $("chapterList");
  if (!area) return;

  area.replaceChildren();
  $("chapterEditor")?.classList.add("hidden");
  syncEditorDeleteButtons(null);

  if (!bookId) {
    chapters = [];
    if ($("chapterMessage")) {
      $("chapterMessage").textContent = "Select a book to view its chapters.";
    }
    return;
  }

  if ($("chapterMessage")) $("chapterMessage").textContent = "Loading chapters...";

  const { data, error } = await db.from("chapters")
    .select("*")
    .eq("book_id", bookId)
    .order("display_order", { ascending: true })
    .order("chapter_number", { ascending: true });

  if (error) {
    if ($("chapterMessage")) {
      $("chapterMessage").textContent = "Could not load chapters: " + error.message;
    }
    return;
  }

  chapters = data || [];
  renderChapters();

  const activeCount = chapters.filter(ch => !ch.deleted_at).length;
  const trashCount = chapters.filter(ch => !!ch.deleted_at).length;
  if ($("chapterMessage")) {
    $("chapterMessage").textContent = `${activeCount} active · ${trashCount} in Trash`;
  }
}

/* DISPLAY CHAPTERS */
function renderChapters() {
  const area = $("chapterList");
  if (!area) return;

  area.replaceChildren();

  const filter = $("chapterFilter")?.value || "all";
  const list = chapters.filter(ch => {
    if (chapterShowTrash) return !!ch.deleted_at;
    if (ch.deleted_at) return false;
    return filter === "all" || ch.publication_status === filter;
  });

  if (!list.length) {
    area.textContent = chapterShowTrash ? "Chapter Trash is empty." : "No chapters found.";
    return;
  }

  list.forEach(ch => {
    const card = document.createElement("article");
    card.className = "chapter-card";

    const heading = document.createElement("h3");
    heading.textContent = `Chapter ${ch.chapter_number} — ${ch.title}`;

    const badge = document.createElement("span");
    badge.className = "status " + (ch.deleted_at ? "status-trash" : "status-" + ch.publication_status);
    badge.textContent = ch.deleted_at
      ? "Trash"
      : (ch.publication_status === "published" ? "Published" : "Draft");

    const actions = document.createElement("div");
    actions.className = "actions";

    if (ch.deleted_at) {
      actions.append(
        makeButton("Restore", "secondary", () => restoreChapter(ch)),
        makeButton("Delete Permanently", "danger", () => deleteChapterPermanent(ch))
      );
    } else {
      actions.append(
        makeButton("Edit", "secondary", () => editChapter(ch)),
        makeButton("Delete", "secondary", () => deleteChapter(ch)),
        makeButton("Delete Permanently", "danger", () => deleteChapterPermanent(ch))
      );
    }

    card.append(heading, badge, actions);
    area.append(card);
  });
}

/* NEW CHAPTER */
function newChapter() {
  if (!$("chapterBook")?.value) {
    alert("Select a book first.");
    return;
  }

  currentChapter = null;
  $("chapterForm").reset();
  $("chapterId").value = "";

  const activeNumbers = chapters
    .filter(ch => !ch.deleted_at)
    .map(ch => Number(ch.chapter_number) || 0);
  const next = activeNumbers.length ? Math.max(...activeNumbers) + 1 : 1;

  $("chapterEditorTitle").textContent = "New Chapter";
  $("chapterNumber").value = next;
  $("chapterOrder").value = next;
  $("chapterStatus").value = "draft";
  syncEditorDeleteButtons(null);

  $("chapterEditor").classList.remove("hidden");
  $("chapterEditor").scrollIntoView({ behavior: "smooth" });
}

/* EDIT CHAPTER */
function editChapter(ch) {
  currentChapter = ch;

  $("chapterId").value = ch.id;
  $("chapterNumber").value = ch.chapter_number;
  $("chapterTitle").value = ch.title;
  $("chapterContent").value = ch.content || "";
  $("chapterStatus").value = ch.publication_status;
  $("chapterOrder").value = ch.display_order ?? ch.chapter_number;
  syncEditorDeleteButtons(ch);

  $("chapterEditorTitle").textContent = "Edit Chapter";
  $("chapterEditor").classList.remove("hidden");
  $("chapterEditor").scrollIntoView({ behavior: "smooth" });
}

/* SAVE CHAPTER */
$("chapterForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  const button = $("saveChapter");
  if (!button || button.disabled) return;

  button.disabled = true;
  button.textContent = "Saving...";

  try {
    const bookId = $("chapterBook").value;
    const number = Number($("chapterNumber").value);
    const title = $("chapterTitle").value.trim();
    const content = $("chapterContent").value;
    const status = $("chapterStatus").value;

    if (!bookId) throw new Error("Select a book first.");
    if (!Number.isInteger(number) || number < 1) {
      throw new Error("Enter a valid chapter number.");
    }
    if (!title || !content.trim()) {
      throw new Error("Enter a chapter title and content.");
    }
    if (!["draft", "published"].includes(status)) {
      throw new Error("Choose a valid chapter status.");
    }

    const payload = {
      book_id: bookId,
      chapter_number: number,
      title,
      content,
      publication_status: status,
      published_at: status === "published"
        ? (currentChapter?.published_at || new Date().toISOString())
        : null,
      display_order: Math.max(1, Number($("chapterOrder").value) || number),
      updated_at: new Date().toISOString()
    };

    const id = $("chapterId").value;

    const result = id
      ? await db.from("chapters").update(payload)
          .eq("id", id).eq("book_id", bookId)
      : await db.from("chapters").insert(payload);

    if (result.error) {
      if (
        result.error.code === "23505" ||
        /chapters_book_id_chapter_number_key/i.test(result.error.message || "")
      ) {
        throw new Error(
          `Chapter ${number} already exists for this book (possibly in Trash). Permanently delete the trashed chapter, pick another number, or scope the unique constraint to active rows.`
        );
      }
      throw result.error;
    }

    $("chapterEditor").classList.add("hidden");
    currentChapter = null;
    syncEditorDeleteButtons(null);

    await loadChapters();
    if ($("chapterMessage")) {
      $("chapterMessage").textContent = "Chapter saved successfully.";
    }
  } catch (error) {
    alert("Could not save chapter: " + error.message);
  } finally {
    button.disabled = false;
    button.textContent = "Save Chapter";
  }
});

/* MOVE CHAPTER TO TRASH */
async function deleteChapter(ch) {
  if (!confirm("Move this chapter to Trash?")) return;

  const { error } = await db.from("chapters")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", ch.id);

  if (error) {
    alert("Could not move chapter to Trash: " + error.message);
    return;
  }

  await loadChapters();
  if ($("chapterMessage")) {
    $("chapterMessage").textContent = "Chapter moved to Trash.";
  }
}

/* RESTORE CHAPTER FROM TRASH */
async function restoreChapter(ch) {
  const { error } = await db.from("chapters")
    .update({ deleted_at: null })
    .eq("id", ch.id);

  if (error) {
    alert("Could not restore chapter: " + error.message);
    return;
  }

  await loadChapters();
  if ($("chapterMessage")) {
    $("chapterMessage").textContent = "Chapter restored.";
  }
}

/* DELETE CHAPTER PERMANENTLY */
async function deleteChapterPermanent(ch) {
  if (!ch?.id) return;
  if (!confirm(`Permanently delete Chapter ${ch.chapter_number} — "${ch.title}"? This cannot be undone.`)) {
    return;
  }

  const { error } = await db.from("chapters")
    .delete()
    .eq("id", ch.id);

  if (error) {
    alert("Could not permanently delete chapter: " + error.message);
    return;
  }

  if (currentChapter && String(currentChapter.id) === String(ch.id)) {
    currentChapter = null;
    $("chapterEditor")?.classList.add("hidden");
    syncEditorDeleteButtons(null);
  }

  await loadChapters();
  if ($("chapterMessage")) {
    $("chapterMessage").textContent = "Chapter permanently deleted.";
  }
}

/* CHAPTER EVENTS */
$("chapterBook")?.addEventListener("change", async () => {
  currentChapter = null;
  chapterShowTrash = false;
  if ($("toggleChapterTrash")) $("toggleChapterTrash").textContent = "Show Trash";
  await loadChapters();
});

$("chapterFilter")?.addEventListener("change", renderChapters);

$("toggleChapterTrash")?.addEventListener("click", event => {
  chapterShowTrash = !chapterShowTrash;
  event.currentTarget.textContent = chapterShowTrash ? "Show Active" : "Show Trash";
  renderChapters();
});

$("addChapter")?.addEventListener("click", newChapter);

$("cancelChapter")?.addEventListener("click", () => {
  $("chapterEditor")?.classList.add("hidden");
  currentChapter = null;
  syncEditorDeleteButtons(null);
});

$("deleteChapterPermanent")?.addEventListener("click", async () => {
  if (currentChapter) await deleteChapterPermanent(currentChapter);
});
