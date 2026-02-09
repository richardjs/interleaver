(function() {
  'use strict';

  // ============================================
  // Data Layer
  // ============================================

  const STORAGE_KEY = 'interleaved-practice-lists';

  function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
  }

  function loadLists() {
    const data = localStorage.getItem(STORAGE_KEY);
    if (!data) {
      return [];
    }
    try {
      return JSON.parse(data);
    } catch (e) {
      console.error('Failed to parse lists from localStorage', e);
      return [];
    }
  }

  function saveLists(lists) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lists));
  }

  function getList(id) {
    const lists = loadLists();
    return lists.find(list => list.id === id) || null;
  }

  function createList(name, entries) {
    const lists = loadLists();
    const newList = {
      id: generateId(),
      name: name.trim(),
      entries: entries.map(e => e.trim()).filter(e => e.length > 0)
    };
    lists.push(newList);
    saveLists(lists);
    return newList;
  }

  function updateList(id, name, entries) {
    const lists = loadLists();
    const index = lists.findIndex(list => list.id === id);
    if (index === -1) {
      return null;
    }
    lists[index] = {
      id: id,
      name: name.trim(),
      entries: entries.map(e => e.trim()).filter(e => e.length > 0)
    };
    saveLists(lists);
    return lists[index];
  }

  function deleteList(id) {
    const lists = loadLists();
    const filtered = lists.filter(list => list.id !== id);
    saveLists(filtered);
  }

  // ============================================
  // App State
  // ============================================

  let currentListId = null;
  let session = null;

  // ============================================
  // Navigation
  // ============================================

  const screens = {
    home: document.getElementById('screen-home'),
    editor: document.getElementById('screen-editor'),
    sessionStart: document.getElementById('screen-session-start'),
    practice: document.getElementById('screen-practice')
  };

  function showScreen(name) {
    Object.keys(screens).forEach(key => {
      screens[key].classList.add('hidden');
    });
    if (screens[name]) {
      screens[name].classList.remove('hidden');
    }
  }

  // ============================================
  // Home Screen
  // ============================================

  function renderHome() {
    const container = document.getElementById('lists-container');
    const lists = loadLists();

    if (lists.length === 0) {
      container.innerHTML = '<li class="empty-state">No practice lists yet.<br>Tap "New List" to create one.</li>';
      return;
    }

    container.innerHTML = lists.map(list => `
      <li class="list-item" data-id="${list.id}">
        <div class="list-item-info">
          <div class="list-item-name">${escapeHtml(list.name)}</div>
          <div class="list-item-count">${list.entries.length} sections</div>
        </div>
        <div class="list-item-actions">
          <button class="btn btn-edit" data-action="edit" data-id="${list.id}">Edit</button>
          <button class="btn btn-delete" data-action="delete" data-id="${list.id}">Delete</button>
        </div>
      </li>
    `).join('');

    // Add click handlers
    container.querySelectorAll('.list-item').forEach(item => {
      item.addEventListener('click', (e) => {
        // Ignore clicks on buttons
        if (e.target.closest('.list-item-actions')) return;

        const id = item.dataset.id;
        const list = getList(id);
        if (list) {
          openSessionStart(list);
        }
      });
    });

    container.querySelectorAll('[data-action="edit"]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.id;
        const list = getList(id);
        if (list) {
          openEditor(list);
        }
      });
    });

    container.querySelectorAll('[data-action="delete"]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.id;
        const list = getList(id);
        if (list && confirm(`Delete "${list.name}"?`)) {
          deleteList(id);
          renderHome();
        }
      });
    });
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  // ============================================
  // Editor Screen
  // ============================================

  function openEditor(list) {
    const titleEl = document.getElementById('editor-title');
    const nameInput = document.getElementById('list-name');
    const errorEl = document.getElementById('editor-error');

    errorEl.classList.add('hidden');

    if (list) {
      titleEl.textContent = 'Edit List';
      nameInput.value = list.name;
      currentListId = list.id;
      renderEntries(list.entries);
    } else {
      titleEl.textContent = 'New List';
      nameInput.value = '';
      currentListId = null;
      renderEntries(['', '', '', '', '']);
    }

    showScreen('editor');
    nameInput.focus();
  }

  function renderEntries(entries) {
    const container = document.getElementById('entries-container');

    container.innerHTML = entries.map((entry, index) => `
      <div class="entry-row">
        <input type="text" class="entry-input" value="${escapeHtml(entry)}" placeholder="Section ${index + 1}" autocomplete="off">
        <button class="btn btn-remove-entry" title="Remove">&times;</button>
      </div>
    `).join('');

    // Add remove handlers
    container.querySelectorAll('.btn-remove-entry').forEach((btn, index) => {
      btn.addEventListener('click', () => {
        const rows = container.querySelectorAll('.entry-row');
        if (rows.length > 1) {
          rows[index].remove();
          updateEntryPlaceholders();
        }
      });
    });
  }

  function updateEntryPlaceholders() {
    const inputs = document.querySelectorAll('#entries-container .entry-input');
    inputs.forEach((input, index) => {
      input.placeholder = `Section ${index + 1}`;
    });
  }

  function getEditorEntries() {
    const inputs = document.querySelectorAll('#entries-container .entry-input');
    return Array.from(inputs).map(input => input.value.trim()).filter(v => v.length > 0);
  }

  function initEditor() {
    // Add entry button
    document.getElementById('btn-add-entry').addEventListener('click', () => {
      const container = document.getElementById('entries-container');
      const count = container.querySelectorAll('.entry-row').length;

      const row = document.createElement('div');
      row.className = 'entry-row';
      row.innerHTML = `
        <input type="text" class="entry-input" value="" placeholder="Section ${count + 1}" autocomplete="off">
        <button class="btn btn-remove-entry" title="Remove">&times;</button>
      `;

      container.appendChild(row);

      // Add remove handler
      row.querySelector('.btn-remove-entry').addEventListener('click', () => {
        row.remove();
        updateEntryPlaceholders();
      });

      // Focus new input
      row.querySelector('.entry-input').focus();
    });

    // Save button
    document.getElementById('btn-editor-save').addEventListener('click', () => {
      const name = document.getElementById('list-name').value.trim();
      const entries = getEditorEntries();
      const errorEl = document.getElementById('editor-error');

      // Validation
      if (!name) {
        errorEl.textContent = 'Please enter a list name.';
        errorEl.classList.remove('hidden');
        return;
      }

      if (entries.length < 5) {
        errorEl.textContent = 'Please add at least 5 sections.';
        errorEl.classList.remove('hidden');
        return;
      }

      // Save
      if (currentListId) {
        updateList(currentListId, name, entries);
      } else {
        createList(name, entries);
      }

      showScreen('home');
      renderHome();
    });
  }

  // ============================================
  // Session Start Screen
  // ============================================

  function openSessionStart(list) {
    currentListId = list.id;
    document.getElementById('session-list-name').textContent = list.name;
    document.getElementById('threshold-input').value = '5';
    showScreen('sessionStart');
  }

  function initSessionStart() {
    document.getElementById('btn-start-practice').addEventListener('click', () => {
      const list = getList(currentListId);
      if (!list) return;

      const threshold = parseInt(document.getElementById('threshold-input').value, 10) || 5;
      startSession(list, threshold);
    });
  }

  // ============================================
  // Practice Session Logic
  // ============================================

  function startSession(list, threshold) {
    // Initialize session state
    session = {
      listId: list.id,
      listName: list.name,
      threshold: threshold,
      counters: {},
      active: [...list.entries],
      removed: [],
      currentRound: [...list.entries],
      currentEntry: null
    };

    // Initialize all counters to 0
    list.entries.forEach(entry => {
      session.counters[entry] = 0;
    });

    showScreen('practice');
    pickNextEntry();
  }

  function pickNextEntry() {
    // If current round is empty, start a new round with all active entries
    if (session.currentRound.length === 0) {
      session.currentRound = [...session.active];
    }

    // Pick a random entry from current round
    const index = Math.floor(Math.random() * session.currentRound.length);
    session.currentEntry = session.currentRound[index];
    session.currentRound.splice(index, 1);

    renderPractice();
  }

  function handleGood() {
    const entry = session.currentEntry;
    session.counters[entry]++;

    // Check if mastered
    if (session.counters[entry] >= session.threshold) {
      // Remove from active, add to removed
      session.active = session.active.filter(e => e !== entry);
      session.removed.push(entry);

      // Also remove from current round if present
      session.currentRound = session.currentRound.filter(e => e !== entry);
    }

    // Rebalance if needed
    rebalanceIfNeeded();

    pickNextEntry();
  }

  function handleBad() {
    const entry = session.currentEntry;
    session.counters[entry] = 0;

    pickNextEntry();
  }

  function rebalanceIfNeeded() {
    // If active list is less than 5 and we have removed entries, bring one back
    while (session.active.length < 5 && session.removed.length > 0) {
      const index = Math.floor(Math.random() * session.removed.length);
      const entry = session.removed[index];
      session.removed.splice(index, 1);
      session.active.push(entry);
      // Counter stays at its current value (could be at threshold-1 or threshold)
    }
  }

  function renderPractice() {
    document.getElementById('current-section').textContent = session.currentEntry;
    document.getElementById('stat-active').textContent = `${session.active.length} active`;
    document.getElementById('stat-removed').textContent = `${session.removed.length} mastered`;
  }

  function initPractice() {
    const goodBtn = document.getElementById('btn-good');
    const badBtn = document.getElementById('btn-bad');

    // Prevent double-taps
    let processing = false;

    goodBtn.addEventListener('click', () => {
      if (processing) return;
      processing = true;
      handleGood();
      setTimeout(() => { processing = false; }, 200);
    });

    badBtn.addEventListener('click', () => {
      if (processing) return;
      processing = true;
      handleBad();
      setTimeout(() => { processing = false; }, 200);
    });
  }

  // ============================================
  // Navigation Handlers
  // ============================================

  function initNavigation() {
    // Home -> Editor (new list)
    document.getElementById('btn-new-list').addEventListener('click', () => {
      currentListId = null;
      openEditor(null);
    });

    // Editor -> Home (cancel)
    document.getElementById('btn-editor-back').addEventListener('click', () => {
      showScreen('home');
      renderHome();
    });

    // Session Start -> Home (back)
    document.getElementById('btn-session-back').addEventListener('click', () => {
      showScreen('home');
      renderHome();
    });

    // Practice -> Home (end session)
    document.getElementById('btn-end-session').addEventListener('click', () => {
      session = null;
      showScreen('home');
      renderHome();
    });
  }

  // ============================================
  // Initialize App
  // ============================================

  function init() {
    initNavigation();
    initEditor();
    initSessionStart();
    initPractice();
    showScreen('home');
    renderHome();
  }

  document.addEventListener('DOMContentLoaded', init);

})();
