(() => {
  const token = window.location.pathname.split('/').filter(Boolean).pop();

  const loadingState = document.getElementById('loading-state');
  const inactiveState = document.getElementById('inactive-state');
  const uploadCard = document.getElementById('upload-card');
  const titleEl = document.getElementById('collection-title');
  const metaEl = document.getElementById('collection-meta');
  const dropHintEl = document.getElementById('drop-hint');
  const nameInput = document.getElementById('uploader-name');
  const nameErrorEl = document.getElementById('name-error');
  const dropZone = document.getElementById('drop-zone');
  const fileInput = document.getElementById('file-input');
  const fileListWrapper = document.getElementById('file-list-wrapper');
  const fileListEl = document.getElementById('file-list');
  const uploadBtn = document.getElementById('upload-btn');
  const clearCompletedBtn = document.getElementById('clear-completed-btn');

  let collectionConfig = null;
  let queue = [];
  let isUploading = false;

  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function getExtension(filename) {
    const parts = String(filename || '').split('.');
    return parts.length > 1 ? parts.pop().toLowerCase() : '';
  }

  function showInactive() {
    loadingState.classList.add('hidden');
    uploadCard.classList.add('hidden');
    inactiveState.classList.remove('hidden');
  }

  async function loadCollection() {
    if (!token) {
      showInactive();
      return;
    }

    try {
      const res = await fetch(`/api/link/${encodeURIComponent(token)}`);
      if (!res.ok) {
        showInactive();
        return;
      }

      collectionConfig = await res.json();
      titleEl.textContent = collectionConfig.title;
      document.title = `${collectionConfig.title} — DriveDrop`;

      const typesText = collectionConfig.allowedTypes.map((t) => t.toUpperCase()).join(', ');
      metaEl.textContent = `Allowed: ${typesText} • Max ${collectionConfig.maxFileMb} MB per file • Up to ${collectionConfig.maxFilesPerUser} files`;
      dropHintEl.textContent = `${typesText} up to ${collectionConfig.maxFileMb} MB`;

      fileInput.setAttribute(
        'accept',
        collectionConfig.allowedTypes.map((t) => `.${t}`).join(',')
      );

      loadingState.classList.add('hidden');
      uploadCard.classList.remove('hidden');
    } catch {
      showInactive();
    }
  }

  function addFiles(fileList) {
    if (!collectionConfig) return;
    const maxBytes = collectionConfig.maxFileMb * 1024 * 1024;

    for (const file of Array.from(fileList)) {
      const ext = getExtension(file.name);
      let preError = null;

      if (!collectionConfig.allowedTypes.includes(ext)) {
        preError = `Type ".${ext || 'unknown'}" not allowed`;
      } else if (file.size > maxBytes) {
        preError = `Exceeds ${collectionConfig.maxFileMb} MB limit`;
      } else if (file.size === 0) {
        preError = 'File is empty';
      }

      const item = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        status: preError ? 'failed' : 'pending',
        progress: 0,
        error: preError,
        previewUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : null,
      };

      queue.push(item);
    }

    renderQueue();
  }

  function renderQueue() {
    if (queue.length === 0) {
      fileListWrapper.classList.add('hidden');
      uploadBtn.disabled = true;
      return;
    }

    fileListWrapper.classList.remove('hidden');
    fileListEl.textContent = '';

    const hasFinished = queue.some((i) => i.status === 'success');
    clearCompletedBtn.classList.toggle('hidden', !hasFinished || isUploading);

    const hasPending = queue.some((i) => i.status === 'pending');
    uploadBtn.disabled = isUploading || !hasPending;
    uploadBtn.textContent = isUploading ? 'Uploading...' : 'Upload Files';

    for (const item of queue) {
      const li = document.createElement('li');
      li.className = 'rounded-xl border border-slate-200 bg-slate-50 p-3';

      const topRow = document.createElement('div');
      topRow.className = 'flex items-center gap-3';

      if (item.previewUrl) {
        const img = document.createElement('img');
        img.src = item.previewUrl;
        img.alt = '';
        img.className = 'h-11 w-11 shrink-0 rounded-lg object-cover border border-slate-200';
        topRow.appendChild(img);
      } else {
        const badge = document.createElement('div');
        badge.className =
          'flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-xs font-bold uppercase text-indigo-700';
        badge.textContent = getExtension(item.file.name) || 'FILE';
        topRow.appendChild(badge);
      }

      const info = document.createElement('div');
      info.className = 'min-w-0 flex-1';

      const fileNameEl = document.createElement('p');
      fileNameEl.className = 'truncate text-sm font-medium text-slate-800';
      fileNameEl.textContent = item.file.name;

      const subEl = document.createElement('p');
      subEl.className = 'text-xs text-slate-500';
      subEl.textContent = formatBytes(item.file.size);

      info.appendChild(fileNameEl);
      info.appendChild(subEl);
      topRow.appendChild(info);

      const statusWrap = document.createElement('div');
      statusWrap.className = 'shrink-0 flex items-center gap-2';

      if (item.status === 'pending') {
        const span = document.createElement('span');
        span.className = 'text-xs font-medium text-slate-500';
        span.textContent = 'Pending';
        statusWrap.appendChild(span);

        if (!isUploading) {
          const removeBtn = document.createElement('button');
          removeBtn.type = 'button';
          removeBtn.className = 'text-xs text-slate-400 hover:text-rose-600 px-1';
          removeBtn.textContent = 'Remove';
          removeBtn.addEventListener('click', () => {
            if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
            queue = queue.filter((q) => q.id !== item.id);
            renderQueue();
          });
          statusWrap.appendChild(removeBtn);
        }
      } else if (item.status === 'uploading') {
        const span = document.createElement('span');
        span.className = 'text-xs font-semibold text-indigo-600';
        span.textContent = `${item.progress}%`;
        statusWrap.appendChild(span);
      } else if (item.status === 'success') {
        const span = document.createElement('span');
        span.className = 'text-xs font-semibold text-emerald-600';
        span.textContent = '✅ Uploaded';
        statusWrap.appendChild(span);
      } else if (item.status === 'failed') {
        const span = document.createElement('span');
        span.className = 'text-xs font-semibold text-rose-600';
        span.textContent = '❌ Failed';
        statusWrap.appendChild(span);

        if (!isUploading) {
          const retryBtn = document.createElement('button');
          retryBtn.type = 'button';
          retryBtn.className =
            'rounded-lg bg-rose-100 px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-200';
          retryBtn.textContent = 'Retry';
          retryBtn.addEventListener('click', () => {
            item.status = 'pending';
            item.error = null;
            item.progress = 0;
            startUpload();
          });
          statusWrap.appendChild(retryBtn);
        }
      }

      topRow.appendChild(statusWrap);
      li.appendChild(topRow);

      if (item.status === 'uploading') {
        const barTrack = document.createElement('div');
        barTrack.className = 'mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200';
        const barFill = document.createElement('div');
        barFill.className = 'h-full bg-indigo-600 transition-all duration-150';
        barFill.style.width = `${item.progress}%`;
        barTrack.appendChild(barFill);
        li.appendChild(barTrack);
      }

      if (item.status === 'failed' && item.error) {
        const errP = document.createElement('p');
        errP.className = 'mt-1.5 text-xs text-rose-600';
        errP.textContent = item.error;
        li.appendChild(errP);
      }

      fileListEl.appendChild(li);
    }
  }

  function uploadSingleItem(item, uploaderName) {
    return new Promise((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `/api/upload/${encodeURIComponent(token)}`);

      xhr.upload.addEventListener('progress', (e) => {
        if (e.lengthComputable) {
          item.progress = Math.round((e.loaded / e.total) * 100);
          renderQueue();
        }
      });

      xhr.addEventListener('load', () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          item.status = 'success';
          item.progress = 100;
          item.error = null;
        } else {
          item.status = 'failed';
          try {
            const data = JSON.parse(xhr.responseText);
            item.error = data.error || 'Upload failed';
          } catch {
            item.error = `Upload failed (${xhr.status})`;
          }
        }
        resolve();
      });

      xhr.addEventListener('error', () => {
        item.status = 'failed';
        item.error = 'Network error. Please try again.';
        resolve();
      });

      const formData = new FormData();
      formData.append('name', uploaderName);
      formData.append('file', item.file);
      xhr.send(formData);
    });
  }

  async function startUpload() {
    if (isUploading) return;

    const trimmedName = nameInput.value.trim();
    if (trimmedName.length < 2 || trimmedName.length > 60) {
      nameErrorEl.textContent = 'Please enter your name (2–60 characters).';
      nameErrorEl.classList.remove('hidden');
      nameInput.focus();
      return;
    }
    nameErrorEl.classList.add('hidden');

    isUploading = true;
    renderQueue();

    for (const item of queue) {
      if (item.status !== 'pending') continue;
      item.status = 'uploading';
      item.progress = 0;
      renderQueue();
      await uploadSingleItem(item, trimmedName);
      renderQueue();
    }

    isUploading = false;
    renderQueue();
  }

  dropZone.addEventListener('click', () => fileInput.click());
  dropZone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInput.click();
    }
  });

  fileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
      addFiles(e.target.files);
      fileInput.value = '';
    }
  });

  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('border-indigo-500', 'bg-indigo-50');
  });

  dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('border-indigo-500', 'bg-indigo-50');
  });

  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('border-indigo-500', 'bg-indigo-50');
    if (e.dataTransfer.files.length > 0) {
      addFiles(e.dataTransfer.files);
    }
  });

  clearCompletedBtn.addEventListener('click', () => {
    queue = queue.filter((item) => {
      if (item.status === 'success' && item.previewUrl) {
        URL.revokeObjectURL(item.previewUrl);
      }
      return item.status !== 'success';
    });
    renderQueue();
  });

  uploadBtn.addEventListener('click', startUpload);

  loadCollection();
})();
