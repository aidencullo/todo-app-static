(() => {
  const STORAGE_KEY = "todo-app.v2";
  const LEGACY_KEY = "todo-app.v1";

  const form = document.getElementById("todo-form");
  const input = document.getElementById("todo-input");
  const list = document.getElementById("todo-list");
  const loadingEl = document.getElementById("loading");
  const listTabs = document.getElementById("list-tabs");
  const newListBtn = document.getElementById("new-list");
  const countEl = document.getElementById("count");
  const clearDoneBtn = document.getElementById("clear-done");
  const deleteAllBtn = document.getElementById("delete-all");
  const statusEl = document.getElementById("storage-status");
  const filterButtons = Array.from(document.querySelectorAll(".filter[data-filter]"));

  const loaded = load();
  let lists = loaded.lists;
  let activeListId = loaded.activeListId;
  let todos = activeList().todos;
  let filter = "all";
  let draggedId = null;

  function uid() {
    if (typeof crypto !== "undefined" && crypto.randomUUID) {
      return crypto.randomUUID();
    }
    return "t_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 9);
  }

  function normalizeTodos(raw) {
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((t) => t && typeof t === "object" && typeof t.text === "string")
      .map((t) => ({
        id: typeof t.id === "string" ? t.id : uid(),
        text: t.text.slice(0, 200),
        done: Boolean(t.done),
        createdAt: typeof t.createdAt === "number" ? t.createdAt : Date.now(),
      }));
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.lists) && parsed.lists.length) {
          const parsedLists = parsed.lists
            .filter((l) => l && typeof l === "object" && Array.isArray(l.todos))
            .map((l) => ({
              id: typeof l.id === "string" ? l.id : uid(),
              name: typeof l.name === "string" && l.name.trim() ? l.name.trim().slice(0, 40) : "List",
              todos: normalizeTodos(l.todos),
            }));
          if (parsedLists.length) {
            const activeListId = parsedLists.some((l) => l.id === parsed.activeListId)
              ? parsed.activeListId
              : parsedLists[0].id;
            return { lists: parsedLists, activeListId };
          }
        }
      }

      let legacyTodos = [];
      try {
        const legacyRaw = localStorage.getItem(LEGACY_KEY);
        legacyTodos = legacyRaw ? JSON.parse(legacyRaw) : [];
      } catch (err) {
        console.warn("Could not read legacy todos:", err);
      }
      const first = { id: uid(), name: "Daily List", todos: normalizeTodos(legacyTodos) };
      return { lists: [first], activeListId: first.id };
    } catch (err) {
      console.warn("Could not load lists:", err);
      const first = { id: uid(), name: "Daily List", todos: [] };
      return { lists: [first], activeListId: first.id };
    }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ lists, activeListId }));
      setStatus("Saved", false);
      return true;
    } catch (err) {
      console.warn("Could not save lists:", err);
      setStatus("Could not save (storage full or blocked)", true);
      return false;
    }
  }

  function setStatus(message, isError) {
    statusEl.textContent = message;
    statusEl.classList.toggle("error", isError);
  }

  function hideLoading() {
    if (!loadingEl || loadingEl.classList.contains("done")) return;
    loadingEl.classList.add("done");
    window.setTimeout(() => {
      loadingEl.hidden = true;
    }, 160);
  }

  function activeList() {
    return lists.find((l) => l.id === activeListId) || lists[0];
  }

  function syncTodosRef() {
    todos = activeList().todos;
  }

  function switchList(id) {
    if (id === activeListId) return;
    activeListId = id;
    syncTodosRef();
    save();
    render();
  }

  function createList() {
    const newList = { id: uid(), name: "List " + (lists.length + 1), todos: [] };
    lists.push(newList);
    activeListId = newList.id;
    syncTodosRef();
    save();
    render();
    input.focus();
  }

  function deleteList(id) {
    if (lists.length <= 1) return;
    const index = lists.findIndex((l) => l.id === id);
    if (index === -1) return;

    lists.splice(index, 1);
    if (activeListId === id) {
      activeListId = lists[Math.max(0, index - 1)].id;
    }
    syncTodosRef();
    save();
    render();
  }

  function startListEdit(tab, listItem) {
    if (tab.querySelector(".list-edit-input")) return;

    const nameBtn = tab.querySelector(".list-tab-name");
    const inputEl = document.createElement("input");
    inputEl.type = "text";
    inputEl.className = "list-edit-input";
    inputEl.value = listItem.name;
    inputEl.maxLength = 40;
    inputEl.setAttribute("aria-label", "Rename list");

    let finished = false;
    function finish(commit) {
      if (finished) return;
      finished = true;
      if (commit) {
        const name = inputEl.value.trim();
        if (name) listItem.name = name.slice(0, 40);
      }
      save();
      render();
    }

    inputEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        finish(true);
      } else if (e.key === "Escape") {
        e.preventDefault();
        finish(false);
      }
    });
    inputEl.addEventListener("blur", () => finish(true));

    tab.replaceChild(inputEl, nameBtn);
    inputEl.focus();
    inputEl.select();
  }

  function renderListTabs() {
    listTabs.innerHTML = "";

    for (const listItem of lists) {
      const tab = document.createElement("div");
      tab.className = "list-tab" + (listItem.id === activeListId ? " active" : "");
      tab.dataset.listId = listItem.id;

      const nameBtn = document.createElement("button");
      nameBtn.type = "button";
      nameBtn.className = "list-tab-name";
      nameBtn.textContent = listItem.name;
      nameBtn.title = "Double-click to rename";
      nameBtn.setAttribute("role", "tab");
      nameBtn.setAttribute("aria-selected", String(listItem.id === activeListId));
      nameBtn.addEventListener("click", () => switchList(listItem.id));
      nameBtn.addEventListener("dblclick", (e) => {
        e.preventDefault();
        startListEdit(tab, listItem);
      });

      const del = document.createElement("button");
      del.type = "button";
      del.className = "list-tab-delete";
      del.innerHTML = "&times;";
      del.title = "Delete list";
      del.setAttribute("aria-label", "Delete list " + listItem.name);
      del.style.visibility = lists.length > 1 ? "visible" : "hidden";
      del.addEventListener("click", (e) => {
        e.stopPropagation();
        deleteList(listItem.id);
      });

      tab.appendChild(nameBtn);
      tab.appendChild(del);
      listTabs.appendChild(tab);
    }
  }

  function filteredTodos() {
    if (filter === "active") return todos.filter((t) => !t.done);
    if (filter === "done") return todos.filter((t) => t.done);
    return todos;
  }

  function remainingCount() {
    return todos.filter((t) => !t.done).length;
  }

  function updateCount() {
    const remaining = remainingCount();
    const total = todos.length;
    const label = total === 1 ? "item" : "items";
    countEl.textContent = remaining + " active / " + total + " " + label;
    clearDoneBtn.disabled = todos.every((t) => !t.done);
    clearDoneBtn.style.visibility = todos.some((t) => t.done) ? "visible" : "hidden";
    deleteAllBtn.style.visibility = todos.length ? "visible" : "hidden";
  }

  function render() {
    list.hidden = false;
    renderListTabs();

    const items = filteredTodos();
    list.innerHTML = "";

    if (items.length === 0) {
      const empty = document.createElement("li");
      empty.className = "empty";
      const title = document.createElement("span");
      title.className = "empty-title";
      const detail = document.createElement("span");

      if (todos.length === 0) {
        title.textContent = "No tasks yet.";
        detail.textContent = "Add one above to get started.";
      } else if (filter === "active") {
        title.textContent = "All done.";
        detail.textContent = "Nothing left to do.";
      } else {
        title.textContent = "No completed tasks.";
        detail.textContent = "Finish something and it will show up here.";
      }

      empty.appendChild(title);
      empty.appendChild(detail);
      list.appendChild(empty);
      updateCount();
      return;
    }

    for (const todo of items) {
      const li = document.createElement("li");
      li.className = "item" + (todo.done ? " done" : "");
      li.dataset.id = todo.id;

      const handle = document.createElement("span");
      handle.className = "drag-handle";
      handle.draggable = true;
      handle.title = "Drag to reorder";
      handle.setAttribute("aria-label", "Drag to reorder");
      for (let i = 0; i < 3; i++) handle.appendChild(document.createElement("span"));
      handle.addEventListener("dragstart", handleDragStart);
      handle.addEventListener("dragend", handleDragEnd);

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.className = "toggle";
      checkbox.checked = todo.done;
      checkbox.setAttribute("aria-label", "Mark task done");
      checkbox.addEventListener("change", () => toggleTodo(todo.id));

      const label = document.createElement("span");
      label.className = "label";
      label.textContent = todo.text;
      label.title = "Double-click to edit";
      label.addEventListener("dblclick", () => startEdit(li, todo));

      const del = document.createElement("button");
      del.type = "button";
      del.className = "delete";
      del.innerHTML = "&times;";
      del.setAttribute("aria-label", "Delete task");
      del.addEventListener("click", () => deleteTodo(todo.id));

      li.appendChild(handle);
      li.appendChild(checkbox);
      li.appendChild(label);
      li.appendChild(del);
      list.appendChild(li);
    }

    updateCount();
  }

  function addTodo(text) {
    const trimmed = text.trim();
    if (!trimmed) return;
    todos.unshift({
      id: uid(),
      text: trimmed,
      done: false,
      createdAt: Date.now(),
    });
    save();
    render();
  }

  function toggleTodo(id) {
    const index = todos.findIndex((t) => t.id === id);
    if (index === -1) return;
    todos.splice(index, 1);
    save();
    render();
  }

  function deleteTodo(id) {
    const index = todos.findIndex((t) => t.id === id);
    if (index === -1) return;
    todos.splice(index, 1);
    save();
    render();
  }

  function clearDone() {
    const next = todos.filter((t) => !t.done);
    if (next.length === todos.length) return;
    todos.splice(0, todos.length, ...next);
    save();
    render();
  }

  function deleteAll() {
    if (todos.length === 0) return;
    todos.splice(0, todos.length);
    save();
    render();
  }

  function handleDragStart(e) {
    const li = this.closest(".item");
    if (!li) return;
    draggedId = li.dataset.id;
    li.classList.add("dragging");
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", draggedId);
  }

  function clearDragHints() {
    for (const el of list.querySelectorAll(".drag-over-before, .drag-over-after")) {
      el.classList.remove("drag-over-before", "drag-over-after");
    }
  }

  function handleDragOver(e) {
    if (!draggedId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";

    clearDragHints();
    const target = e.target.closest(".item");
    if (!target || target.dataset.id === draggedId) return;

    const rect = target.getBoundingClientRect();
    target.classList.add(
      e.clientY < rect.top + rect.height / 2 ? "drag-over-before" : "drag-over-after"
    );
  }

  function moveTodo(id, targetId, after) {
    const from = todos.findIndex((t) => t.id === id);
    if (from === -1) return;

    const [item] = todos.splice(from, 1);
    let to = todos.findIndex((t) => t.id === targetId);
    if (to === -1) {
      todos.splice(from, 0, item);
      return;
    }
    if (after) to += 1;
    todos.splice(to, 0, item);
    save();
  }

  function handleDrop(e) {
    if (!draggedId) return;
    e.preventDefault();

    const target = e.target.closest(".item");
    if (target && target.dataset.id !== draggedId) {
      const rect = target.getBoundingClientRect();
      moveTodo(draggedId, target.dataset.id, e.clientY >= rect.top + rect.height / 2);
    } else if (e.target.closest(".list")) {
      const visibleIds = filteredTodos()
        .map((t) => t.id)
        .filter((id) => id !== draggedId);
      if (visibleIds.length) moveTodo(draggedId, visibleIds[visibleIds.length - 1], true);
    }

    draggedId = null;
    clearDragHints();
    render();
  }

  function handleDragEnd() {
    const li = this.closest(".item");
    if (li) li.classList.remove("dragging");
    draggedId = null;
    clearDragHints();
  }

  function startEdit(li, todo) {
    if (li.querySelector(".edit-input")) return;

    const label = li.querySelector(".label");
    const inputEl = document.createElement("input");
    inputEl.type = "text";
    inputEl.className = "edit-input";
    inputEl.value = todo.text;
    inputEl.maxLength = 200;
    inputEl.setAttribute("aria-label", "Edit task");

    let finished = false;
    function finish(commit) {
      if (finished) return;
      finished = true;
      if (commit) {
        const trimmed = inputEl.value.trim();
        if (trimmed) {
          todo.text = trimmed;
          save();
        } else {
          const index = todos.findIndex((t) => t.id === todo.id);
          if (index !== -1) todos.splice(index, 1);
          save();
        }
      }
      render();
    }

    inputEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        finish(true);
      } else if (e.key === "Escape") {
        e.preventDefault();
        finish(false);
      }
    });
    inputEl.addEventListener("blur", () => finish(true));

    li.replaceChild(inputEl, label);
    inputEl.focus();
    inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length);
  }

  function setFilter(next) {
    filter = next;
    for (const btn of filterButtons) {
      const active = btn.dataset.filter === filter;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    }
    render();
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    addTodo(input.value);
    input.value = "";
    input.focus();
  });

  clearDoneBtn.addEventListener("click", clearDone);
  deleteAllBtn.addEventListener("click", deleteAll);
  newListBtn.addEventListener("click", createList);

  list.addEventListener("dragover", handleDragOver);
  list.addEventListener("drop", handleDrop);

  for (const btn of filterButtons) {
    btn.addEventListener("click", () => setFilter(btn.dataset.filter));
  }

  // Keep multiple tabs in sync.
  window.addEventListener("storage", (e) => {
    if (e.key !== STORAGE_KEY && e.key !== LEGACY_KEY) return;
    const next = load();
    lists = next.lists;
    activeListId = next.activeListId;
    syncTodosRef();
    render();
    setStatus("Synced", false);
  });

  render();
  hideLoading();
})();
