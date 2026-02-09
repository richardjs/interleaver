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
  let wakeLock = null;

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

  let selectedListId = null;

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
      </li>
    `).join('');

    // Add click handlers to open modal
    container.querySelectorAll('.list-item').forEach(item => {
      item.addEventListener('click', () => {
        const id = item.dataset.id;
        const list = getList(id);
        if (list) {
          openListModal(list);
        }
      });
    });
  }

  function openListModal(list) {
    selectedListId = list.id;
    document.getElementById('modal-list-name').textContent = list.name;
    document.getElementById('list-actions-modal').classList.remove('hidden');
  }

  function closeListModal() {
    document.getElementById('list-actions-modal').classList.add('hidden');
    selectedListId = null;
  }

  function duplicateList(id) {
    const list = getList(id);
    if (!list) return;
    createList(list.name + ' (copy)', [...list.entries]);
    renderHome();
  }

  function initExportImport() {
    document.getElementById('btn-export').addEventListener('click', () => {
      const lists = loadLists();
      if (lists.length === 0) {
        alert('No lists to export.');
        return;
      }
      const data = JSON.stringify(lists, null, 2);
      const blob = new Blob([data], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'practice-lists.json';
      a.click();
      URL.revokeObjectURL(url);
    });

    const importInput = document.getElementById('import-file');

    document.getElementById('btn-import').addEventListener('click', () => {
      importInput.click();
    });

    importInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const imported = JSON.parse(event.target.result);
          if (!Array.isArray(imported)) {
            throw new Error('Invalid format');
          }

          // Validate structure
          for (const item of imported) {
            if (!item.name || !Array.isArray(item.entries)) {
              throw new Error('Invalid list format');
            }
          }

          // Merge with existing lists (add new IDs to avoid conflicts)
          const existing = loadLists();
          const newLists = imported.map(item => ({
            id: generateId(),
            name: item.name,
            entries: item.entries
          }));

          saveLists([...existing, ...newLists]);
          renderHome();
          alert(`Imported ${newLists.length} list(s).`);
        } catch (err) {
          alert('Failed to import: ' + err.message);
        }
        importInput.value = '';
      };
      reader.readAsText(file);
    });
  }

  function initHomeModal() {
    const modal = document.getElementById('list-actions-modal');

    modal.querySelector('[data-action="practice"]').addEventListener('click', () => {
      const list = getList(selectedListId);
      closeListModal();
      if (list) openSessionStart(list);
    });

    modal.querySelector('[data-action="edit"]').addEventListener('click', () => {
      const list = getList(selectedListId);
      closeListModal();
      if (list) openEditor(list);
    });

    modal.querySelector('[data-action="duplicate"]').addEventListener('click', () => {
      duplicateList(selectedListId);
      closeListModal();
    });

    modal.querySelector('[data-action="delete"]').addEventListener('click', () => {
      const list = getList(selectedListId);
      if (list && confirm(`Delete "${list.name}"?`)) {
        deleteList(selectedListId);
        renderHome();
      }
      closeListModal();
    });

    modal.querySelector('[data-action="cancel"]').addEventListener('click', () => {
      closeListModal();
    });

    // Close on backdrop click
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        closeListModal();
      }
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
      <div class="entry-row" draggable="true">
        <span class="drag-handle" title="Drag to reorder">&#9776;</span>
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

    // Add drag-and-drop handlers
    initDragAndDrop(container);
  }

  let draggedRow = null;

  function initDragAndDrop(container) {
    container.querySelectorAll('.entry-row').forEach(row => {
      addDragHandlers(row, container);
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

  function addDragHandlers(row, container) {
    row.addEventListener('dragstart', (e) => {
      draggedRow = row;
      row.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
    });

    row.addEventListener('dragend', () => {
      row.classList.remove('dragging');
      draggedRow = null;
      updateEntryPlaceholders();
    });

    row.addEventListener('dragover', (e) => {
      e.preventDefault();
      if (!draggedRow || draggedRow === row) return;

      const rect = row.getBoundingClientRect();
      const midY = rect.top + rect.height / 2;

      if (e.clientY < midY) {
        container.insertBefore(draggedRow, row);
      } else {
        container.insertBefore(draggedRow, row.nextSibling);
      }
    });
  }

  function initEditor() {
    // Add entry button
    document.getElementById('btn-add-entry').addEventListener('click', () => {
      const container = document.getElementById('entries-container');
      const count = container.querySelectorAll('.entry-row').length;

      const row = document.createElement('div');
      row.className = 'entry-row';
      row.draggable = true;
      row.innerHTML = `
        <span class="drag-handle" title="Drag to reorder">&#9776;</span>
        <input type="text" class="entry-input" value="" placeholder="Section ${count + 1}" autocomplete="off">
        <button class="btn btn-remove-entry" title="Remove">&times;</button>
      `;

      container.appendChild(row);

      // Add remove handler
      row.querySelector('.btn-remove-entry').addEventListener('click', () => {
        row.remove();
        updateEntryPlaceholders();
      });

      // Add drag handlers
      addDragHandlers(row, container);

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

  async function requestWakeLock() {
    if ('wakeLock' in navigator) {
      try {
        wakeLock = await navigator.wakeLock.request('screen');
      } catch (err) {
        // Wake lock request failed (e.g., low battery)
        console.log('Wake lock failed:', err);
      }
    }
  }

  function releaseWakeLock() {
    if (wakeLock) {
      wakeLock.release();
      wakeLock = null;
    }
  }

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
      currentEntry: null,
      stats: {
        totalAttempts: 0,
        goodCount: 0,
        badCount: 0
      },
      streak: 0
    };

    // Initialize all counters to 0
    list.entries.forEach(entry => {
      session.counters[entry] = 0;
    });

    showScreen('practice');
    requestWakeLock();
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
    session.stats.totalAttempts++;
    session.stats.goodCount++;
    session.streak++;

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
    session.stats.totalAttempts++;
    session.stats.badCount++;
    session.streak = 0;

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
    const count = session.counters[session.currentEntry];
    document.getElementById('current-progress').textContent = `${count} / ${session.threshold}`;
    document.getElementById('stat-active').textContent = `${session.active.length} active`;
    document.getElementById('stat-removed').textContent = `${session.removed.length} mastered`;

    const streakEl = document.getElementById('streak');
    if (session.streak >= 3) {
      streakEl.textContent = `${session.streak} in a row!`;
      streakEl.classList.remove('hidden');
    } else {
      streakEl.classList.add('hidden');
    }
  }

  function flashButton(btn) {
    btn.classList.add('flash');
    setTimeout(() => btn.classList.remove('flash'), 150);
  }

  function initPractice() {
    const goodBtn = document.getElementById('btn-good');
    const badBtn = document.getElementById('btn-bad');

    // Prevent double-taps
    let processing = false;

    function triggerGood() {
      if (processing || !session) return;
      processing = true;
      flashButton(goodBtn);
      handleGood();
      setTimeout(() => { processing = false; }, 200);
    }

    function triggerBad() {
      if (processing || !session) return;
      processing = true;
      flashButton(badBtn);
      handleBad();
      setTimeout(() => { processing = false; }, 200);
    }

    goodBtn.addEventListener('click', triggerGood);
    badBtn.addEventListener('click', triggerBad);

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      if (!session) return;
      if (e.target.tagName === 'INPUT') return;

      if (e.key === 'g' || e.key === 'G' || e.key === 'ArrowRight') {
        e.preventDefault();
        triggerGood();
      } else if (e.key === 'b' || e.key === 'B' || e.key === 'ArrowLeft') {
        e.preventDefault();
        triggerBad();
      }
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
      if (session && session.stats.totalAttempts > 0) {
        const stats = session.stats;
        const pct = Math.round((stats.goodCount / stats.totalAttempts) * 100);
        alert(
          `Session Summary\n\n` +
          `Total attempts: ${stats.totalAttempts}\n` +
          `Good: ${stats.goodCount} (${pct}%)\n` +
          `Bad: ${stats.badCount}\n` +
          `Sections mastered: ${session.removed.length}`
        );
      }
      releaseWakeLock();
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
    initHomeModal();
    initExportImport();
    initEditor();
    initSessionStart();
    initPractice();
    showScreen('home');
    renderHome();
  }

  document.addEventListener('DOMContentLoaded', init);

})();
