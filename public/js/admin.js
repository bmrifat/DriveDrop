(() => {
  const logoutBtn = document.getElementById('logout-btn');
  const createForm = document.getElementById('create-form');
  const createBtn = document.getElementById('create-btn');
  const createError = document.getElementById('create-error');
  const createdBanner = document.getElementById('created-banner');
  const createdUrlEl = document.getElementById('created-url');
  const createdCopyBtn = document.getElementById('created-copy-btn');
  const refreshBtn = document.getElementById('refresh-btn');

  const loadingEl = document.getElementById('collections-loading');
  const emptyEl = document.getElementById('collections-empty');
  const errorEl = document.getElementById('collections-error');
  const tableWrap = document.getElementById('collections-table-wrap');
  const tbody = document.getElementById('collections-tbody');
  const collectionsSearch = document.getElementById('collections-search');

  const modal = document.getElementById('uploads-modal');
  const modalTitle = document.getElementById('modal-title');
  const modalClose = document.getElementById('modal-close');
  const modalLoading = document.getElementById('modal-loading');
  const modalEmpty = document.getElementById('modal-empty');
  const modalError = document.getElementById('modal-error');
  const modalTableWrap = document.getElementById('modal-table-wrap');
  const modalTbody = document.getElementById('modal-tbody');
  const modalPagination = document.getElementById('modal-pagination');
  const modalPageInfo = document.getElementById('modal-page-info');
  const modalPrev = document.getElementById('modal-prev');
  const modalNext = document.getElementById('modal-next');
  const modalSearch = document.getElementById('modal-search');
  const modalExportCsv = document.getElementById('modal-export-csv');

  const qrModal = document.getElementById('qr-modal');
  const qrTitle = document.getElementById('qr-title');
  const qrImg = document.getElementById('qr-img');
  const qrUrl = document.getElementById('qr-url');
  const qrDownload = document.getElementById('qr-download');
  const qrClose = document.getElementById('qr-close');

  let activeModalCollectionId = null;
  let activeModalPage = 1;
  let loadedUploads = [];
  let loadedCollections = [];

  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  function formatMaxMb(mb) {
    if (mb >= 1024) {
      return `${(mb / 1024).toFixed(mb % 1024 === 0 ? 0 : 1)} GB`;
    }
    return `${mb} MB`;
  }

  async function copyWithFeedback(button, text) {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    const originalText = button.textContent;
    button.textContent = 'Copied!';
    setTimeout(() => {
      button.textContent = originalText;
    }, 1500);
  }

  async function apiFetch(url, options = {}) {
    const res = await fetch(url, options);
    if (res.status === 401) {
      window.location.href = '/admin-login.html';
      throw new Error('Unauthorized');
    }
    return res;
  }

  async function loadCollections() {
    loadingEl.classList.remove('hidden');
    emptyEl.classList.add('hidden');
    errorEl.classList.add('hidden');
    tableWrap.classList.add('hidden');

    try {
      const res = await apiFetch('/api/admin/collections');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load collections');

      loadingEl.classList.add('hidden');
      loadedCollections = data.collections || [];

      if (loadedCollections.length === 0) {
        emptyEl.classList.remove('hidden');
        return;
      }

      filterAndRenderCollections();
      tableWrap.classList.remove('hidden');
    } catch (err) {
      if (err.message === 'Unauthorized') return;
      loadingEl.classList.add('hidden');
      errorEl.textContent = err.message;
      errorEl.classList.remove('hidden');
    }
  }

  function filterAndRenderCollections() {
    const q = collectionsSearch.value.trim().toLowerCase();
    const filtered = q
      ? loadedCollections.filter((c) => c.title.toLowerCase().includes(q))
      : loadedCollections;
    renderCollections(filtered);
  }

  function renderCollections(collections) {
    tbody.textContent = '';

    if (collections.length === 0) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 4;
      td.className = 'py-6 text-center text-sm text-slate-500';
      td.textContent = 'No matching links found.';
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    for (const col of collections) {
      const tr = document.createElement('tr');

      const tdTitle = document.createElement('td');
      tdTitle.className = 'py-3 pr-4';
      const titleDiv = document.createElement('div');
      titleDiv.className = 'font-medium text-slate-900';
      titleDiv.textContent = col.title;
      const metaDiv = document.createElement('div');
      metaDiv.className = 'text-xs text-slate-500 tabular-nums';
      const metaParts = [
        col.allowedTypes.join(', '),
        formatMaxMb(col.maxFileMb),
        `max ${col.maxFilesPerUser}/user`,
      ];
      if (col.expiresAt) {
        metaParts.push(`expires ${new Date(col.expiresAt).toLocaleDateString()}`);
      }
      metaDiv.textContent = metaParts.join(' • ');
      tdTitle.appendChild(titleDiv);
      tdTitle.appendChild(metaDiv);

      const tdCount = document.createElement('td');
      tdCount.className = 'py-3 px-3 text-slate-700 font-medium';
      tdCount.textContent = String(col.uploadCount);

      const tdStatus = document.createElement('td');
      tdStatus.className = 'py-3 px-3';
      const statusBtn = document.createElement('button');
      statusBtn.type = 'button';
      statusBtn.className = col.isActive
        ? 'rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-200'
        : 'rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-600 hover:bg-slate-300';
      statusBtn.textContent = col.isActive ? 'Active' : 'Paused';
      statusBtn.addEventListener('click', async () => {
        await apiFetch(`/api/admin/collections/${col.id}/toggle`, { method: 'PATCH' });
        loadCollections();
      });
      tdStatus.appendChild(statusBtn);

      const tdActions = document.createElement('td');
      tdActions.className = 'py-3 pl-3 text-right';
      const actionsWrap = document.createElement('div');
      actionsWrap.className = 'inline-flex flex-wrap justify-end gap-1.5';

      if (col.uploadUrl) {
        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100';
        copyBtn.textContent = 'Copy Link';
        copyBtn.addEventListener('click', () => copyWithFeedback(copyBtn, col.uploadUrl));
        actionsWrap.appendChild(copyBtn);

        const qrBtn = document.createElement('button');
        qrBtn.type = 'button';
        qrBtn.className = 'rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100';
        qrBtn.textContent = 'QR';
        qrBtn.addEventListener('click', () => {
          const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(col.uploadUrl)}`;
          qrTitle.textContent = col.title;
          qrImg.src = qrSrc;
          qrUrl.textContent = col.uploadUrl;
          qrDownload.href = qrSrc;
          qrModal.classList.remove('hidden');
        });
        actionsWrap.appendChild(qrBtn);
      }

      const driveLink = document.createElement('a');
      driveLink.href = col.driveFolderUrl;
      driveLink.target = '_blank';
      driveLink.rel = 'noopener noreferrer';
      driveLink.className = 'rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100';
      driveLink.textContent = 'Open in Drive';
      actionsWrap.appendChild(driveLink);

      const uploadsBtn = document.createElement('button');
      uploadsBtn.type = 'button';
      uploadsBtn.className = 'rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100';
      uploadsBtn.textContent = 'View uploads';
      uploadsBtn.addEventListener('click', () => openUploadsModal(col.id, col.title, 1));
      actionsWrap.appendChild(uploadsBtn);

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'rounded-lg px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50';
      deleteBtn.textContent = 'Delete';
      deleteBtn.addEventListener('click', async () => {
        if (!confirm(`Delete "${col.title}" from DriveDrop? Files in Google Drive will NOT be deleted.`)) {
          return;
        }
        await apiFetch(`/api/admin/collections/${col.id}`, { method: 'DELETE' });
        loadCollections();
      });
      actionsWrap.appendChild(deleteBtn);

      tdActions.appendChild(actionsWrap);

      tr.appendChild(tdTitle);
      tr.appendChild(tdCount);
      tr.appendChild(tdStatus);
      tr.appendChild(tdActions);
      tbody.appendChild(tr);
    }
  }

  function renderModalRows(uploads) {
    modalTbody.textContent = '';
    for (const u of uploads) {
      const tr = document.createElement('tr');

      const tdName = document.createElement('td');
      tdName.className = 'py-2 pr-3 font-medium text-slate-800';
      tdName.textContent = u.uploaderName;

      const tdFile = document.createElement('td');
      tdFile.className = 'py-2 px-3 text-slate-600 break-all';
      tdFile.textContent = u.originalName;

      const tdSize = document.createElement('td');
      tdSize.className = 'py-2 px-3 text-slate-600 whitespace-nowrap tabular-nums';
      tdSize.textContent = formatBytes(u.sizeBytes);

      const tdTime = document.createElement('td');
      tdTime.className = 'py-2 pl-3 text-slate-500 whitespace-nowrap';
      tdTime.textContent = new Date(u.uploadedAt).toLocaleString();

      tr.appendChild(tdName);
      tr.appendChild(tdFile);
      tr.appendChild(tdSize);
      tr.appendChild(tdTime);
      modalTbody.appendChild(tr);
    }
  }

  async function openUploadsModal(collectionId, title, page) {
    activeModalCollectionId = collectionId;
    activeModalPage = page;
    modalTitle.textContent = `Uploads — ${title}`;
    modalSearch.value = '';
    modal.classList.remove('hidden');

    modalLoading.classList.remove('hidden');
    modalEmpty.classList.add('hidden');
    modalError.classList.add('hidden');
    modalTableWrap.classList.add('hidden');
    modalPagination.classList.add('hidden');

    try {
      const res = await apiFetch(`/api/admin/collections/${collectionId}/uploads?page=${page}&limit=20`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load uploads');

      modalLoading.classList.add('hidden');
      loadedUploads = data.uploads || [];

      if (loadedUploads.length === 0) {
        modalEmpty.classList.remove('hidden');
        return;
      }

      renderModalRows(loadedUploads);
      modalTableWrap.classList.remove('hidden');

      const { page: curPage, totalPages, total } = data.pagination;
      modalPageInfo.textContent = `Page ${curPage} of ${totalPages} (${total} total)`;
      modalPrev.disabled = curPage <= 1;
      modalNext.disabled = curPage >= totalPages;
      modalPagination.classList.remove('hidden');
    } catch (err) {
      if (err.message === 'Unauthorized') return;
      modalLoading.classList.add('hidden');
      modalError.textContent = err.message;
      modalError.classList.remove('hidden');
    }
  }

  function escapeCsvCell(value) {
    const str = String(value ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  modalExportCsv.addEventListener('click', () => {
    if (loadedUploads.length === 0) return;
    const header = ['Uploader', 'File Name', 'Size (Bytes)', 'Uploaded At'];
    const rows = loadedUploads.map((u) => [
      escapeCsvCell(u.uploaderName),
      escapeCsvCell(u.originalName),
      escapeCsvCell(u.sizeBytes),
      escapeCsvCell(new Date(u.uploadedAt).toISOString()),
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `drivedrop-uploads-${activeModalCollectionId || 'export'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  });

  modalSearch.addEventListener('input', () => {
    const q = modalSearch.value.trim().toLowerCase();
    const filtered = q
      ? loadedUploads.filter(
          (u) =>
            u.uploaderName.toLowerCase().includes(q) ||
            u.originalName.toLowerCase().includes(q)
        )
      : loadedUploads;
    renderModalRows(filtered);
  });

  qrClose.addEventListener('click', () => qrModal.classList.add('hidden'));
  qrModal.addEventListener('click', (e) => {
    if (e.target === qrModal) qrModal.classList.add('hidden');
  });

  modalClose.addEventListener('click', () => modal.classList.add('hidden'));
  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.classList.add('hidden');
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!modal.classList.contains('hidden')) modal.classList.add('hidden');
      if (!qrModal.classList.contains('hidden')) qrModal.classList.add('hidden');
      return;
    }
    if (
      e.key === '/' &&
      !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)
    ) {
      e.preventDefault();
      collectionsSearch.focus();
    }
  });
  modalPrev.addEventListener('click', () => {
    if (activeModalPage > 1) {
      openUploadsModal(activeModalCollectionId, modalTitle.textContent.replace(/^Uploads — /, ''), activeModalPage - 1);
    }
  });
  modalNext.addEventListener('click', () => {
    openUploadsModal(activeModalCollectionId, modalTitle.textContent.replace(/^Uploads — /, ''), activeModalPage + 1);
  });

  createForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    createError.classList.add('hidden');
    createBtn.disabled = true;
    createBtn.textContent = 'Creating...';

    try {
      const expiresVal = document.getElementById('col-expires').value;
      const payload = {
        title: document.getElementById('col-title').value.trim(),
        allowedTypes: document.getElementById('col-types').value.trim(),
        maxFileMb: Number(document.getElementById('col-max-mb').value),
        maxFilesPerUser: Number(document.getElementById('col-max-files').value),
        expiresAt: expiresVal ? new Date(expiresVal).toISOString() : null,
        createUploaderSubfolder: document.getElementById('col-subfolder').checked,
      };

      const res = await apiFetch('/api/admin/collections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to create collection');
      }

      createForm.reset();
      document.getElementById('col-types').value = 'jpg,jpeg,png,webp,pdf,mp4,zip';
      document.getElementById('col-max-mb').value = '61440';
      document.getElementById('col-max-files').value = '20';
      document.getElementById('col-subfolder').checked = true;

      if (data.uploadUrl) {
        createdUrlEl.textContent = data.uploadUrl;
        createdBanner.classList.remove('hidden');
      }
      loadCollections();
    } catch (err) {
      if (err.message === 'Unauthorized') return;
      createError.textContent = err.message;
      createError.classList.remove('hidden');
    } finally {
      createBtn.disabled = false;
      createBtn.textContent = 'Create Link';
    }
  });

  createdCopyBtn.addEventListener('click', () => {
    copyWithFeedback(createdCopyBtn, createdUrlEl.textContent);
  });

  logoutBtn.addEventListener('click', async () => {
    await fetch('/api/admin/logout', { method: 'POST' });
    window.location.href = '/admin-login.html';
  });

  collectionsSearch.addEventListener('input', filterAndRenderCollections);
  refreshBtn.addEventListener('click', loadCollections);

  loadCollections();
})();
