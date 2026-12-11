document.addEventListener("DOMContentLoaded", () => {

    const STORAGE_KEY = "memoir_notes_v1";
    const TRASH_KEY = "memoir_trash_v1";
    const THEME_KEY = "memoir_theme";
    const NOTES_PER_PAGE = 6;
    const TRASH_DAYS = 30;
    const CATEGORIES = ["Personal", "Study", "Work", "Ideas"];
    const ICON_BASE = "icons/";

    const state = {
        notes: [],
        trash: [],
        view: "all",
        category: null,
        page: 1,
        editingId: null
    };

    const $ = id => document.getElementById(id);

    const grid = $("notes-grid");
    const modal = $("editor-modal");
    const confirmModal = $("confirm-modal");
    const titleInput = $("note-title");
    const contentInput = $("note-content");
    const searchInput = $("search-input");
    const toast = $("toast");

    function iconFolder(tone) {
        const dark = document.body.classList.contains("dark");
        if (tone === "dark") return "dark";
        if (tone === "light") return "light";
        if (tone === "invert") return dark ? "dark" : "light";
        return dark ? "light" : "dark";
    }

    function iconSrc(name, tone) {
        return `${ICON_BASE}${iconFolder(tone)}/${name}.png`;
    }

    function icon(name, tone) {
        const toneAttr = tone ? ` data-tone="${tone}"` : "";
        return `<img class="ico" data-icon="${name}"${toneAttr} src="${iconSrc(name, tone)}" alt="">`;
    }

    function refreshIcons() {
        document.querySelectorAll("img[data-icon]").forEach(img => {
            img.src = iconSrc(img.dataset.icon, img.dataset.tone);
        });
    }

    function uid() {
        if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
        return Date.now().toString(36) + Math.random().toString(36).slice(2);
    }

    function wordCount(text) {
        const t = text.trim();
        return t ? t.split(/\s+/).length : 0;
    }

    function formatDate(date) {
        return new Date(date).toLocaleDateString(undefined, {
            day: "numeric",
            month: "short",
            year: "numeric"
        });
    }

    function setToday() {
        const hour = new Date().getHours();
        const greeting =
            hour < 5 ? "Good night" :
            hour < 12 ? "Good morning" :
            hour < 18 ? "Good afternoon" : "Good evening";

        const date = new Date().toLocaleDateString(undefined, {
            weekday: "long",
            month: "long",
            day: "numeric"
        });

        $("today-date").textContent = `${greeting} · ${date}`.toUpperCase();
    }

    function showToast(message, action) {
        toast.textContent = "";

        const text = document.createElement("span");
        text.textContent = message;
        toast.appendChild(text);

        if (action) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.textContent = action.label;
            btn.addEventListener("click", () => {
                action.fn();
                toast.classList.remove("show");
            });
            toast.appendChild(btn);
        }

        toast.classList.add("show");

        clearTimeout(showToast.timer);
        showToast.timer = setTimeout(() => {
            toast.classList.remove("show");
        }, action ? 5000 : 2400);
    }

    function cleanNote(n) {
        const now = new Date().toISOString();
        return {
            id: n.id || uid(),
            title: String(n.title || "Untitled Note"),
            content: String(n.content || ""),
            category: CATEGORIES.includes(n.category) ? n.category : "Personal",
            favorite: !!n.favorite,
            pinned: !!n.pinned,
            createdAt: n.createdAt || now,
            updatedAt: n.updatedAt || null,
            deletedAt: n.deletedAt || null
        };
    }

    function loadData() {
        try {
            const notes = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
            const trash = JSON.parse(localStorage.getItem(TRASH_KEY) || "[]");

            state.notes = Array.isArray(notes) ? notes.map(cleanNote) : [];
            state.trash = Array.isArray(trash) ? trash.map(cleanNote) : [];
        } catch {
            state.notes = [];
            state.trash = [];
        }

        const limit = Date.now() - TRASH_DAYS * 24 * 60 * 60 * 1000;
        const before = state.trash.length;
        state.trash = state.trash.filter(n =>
            !n.deletedAt || new Date(n.deletedAt).getTime() > limit
        );
        if (state.trash.length !== before) saveData();
    }

    function saveData() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state.notes));
            localStorage.setItem(TRASH_KEY, JSON.stringify(state.trash));
        } catch {
            showToast("Storage limit reached.");
        }
    }

    function getCategory() {
        const checked = document.querySelector('input[name="note-category"]:checked');
        return checked ? checked.value : "Personal";
    }

    function setCategory(value) {
        const radio = document.querySelector(`input[name="note-category"][value="${value}"]`);
        if (radio) radio.checked = true;
    }

    function updateCounter() {
        $("counter").textContent =
            `${wordCount(contentInput.value)} words · ${contentInput.value.length} / 5000`;
    }

    function openModal(note = null) {
        state.editingId = note ? note.id : null;

        $("modal-title").textContent = note ? "Edit your note" : "Create a note";
        $("save-note").textContent = note ? "Update Note" : "Save Note";

        titleInput.value = note ? note.title : "";
        contentInput.value = note ? note.content : "";
        setCategory(note ? note.category : (state.category || "Personal"));

        updateCounter();
        modal.classList.add("show");
        (note ? contentInput : titleInput).focus();
    }

    function closeModal() {
        modal.classList.remove("show");
        state.editingId = null;
    }

    function saveNote() {
        const title = titleInput.value.trim();
        const content = contentInput.value.trim();
        const category = getCategory();

        if (!content) {
            showToast("Write something before saving!");
            contentInput.focus();
            return;
        }

        if (state.editingId) {
            const note = state.notes.find(n => n.id === state.editingId);

            if (note) {
                note.title = title || "Untitled Note";
                note.content = content;
                note.category = category;
                note.updatedAt = new Date().toISOString();
            }

            showToast("Note updated successfully!");
        } else {
            state.notes.unshift({
                id: uid(),
                title: title || "Untitled Note",
                content,
                category,
                favorite: false,
                pinned: false,
                createdAt: new Date().toISOString(),
                updatedAt: null,
                deletedAt: null
            });

            showToast("Your thoughts are saved!");
        }

        saveData();
        closeModal();
        state.page = 1;
        render();
    }

    let resolveConfirm = null;

    function confirmDialog({ title, text, ok }) {
        return new Promise(resolve => {
            $("confirm-title").textContent = title;
            $("confirm-text").textContent = text;
            $("confirm-ok").textContent = ok || "Confirm";

            resolveConfirm = value => {
                confirmModal.classList.remove("show");
                resolveConfirm = null;
                resolve(value);
            };

            confirmModal.classList.add("show");
            $("confirm-cancel").focus();
        });
    }

    $("confirm-ok").addEventListener("click", () => resolveConfirm && resolveConfirm(true));
    $("confirm-cancel").addEventListener("click", () => resolveConfirm && resolveConfirm(false));
    confirmModal.addEventListener("click", e => {
        if (e.target === confirmModal && resolveConfirm) resolveConfirm(false);
    });

    function moveToTrash(id) {
        const index = state.notes.findIndex(n => n.id === id);
        if (index === -1) return;

        const note = state.notes.splice(index, 1)[0];
        note.deletedAt = new Date().toISOString();
        state.trash.unshift(note);

        saveData();
        render();

        showToast("Note moved to trash", {
            label: "Undo",
            fn: () => restoreNote(id, true)
        });
    }

    function restoreNote(id, silent = false) {
        const index = state.trash.findIndex(n => n.id === id);
        if (index === -1) return;

        const note = state.trash.splice(index, 1)[0];
        note.deletedAt = null;
        state.notes.unshift(note);

        saveData();
        render();

        if (!silent) showToast("Note restored!");
    }

    async function permanentlyDelete(id) {
        const ok = await confirmDialog({
            title: "Delete permanently?",
            text: "This note will be gone forever. This can't be undone.",
            ok: "Delete"
        });
        if (!ok) return;

        state.trash = state.trash.filter(n => n.id !== id);
        saveData();
        render();
        showToast("Note permanently deleted");
    }

    async function emptyTrash() {
        if (!state.trash.length) return;

        const ok = await confirmDialog({
            title: "Empty trash?",
            text: `${state.trash.length} note(s) will be permanently deleted.`,
            ok: "Empty trash"
        });
        if (!ok) return;

        state.trash = [];
        saveData();
        render();
        showToast("Trash emptied");
    }

    function getNotes() {
        let notes = [...state.notes];
        const search = searchInput.value.toLowerCase().trim();

        if (state.view === "favorites") notes = notes.filter(n => n.favorite);
        if (state.view === "pinned") notes = notes.filter(n => n.pinned);
        if (state.category) notes = notes.filter(n => n.category === state.category);

        if (search) {
            notes = notes.filter(n =>
                n.title.toLowerCase().includes(search) ||
                n.content.toLowerCase().includes(search) ||
                n.category.toLowerCase().includes(search)
            );
        }

        if (state.view === "recent") {
            notes.sort((a, b) =>
                new Date(b.updatedAt || b.createdAt) -
                new Date(a.updatedAt || a.createdAt)
            );
            return notes;
        }

        const sort = $("sort-select").value;

        notes.sort((a, b) => {
            if (a.pinned !== b.pinned) return Number(b.pinned) - Number(a.pinned);
            if (sort === "oldest") return new Date(a.createdAt) - new Date(b.createdAt);
            if (sort === "az") return a.title.localeCompare(b.title);
            return new Date(b.createdAt) - new Date(a.createdAt);
        });

        return notes;
    }

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function iconBtn(name, label, className, handler) {
        const btn = el("button", "icon-btn " + (className || ""));
        btn.type = "button";
        btn.title = label;
        btn.setAttribute("aria-label", label);
        btn.innerHTML = icon(name);
        btn.addEventListener("click", e => {
            e.stopPropagation();
            handler();
        });
        return btn;
    }

    function createCard(note) {
        const card = el("article", "note-card");
        card.dataset.cat = note.category;
        card.tabIndex = 0;

        card.addEventListener("click", () => openModal(note));
        card.addEventListener("keydown", e => {
            if (e.key === "Enter" && e.target === card) openModal(note);
        });

        const top = el("div", "note-top");
        const category = el("span", "note-category");
        category.append(el("i", "category-dot"), document.createTextNode(note.category));

        const pin = el("span", "pinned-mark");
        if (note.pinned) {
            pin.innerHTML = icon("pin");
            pin.title = "Pinned";
        }
        top.append(category, pin);

        const title = el("h3", "note-title", note.title);
        const content = el("p", "note-content", note.content);

        const bottom = el("div", "note-bottom");
        const words = wordCount(note.content);
        const date = el(
            "span",
            "note-date",
            `${formatDate(note.updatedAt || note.createdAt)} · ${words} word${words === 1 ? "" : "s"}`
        );

        const actions = el("div", "note-actions");

        const favorite = iconBtn(
            "heart",
            note.favorite ? "Remove from favorites" : "Add to favorites",
            "favorite" + (note.favorite ? " active" : ""),
            () => {
                note.favorite = !note.favorite;
                saveData();
                render();
                showToast(note.favorite ? "Added to favorites" : "Removed from favorites");
            }
        );

        const pinBtn = iconBtn(
            "pin",
            note.pinned ? "Unpin note" : "Pin note",
            "pin-btn" + (note.pinned ? " active" : ""),
            () => {
                note.pinned = !note.pinned;
                saveData();
                render();
                showToast(note.pinned ? "Note pinned" : "Note unpinned");
            }
        );

        const edit = iconBtn("edit", "Edit note", "", () => openModal(note));
        const remove = iconBtn("trash", "Move to trash", "delete", () => moveToTrash(note.id));

        actions.append(favorite, pinBtn, edit, remove);
        bottom.append(date, actions);
        card.append(top, title, content, bottom);

        return card;
    }

    function createTrashCard(note) {
        const card = el("article", "note-card in-trash");
        card.dataset.cat = note.category;

        const top = el("div", "note-top");
        const category = el("span", "note-category");
        category.append(el("i", "category-dot"), document.createTextNode(note.category));
        top.append(category);

        const title = el("h3", "note-title", note.title);
        const content = el("p", "note-content", note.content);

        const bottom = el("div", "note-bottom");
        bottom.append(el("span", "note-date", "Deleted " + formatDate(note.deletedAt)));

        const actions = el("div", "note-actions");

        const restore = el("button", "text-btn", "Restore");
        restore.type = "button";
        restore.addEventListener("click", () => restoreNote(note.id));

        const remove = el("button", "text-btn delete", "Delete");
        remove.type = "button";
        remove.addEventListener("click", () => permanentlyDelete(note.id));

        actions.append(restore, remove);
        bottom.append(actions);
        card.append(top, title, content, bottom);

        return card;
    }

    function emptyState(searching) {
        const empty = el("div", "empty-state");

        let heading = "Nothing here just yet";
        let text = "Create a note and give your thoughts a home.";

        if (state.view === "trash") {
            heading = "Your trash is empty";
            text = `Deleted notes stay here for ${TRASH_DAYS} days.`;
        } else if (searching) {
            heading = "No matching notes";
            text = "Try a different word or clear your search.";
        } else if (state.view === "favorites") {
            heading = "No favorites yet";
            text = "Tap the heart on a note to keep it close.";
        } else if (state.view === "pinned") {
            heading = "No pinned notes";
            text = "Pin important notes to keep them at the top.";
        }

        empty.append(el("div", "empty-symbol", "✻"), el("h3", "", heading), el("p", "", text));
        grid.appendChild(empty);
    }

    function updateStats() {
        const favorites = state.notes.filter(n => n.favorite).length;
        const pinned = state.notes.filter(n => n.pinned).length;

        $("total-stat").textContent = state.notes.length;
        $("favorite-stat").textContent = favorites;
        $("pinned-stat").textContent = pinned;

        $("all-count").textContent = state.notes.length;
        $("favorite-count").textContent = favorites;
        $("pinned-count").textContent = pinned;
        $("trash-count").textContent = state.trash.length;

        document.querySelectorAll("[data-cat-count]").forEach(node => {
            node.textContent = state.notes.filter(
                n => n.category === node.dataset.catCount
            ).length;
        });
    }

    function updateNav() {
        document.querySelectorAll("[data-view], [data-category]").forEach(btn => {
            const active = state.category
                ? btn.dataset.category === state.category
                : btn.dataset.view === state.view;

            btn.classList.toggle("active", active);
        });
    }

    function render() {
        grid.innerHTML = "";

        updateStats();
        updateNav();

        const titles = {
            all: "All Notes",
            favorites: "Favorites",
            pinned: "Pinned Notes",
            recent: "Recently Edited",
            trash: "Trash"
        };

        const pageTitle = state.category || titles[state.view] || "All Notes";
        $("current-page").textContent = pageTitle;
        $("section-title").textContent = pageTitle;

        const inTrash = state.view === "trash";
        $("sort-select").hidden = inTrash;
        $("empty-trash").hidden = !(inTrash && state.trash.length);

        if (inTrash) {
            $("pagination").hidden = true;
            if (!state.trash.length) emptyState(false);
            else state.trash.forEach(n => grid.appendChild(createTrashCard(n)));
            return;
        }

        const notes = getNotes();
        const totalPages = Math.ceil(notes.length / NOTES_PER_PAGE);

        if (totalPages > 0 && state.page > totalPages) state.page = totalPages;

        if (!notes.length) {
            $("pagination").hidden = true;
            emptyState(!!searchInput.value.trim());
            return;
        }

        const start = (state.page - 1) * NOTES_PER_PAGE;
        notes.slice(start, start + NOTES_PER_PAGE).forEach(note => {
            grid.appendChild(createCard(note));
        });

        if (totalPages > 1) {
            $("pagination").hidden = false;
            $("page-info").textContent = `Page ${state.page} of ${totalPages}`;
            $("prev-page").disabled = state.page === 1;
            $("next-page").disabled = state.page === totalPages;
        } else {
            $("pagination").hidden = true;
        }
    }

    $("create-btn").addEventListener("click", () => openModal());
    $("close-modal").addEventListener("click", closeModal);
    $("cancel-btn").addEventListener("click", closeModal);
    $("save-note").addEventListener("click", saveNote);
    $("empty-trash").addEventListener("click", emptyTrash);

    modal.addEventListener("click", e => {
        if (e.target === modal) closeModal();
    });

    contentInput.addEventListener("input", updateCounter);

    document.addEventListener("keydown", e => {
        if (e.key === "Escape") {
            if (resolveConfirm) resolveConfirm(false);
            else if (modal.classList.contains("show")) closeModal();
            else document.body.classList.remove("menu-open");
        }

        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
            e.preventDefault();
            searchInput.focus();
            searchInput.select();
        }

        if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && modal.classList.contains("show")) {
            e.preventDefault();
            saveNote();
        }
    });

    document.querySelectorAll("[data-view]").forEach(button => {
        button.addEventListener("click", () => {
            state.view = button.dataset.view;
            state.category = null;
            state.page = 1;
            render();
        });
    });

    document.querySelectorAll("[data-category]").forEach(button => {
        button.addEventListener("click", () => {
            state.category = button.dataset.category;
            state.view = "all";
            state.page = 1;
            render();
        });
    });

    searchInput.addEventListener("input", () => {
        state.page = 1;
        if (state.view === "trash") state.view = "all";
        render();
    });

    $("sort-select").addEventListener("change", () => {
        state.page = 1;
        render();
    });

    $("prev-page").addEventListener("click", () => {
        if (state.page > 1) {
            state.page--;
            render();
            window.scrollTo({ top: 0, behavior: "smooth" });
        }
    });

    $("next-page").addEventListener("click", () => {
        const totalPages = Math.ceil(getNotes().length / NOTES_PER_PAGE);
        if (state.page < totalPages) {
            state.page++;
            render();
            window.scrollTo({ top: 0, behavior: "smooth" });
        }
    });

    function setTheme(theme) {
        document.body.classList.toggle("dark", theme === "dark");

        $("theme-icon").dataset.icon = theme === "dark" ? "sun" : "moon";
        $("theme-label").textContent = theme === "dark" ? "Light mode" : "Dark mode";

        refreshIcons();

        try { localStorage.setItem(THEME_KEY, theme); } catch {}
    }

    let savedTheme = null;
    try { savedTheme = localStorage.getItem(THEME_KEY); } catch {}

    setTheme(
        savedTheme ||
        (window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
    );

    $("theme-toggle").addEventListener("click", () => {
        setTheme(document.body.classList.contains("dark") ? "light" : "dark");
    });

    $("mobile-menu").addEventListener("click", () => {
        document.body.classList.toggle("menu-open");
    });

    $("scrim").addEventListener("click", () => {
        document.body.classList.remove("menu-open");
    });

    document.querySelectorAll(".sidebar .nav-item").forEach(button => {
        button.addEventListener("click", () => {
            if (button.id !== "theme-toggle") {
                document.body.classList.remove("menu-open");
            }
        });
    });

    if (/Mac|iPhone|iPad/.test(navigator.platform)) {
        $("kbd-hint").textContent = "⌘ K";
    }

    loadData();
    setToday();
    render();

});