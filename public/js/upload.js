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
  const folderInput = document.getElementById('folder-input');
  const chooseFolderBtn = document.getElementById('choose-folder-btn');
  const fileListWrapper = document.getElementById('file-list-wrapper');
  const fileListEl = document.getElementById('file-list');
  const uploadBtn = document.getElementById('upload-btn');
  const clearCompletedBtn = document.getElementById('clear-completed-btn');
  const clearAllBtn = document.getElementById('clear-all-btn');
  const retryFailedBtn = document.getElementById('retry-failed-btn');
  const uploadSummaryEl = document.getElementById('upload-summary');
  const queueStatsEl = document.getElementById('queue-stats');

  let collectionConfig = null;
  let queue = [];
  let isUploading = false;

  try {
    const savedName = localStorage.getItem('drivedrop_uploader_name');
    if (savedName) nameInput.value = savedName;
  } catch {
    // ignore storage access errors
  }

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
      const maxLabel = formatMaxMb(collectionConfig.maxFileMb);
      metaEl.textContent = `Allowed: ${typesText} • Max ${maxLabel} per file • Up to ${collectionConfig.maxFilesPerUser} files`;
      dropHintEl.textContent = `${typesText} up to ${maxLabel}`;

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
      const isDuplicate = queue.some(
        (existing) =>
          existing.file.name === file.name &&
          existing.file.size === file.size &&
          existing.file.lastModified === file.lastModified
      );
      if (isDuplicate) continue;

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

    const totalBytes = queue.reduce((sum, i) => sum + (i.file?.size || 0), 0);
    queueStatsEl.textContent = `(${queue.length} file${queue.length === 1 ? '' : 's'} • ${formatBytes(totalBytes)})`;

    const hasFinished = queue.some((i) => i.status === 'success');
    clearCompletedBtn.classList.toggle('hidden', !hasFinished || isUploading);
    clearAllBtn.classList.toggle('hidden', queue.length === 0 || isUploading);

    const hasFailed = queue.some((i) => i.status === 'failed');
    retryFailedBtn.classList.toggle('hidden', !hasFailed || isUploading);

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
        span.className = 'text-xs font-semibold text-indigo-600 tabular-nums';
        span.textContent = item.speedText
          ? `${item.progress}% • ${item.speedText}`
          : `${item.progress}%`;
        statusWrap.appendChild(span);
      } else if (item.status === 'success') {
        const badge = document.createElement('span');
        badge.className = 'inline-flex items-center gap-1 text-xs font-semibold text-emerald-700';
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('class', 'h-4 w-4');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '2');
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('stroke-linecap', 'round');
        path.setAttribute('stroke-linejoin', 'round');
        path.setAttribute('d', 'M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z');
        svg.appendChild(path);
        const text = document.createElement('span');
        text.textContent = 'Uploaded';
        badge.appendChild(svg);
        badge.appendChild(text);
        statusWrap.appendChild(badge);
      } else if (item.status === 'failed') {
        const badge = document.createElement('span');
        badge.className = 'inline-flex items-center gap-1 text-xs font-semibold text-rose-700';
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('class', 'h-4 w-4');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '2');
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('stroke-linecap', 'round');
        path.setAttribute('stroke-linejoin', 'round');
        path.setAttribute('d', 'M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z');
        svg.appendChild(path);
        const text = document.createElement('span');
        text.textContent = 'Failed';
        badge.appendChild(svg);
        badge.appendChild(text);
        statusWrap.appendChild(badge);

        if (!isUploading) {
          const retryBtn = document.createElement('button');
          retryBtn.type = 'button';
          retryBtn.className =
            'min-h-[36px] rounded-lg bg-rose-100 px-2.5 py-1 text-xs font-semibold text-rose-800 transition hover:bg-rose-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600';
          retryBtn.textContent = 'Retry';
          retryBtn.addEventListener('click', () => {
            item.status = 'pending';
            item.error = null;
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

  const CHUNK_SIZE = 16 * 1024 * 1024; // 16 MB (multiple of 256 KB for Google Drive)

  async function readHeaderBase64(file) {
    const slice = file.slice(0, 4100);
    const buf = await slice.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  function uploadChunkXhr(uploadUrl, chunkBlob, start, end, total, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', uploadUrl);
      xhr.setRequestHeader('Content-Range', `bytes ${start}-${end}/${total}`);

      xhr.upload.addEventListener('progress', (e) => {
        if (e.lengthComputable) {
          onProgress(e.loaded);
        }
      });

      xhr.addEventListener('load', () => {
        if (xhr.status === 308) {
          resolve({ done: false, range: xhr.getResponseHeader('Range') });
        } else if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const data = JSON.parse(xhr.responseText);
            resolve({ done: true, driveFile: data });
          } catch {
            reject(new Error('Invalid response from Google Drive'));
          }
        } else {
          const err = new Error(`Drive upload failed (${xhr.status})`);
          err.status = xhr.status;
          reject(err);
        }
      });

      xhr.addEventListener('error', () => {
        const err = new Error('Network error during chunk upload');
        err.transient = true;
        reject(err);
      });

      xhr.send(chunkBlob);
    });
  }

  async function uploadSingleItem(item, uploaderName) {
    try {
      const total = item.file.size;

      if (!item.uploadUrl || !item.completionToken) {
        const headerBase64 = await readHeaderBase64(item.file);
        const initRes = await fetch(`/api/upload/${encodeURIComponent(token)}/init`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: uploaderName,
            fileName: item.file.name,
            fileSize: total,
            headerBase64,
          }),
        });

        const initData = await initRes.json().catch(() => ({}));
        if (!initRes.ok) {
          throw new Error(initData.error || `Failed to start upload (${initRes.status})`);
        }

        item.uploadUrl = initData.uploadUrl;
        item.completionToken = initData.completionToken;
        item.offset = 0;
      }

      let offset = item.offset || 0;
      let driveFile = null;
      const uploadStartTime = Date.now();
      const startOffset = offset;

      function formatEta(seconds) {
        if (!Number.isFinite(seconds) || seconds < 0) return '';
        if (seconds < 60) return `${Math.ceil(seconds)}s left`;
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        if (mins < 60) return `${mins}m ${secs}s left`;
        const hrs = Math.floor(mins / 60);
        return `${hrs}h ${mins % 60}m left`;
      }

      while (offset < total) {
        const end = Math.min(offset + CHUNK_SIZE, total) - 1;
        const chunk = item.file.slice(offset, end + 1);

        let attempt = 0;
        let result = null;
        while (attempt < 3) {
          try {
            result = await uploadChunkXhr(item.uploadUrl, chunk, offset, end, total, (loaded) => {
              const uploadedNow = offset + loaded;
              item.progress = Math.min(99, Math.round((uploadedNow / total) * 100));
              const elapsedSec = (Date.now() - uploadStartTime) / 1000;
              if (elapsedSec > 0.5) {
                const bytesPerSec = (uploadedNow - startOffset) / elapsedSec;
                const mbPerSec = bytesPerSec / (1024 * 1024);
                const eta = bytesPerSec > 0 ? formatEta((total - uploadedNow) / bytesPerSec) : '';
                item.speedText = `${mbPerSec.toFixed(1)} MB/s${eta ? ` • ${eta}` : ''}`;
              }
              renderQueue();
            });
            break;
          } catch (err) {
            attempt += 1;
            const retryable = err.transient || err.status === 429 || err.status >= 500;
            if (!retryable || attempt >= 3) {
              throw err;
            }
            await new Promise((r) => setTimeout(r, 1000 * attempt));
          }
        }

        if (result.done) {
          driveFile = result.driveFile;
          offset = total;
          item.offset = total;
          break;
        }

        offset = end + 1;
        item.offset = offset;
        item.progress = Math.min(99, Math.round((offset / total) * 100));
        renderQueue();
      }

      const completeRes = await fetch(`/api/upload/${encodeURIComponent(token)}/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          completionToken: item.completionToken,
          driveFileId: driveFile.id,
        }),
      });

      const completeData = await completeRes.json().catch(() => ({}));
      if (!completeRes.ok) {
        throw new Error(completeData.error || 'Failed to record upload');
      }

      item.status = 'success';
      item.progress = 100;
      item.error = null;
    } catch (err) {
      item.status = 'failed';
      item.error = err.message || 'Upload failed';
    }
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
    try {
      localStorage.setItem('drivedrop_uploader_name', trimmedName);
    } catch {
      // ignore storage access errors
    }

    isUploading = true;
    uploadSummaryEl.classList.add('hidden');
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

    const successCount = queue.filter((i) => i.status === 'success').length;
    const failedCount = queue.filter((i) => i.status === 'failed').length;
    if (successCount > 0 || failedCount > 0) {
      uploadSummaryEl.className =
        failedCount === 0
          ? 'rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-center text-sm font-medium text-emerald-800'
          : 'rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-center text-sm font-medium text-amber-800';
      uploadSummaryEl.textContent =
        failedCount === 0
          ? `All ${successCount} file${successCount === 1 ? '' : 's'} uploaded successfully.`
          : `${successCount} uploaded, ${failedCount} failed. Use Retry on failed items.`;
    }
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

  chooseFolderBtn.addEventListener('click', () => folderInput.click());
  folderInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
      addFiles(e.target.files);
      folderInput.value = '';
    }
  });

  async function collectDroppedEntries(items) {
    const collected = [];
    async function traverse(entry) {
      if (entry.isFile) {
        await new Promise((resolve) => {
          entry.file((f) => {
            collected.push(f);
            resolve();
          }, () => resolve());
        });
      } else if (entry.isDirectory) {
        const reader = entry.createReader();
        await new Promise((resolve) => {
          const readBatch = () => {
            reader.readEntries(async (entries) => {
              if (!entries.length) {
                resolve();
                return;
              }
              for (const child of entries) {
                await traverse(child);
              }
              readBatch();
            }, () => resolve());
          };
          readBatch();
        });
      }
    }

    for (const item of Array.from(items)) {
      const entry = item.webkitGetAsEntry ? item.webkitGetAsEntry() : null;
      if (entry) {
        await traverse(entry);
      }
    }
    return collected;
  }

  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('border-indigo-500', 'bg-indigo-50');
  });

  dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('border-indigo-500', 'bg-indigo-50');
  });

  dropZone.addEventListener('drop', async (e) => {
    e.preventDefault();
    dropZone.classList.remove('border-indigo-500', 'bg-indigo-50');
    if (e.dataTransfer.items && e.dataTransfer.items.length > 0 && e.dataTransfer.items[0].webkitGetAsEntry) {
      const files = await collectDroppedEntries(e.dataTransfer.items);
      if (files.length > 0) {
        addFiles(files);
        return;
      }
    }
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

  clearAllBtn.addEventListener('click', () => {
    if (isUploading) return;
    for (const item of queue) {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    }
    queue = [];
    uploadSummaryEl.classList.add('hidden');
    renderQueue();
  });

  retryFailedBtn.addEventListener('click', () => {
    if (isUploading) return;
    for (const item of queue) {
      if (item.status === 'failed') {
        item.status = 'pending';
        item.error = null;
      }
    }
    startUpload();
  });

  uploadBtn.addEventListener('click', startUpload);
  nameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!uploadBtn.disabled) {
        startUpload();
      }
    }
  });

  window.addEventListener('beforeunload', (e) => {
    if (isUploading) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  loadCollection();
})();
