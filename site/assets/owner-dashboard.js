(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const state = {
    session: null, csrf: '', photos: [], bookings: [], photosLoaded: false,
    photoBusy: false, photoRefreshing: false, photoRequest: null, bookingRequest: null, bookingBusy: new Set(),
    photoDrafts: new Map(), photoExpanded: new Set(), bookingExpanded: new Set(),
    queue: [], preparing: false, uploading: false, uploadProgress: '',
    describing: false, descriptionProgress: '', autoDescriptions: true, optimizing: false,
    activeTab: 'bookings', deleteId: null, alertBusy: false, subscribed: false,
    subscription: null, registration: null, installPrompt: null, toastTimer: null
  };
  const statusLabels = { new: 'New', contacted: 'Contacted', booked: 'Booked', done: 'Done', lost: 'Lost' };
  const staffTabs = { owner:['today','bookings','business','close','photos','alerts'], manager:['today','bookings'], attendant:['booth'] };
  const replies = [
    ['First response', 'Hi, this is Bubble Lane Auto Spa. Thanks for your request. What time works best for a quick call?'],
    ['Confirm vehicle', 'Hi, this is Bubble Lane Auto Spa. Could you confirm the year, make and model of the vehicle for your request?'],
    ['Follow-up', 'Hi, this is Bubble Lane Auto Spa following up on your request. Would you still like us to find a time for your visit?'],
  ];
  let lostSelection = null;
  const defaultCaption = 'Detailed at Bubble Lane Auto Spa';
  const photoTextLimit = 1000;
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const supportsPush = () => window.isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const iconPaths = {
    eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
    trash: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
    phone: 'M8 3 4 5c-1 7 8 16 15 15l2-4-5-3-2 2c-3-1-4-2-5-5l2-2-3-5Z',
    mail: 'M3 5h18v14H3V5Zm0 1 9 7 9-7'
  };

  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = String(text);
    return element;
  }
  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', iconPaths[name]);
    svg.append(path);
    return svg;
  }
  function message(id, text, kind = '') {
    const target = $(id);
    target.textContent = text || '';
    target.classList.toggle('is-error', kind === 'error');
    target.classList.toggle('is-success', kind === 'success');
  }
  function notice(id, text) {
    $(id).textContent = text || '';
    $(id).hidden = !text;
  }
  function toast(text, error = false) {
    window.clearTimeout(state.toastTimer);
    $('toast').textContent = text;
    $('toast').classList.toggle('is-error', error);
    $('toast').hidden = false;
    state.toastTimer = window.setTimeout(() => { $('toast').hidden = true; }, error ? 7500 : 4500);
  }
  function safeSignInURL(value) {
    try {
      const url = new URL(value, location.origin);
      if (url.origin === location.origin && url.pathname === '/signin-with-chatgpt') return url.pathname + url.search;
    } catch (_) { /* Use the known dispatch-owned path. */ }
    return '/signin-with-chatgpt?return_to=%2Fadmin%2F';
  }
  function showAccess(title, copy, signIn, retry = false) {
    $('dashboard').hidden = true;
    $('access-state').hidden = false;
    $('access-spinner').hidden = true;
    $('access-title').textContent = title;
    $('access-copy').textContent = copy;
    $('signin-button').hidden = !signIn;
    $('signin-button').href = safeSignInURL(signIn);
    $('access-retry').hidden = !retry;
  }
  async function api(path, options = {}) {
    if (!navigator.onLine) throw new Error('You’re offline. Reconnect and try again.');
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), options.body instanceof FormData ? 60000 : 25000);
    const method = options.method || 'GET';
    const headers = { Accept: 'application/json' };
    let body = options.body;
    if (options.json !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(options.json); }
    if (!['GET', 'HEAD'].includes(method)) {
      if (!state.csrf) { window.clearTimeout(timer); throw new Error('Please reload the dashboard before saving.'); }
      headers['X-CSRF-Token'] = state.csrf;
    }
    try {
      const response = await fetch(path, { method, headers, body, credentials: 'same-origin', cache: 'no-store', signal: controller.signal });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const error = new Error(typeof data.error === 'string' ? data.error : 'That didn’t go through. Please try again.');
        error.status = response.status;
        if (response.status === 401) {
          state.session = null;
          state.csrf = '';
          showAccess('Sign in to continue.', 'Use your owner account to manage photos and booking requests.', data.signInUrl || true);
        }
        throw error;
      }
      return data;
    } catch (error) {
      if (error.name === 'AbortError') throw new Error(options.timeoutMessage || 'The request took too long. Refresh before trying again so you can check whether it saved.');
      if (error instanceof TypeError) throw new Error('Couldn’t reach your website. Check your connection and try again.');
      throw error;
    } finally { window.clearTimeout(timer); }
  }
  let laneSaving = false;
  let laneRequest = 0;
  const laneButtons = Array.from(document.querySelectorAll('[data-set-lane]'));
  async function updateLane(selection) {
    if (laneSaving || !state.session || !['today','booth'].includes(state.activeTab)) return;
    const request = ++laneRequest;
    const target = $('staff-lane-status');
    if (selection) {
      laneSaving = true;
      laneButtons.forEach(button => { button.disabled = true; });
      target.textContent = 'Saving lane status…';
    }
    try {
      const result = await api('/api/admin/lane-status', selection ? {method:'PUT',json:{status:selection}} : {});
      if (request !== laneRequest) return;
      laneButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.setLane === result.selected)));
      const label = laneButtons.find(button => button.dataset.setLane === result.status)?.textContent;
      const selected = laneButtons.find(button => button.dataset.setLane === result.selected)?.textContent;
      const time = Date.parse(result.updatedAt);
      const last = Number.isFinite(time) ? new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',hour:'numeric',minute:'2-digit'}).format(time) + ' CT' : '';
      target.textContent = label ? 'On the website: ' + label + '.' : 'The website is showing no lane status.';
      if (selected && last) target.textContent += ' Last set to “' + selected + '” at ' + last + '.';
      if (!selected) target.textContent += ' No update has been entered today.';
    } catch (error) {
      if (request !== laneRequest) return;
      target.textContent = (selection ? 'Save unconfirmed. ' : 'Lane status unavailable. ') + error.message;
    } finally {
      if (selection) {
        laneSaving = false;
        laneButtons.forEach(button => { button.disabled = false; });
      }
    }
  }
  laneButtons.forEach(button => button.addEventListener('click', () => updateLane(button.dataset.setLane)));
  function switchTab(name, focus = false) {
    const allowed = staffTabs[state.session?.role] || [];
    if (!allowed.includes(name)) name = allowed[0];
    state.activeTab = name;
    for (const tab of document.querySelectorAll('[data-tab]')) {
      const selected = tab.dataset.tab === name;
      tab.hidden = !allowed.includes(tab.dataset.tab);
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      $('panel-' + tab.dataset.tab).hidden = !selected;
    }
    if (!name) return;
    if (location.hash !== '#' + name) history.replaceState(null, '', location.pathname + location.search + '#' + name);
    if (focus) $('tab-' + name).focus();
    if (name === 'today' || name === 'booth') {
      const panel = $('panel-' + name);
      if ($('staff-lane').parentElement !== panel) panel.append($('staff-lane'));
      updateLane();
    }
    if (name === 'business' || name === 'close') window.ownerOperations?.open(name, {api, session:state.session});
  }
  function maxPhotos() { return Number(state.session?.limits?.maxPhotos) || 30; }
  function maxUploadBytes() { return Number(state.session?.limits?.maxUploadBytes) || 8388608; }
  function readyUploads() { return state.queue.filter((item) => item.file && ['ready', 'failed'].includes(item.status)); }
  function descriptionsEnabled() { return state.session?.descriptions?.configured === true && state.autoDescriptions; }
  function descriptionSettings() {
    const configured = state.session?.descriptions?.configured === true;
    $('auto-description-option').hidden = !configured;
    $('auto-descriptions').checked = state.autoDescriptions;
    $('description-setup-note').hidden = configured;
    $('description-privacy-note').hidden = !configured;
    $('upload-instructions').textContent = configured
      ? 'Choose your photos. Captions and image descriptions fill in automatically, then you can upload the whole batch.'
      : 'Choose your photos and upload the whole batch. You can add an individual caption if you want.';
    updateUploadControls();
  }
  function updateUploadControls() {
    const ready = readyUploads().length;
    const button = $('upload-button');
    // Choosing files never depends on the gallery API finishing or a file already being chosen.
    button.disabled = state.uploading || (ready > 0 && (state.preparing || state.describing || state.photoBusy));
    button.textContent = state.uploading ? state.uploadProgress || 'Uploading photos…' : state.preparing && ready ? 'Preparing photos…' : state.describing && ready ? state.descriptionProgress || 'Writing descriptions…' : ready ? `Upload ${ready} photo${ready === 1 ? '' : 's'}` : 'Choose photos';
    $('photo-file').disabled = state.uploading;
    $('choose-more-photos').hidden = state.queue.length === 0;
    $('choose-more-photos').disabled = state.uploading;
    $('clear-upload').disabled = state.uploading;
    $('auto-descriptions').disabled = state.uploading;
    $('retry-descriptions').hidden = !state.session?.descriptions?.configured || !state.queue.some((item) => item.file && item.descriptionStatus === 'failed');
    $('retry-descriptions').disabled = state.uploading || state.preparing || state.describing || state.photoBusy;
    if ($('optimize-photos')) $('optimize-photos').disabled = state.photoBusy || state.photoRefreshing || state.preparing || state.describing || state.uploading || !state.photos.some(photo => !photo.optimized && String(photo.url).startsWith('/media/'));
  }
  function setPhotoBusy(busy) {
    state.photoBusy = busy;
    const locked = busy || state.photoRefreshing;
    $('photo-list').setAttribute('aria-busy', String(locked));
    for (const control of $('photo-list').querySelectorAll('button,input,textarea')) control.disabled = locked || control.dataset.locked === 'true';
    $('refresh-photos').disabled = locked;
    if ($('optimize-photos')) $('optimize-photos').disabled = locked || state.preparing || state.describing;
    updateUploadControls();
  }
  function photoImageURL(value) {
    try { const url = new URL(value, location.origin); return url.origin === location.origin && ['https:', 'http:'].includes(url.protocol) ? url.href : ''; }
    catch (_) { return ''; }
  }
  function photoAction(label, action, photo, className, disabled = false) {
    const button = node('button', className, label);
    button.type = 'button';
    button.dataset.photoId = String(photo.id);
    button.dataset.photoAction = action;
    button.dataset.locked = String(disabled);
    button.disabled = state.photoBusy || state.photoRefreshing || disabled;
    return button;
  }
  function editInput(labelText, value, limit, name, id) {
    const fragment = document.createDocumentFragment();
    const label = node('label', '', labelText);
    label.htmlFor = id;
    const input = node('textarea');
    input.id = id; input.name = name; input.maxLength = limit; input.value = value || ''; input.autocomplete = 'off';
    input.rows = 3;
    fragment.append(label, input);
    return fragment;
  }
  function visibleDescription(caption, description) {
    const normalize = (text) => String(text || '').trim().replace(/\s+/g, ' ').toLowerCase();
    return normalize(description) === normalize(caption || defaultCaption) ? '' : String(description || '').trim();
  }
  function renderPhotos() {
    const container = $('photo-list');
    const published = state.photos.filter((photo) => photo.published);
    const coverId = published.length ? String(published[0].id) : null;
    const fragment = document.createDocumentFragment();
    state.photos.forEach((photo, index) => {
      const id = String(photo.id);
      const lastVisible = photo.published && published.length <= 1;
      const isCover = id === coverId;
      const card = node('article', 'photo-card');
      card.dataset.photoId = id;
      const imageWrap = node('div', 'photo-image-wrap');
      const image = node('img');
      const imageURL = photoImageURL(photo.url);
      if (imageURL) image.src = imageURL;
      image.alt = photo.alt || photo.caption || 'Detailed car photo';
      image.loading = 'lazy'; image.decoding = 'async';
      const badges = node('div', 'photo-badges');
      if (isCover) badges.append(node('span', 'photo-badge cover-badge', 'COVER PHOTO'));
      if (!photo.published) badges.append(node('span', 'photo-badge hidden-badge', 'HIDDEN'));
      imageWrap.append(image, badges);
      const body = node('div', 'photo-body');
      const top = node('div', 'photo-topline');
      top.append(node('span', 'photo-position', String(index + 1).padStart(2, '0') + ' / ' + String(state.photos.length).padStart(2, '0')));
      const visible = photoAction('', 'visibility', photo, 'visibility-button', lastVisible);
      visible.setAttribute('aria-pressed', String(Boolean(photo.published)));
      visible.setAttribute('aria-label', (photo.published ? 'Hide ' : 'Show ') + (photo.caption || 'photo'));
      visible.append(icon('eye'), node('span', '', photo.published ? 'Visible' : 'Hidden'));
      if (lastVisible) visible.title = 'Keep at least one photo visible. Upload or show another photo first.';
      top.append(visible);
      body.append(top, node('h4', 'photo-title', photo.caption || defaultCaption));
      const description = visibleDescription(photo.caption, photo.alt);
      if (description) body.append(node('p', 'photo-description', description));
      const details = node('details', 'photo-edit');
      details.open = state.photoExpanded.has(id);
      details.append(node('summary', '', 'Edit caption & description'));
      const form = node('form');
      form.dataset.photoEdit = id;
      const draft = state.photoDrafts.get(id) || photo;
      form.append(node('p', 'photo-text-help', 'Only the caption appears below the photo. Use the vehicle, view and package. Alt text describes the image for screen readers.'));
      form.append(editInput('Website caption', draft.caption, photoTextLimit, 'caption', 'caption-' + index), editInput('Alt text for screen readers', draft.alt, photoTextLimit, 'alt', 'alt-' + index));
      const save = node('button', 'button button-secondary', 'Save photo details');
      save.type = 'submit'; save.disabled = state.photoBusy || state.photoRefreshing;
      form.append(save); details.append(form);
      details.addEventListener('toggle', () => { if (details.open) state.photoExpanded.add(id); else state.photoExpanded.delete(id); });
      body.append(details);
      const actions = node('div', 'photo-actions');
      const order = node('div', 'order-controls');
      const up = photoAction('↑', 'up', photo, 'icon-button', index === 0);
      const down = photoAction('↓', 'down', photo, 'icon-button', index === state.photos.length - 1);
      up.setAttribute('aria-label', 'Move photo ' + (index + 1) + ' earlier');
      down.setAttribute('aria-label', 'Move photo ' + (index + 1) + ' later');
      order.append(up, down);
      const cover = photoAction(isCover ? 'Your cover' : 'Make cover', 'cover', photo, 'cover-button', isCover || !photo.published);
      if (!photo.published) cover.title = 'Make this photo visible before choosing it as the cover.';
      const remove = photoAction('', 'delete', photo, 'remove-button', lastVisible);
      remove.setAttribute('aria-label', 'Remove ' + (photo.caption || 'photo'));
      remove.append(icon('trash'));
      if (lastVisible) remove.title = 'Keep at least one photo visible. Upload or show another photo first.';
      actions.append(order, cover, remove); body.append(actions); card.append(imageWrap, body); fragment.append(card);
    });
    container.replaceChildren(fragment);
    $('photo-count').textContent = `${state.photos.length} of ${maxPhotos()} photos · ${published.length} visible`;
    if ($('photo-cover-summary')) $('photo-cover-summary').textContent = published.length
      ? `Current cover: ${published[0].caption || defaultCaption}. New page loads start here. Already-open pages keep their selected photo when you reorder.`
      : 'There is no published cover yet.';
    if ($('optimize-photos')) {
      const pending = state.photos.filter(photo => !photo.optimized && String(photo.url).startsWith('/media/')).length;
      $('optimize-photos').textContent = pending ? `Optimize ${pending} photo${pending === 1 ? '' : 's'}` : 'Gallery optimized';
      $('optimize-photos').disabled = !pending || state.photoBusy || state.photoRefreshing;
    }
    $('photo-empty').hidden = state.photos.length !== 0;
    updateUploadControls();
  }
  async function loadPhotos(silent = false) {
    if (state.photoRequest) return state.photoRequest;
    state.photoRefreshing = true;
    setPhotoBusy(state.photoBusy);
    state.photoRequest = (async () => {
      if (!silent) $('photo-loading').hidden = false;
      notice('photo-error', '');
      try {
        const data = await api('/api/admin/photos');
        if (!Array.isArray(data.photos)) throw new Error('Couldn’t read your photo list. Please refresh.');
        state.photos = data.photos; state.photosLoaded = true; renderPhotos();
        return true;
      } catch (error) { notice('photo-error', error.message); return false; }
      finally { $('photo-loading').hidden = true; state.photoRequest = null; state.photoRefreshing = false; setPhotoBusy(state.photoBusy); }
    })();
    return state.photoRequest;
  }
  async function mutatePhoto(work, success, focusId) {
    if (state.photoBusy || state.photoRefreshing) return false;
    setPhotoBusy(true); notice('photo-error', '');
    try {
      await work();
      const refreshed = await loadPhotos(true);
      toast(refreshed ? success : 'Saved. Refresh your photo list to see the latest changes.');
      if (focusId) {
        const card = [...$('photo-list').querySelectorAll('.photo-card')].find((item) => item.dataset.photoId === focusId);
        const target = card?.querySelector('summary');
        if (target) target.focus();
      }
      return true;
    } catch (error) { notice('photo-error', error.message); toast(error.message, true); return false; }
    finally { setPhotoBusy(false); }
  }
  async function reorder(photo, action) {
    const ids = state.photos.map((item) => String(item.id));
    const index = ids.indexOf(String(photo.id));
    const target = action === 'cover' ? 0 : index + (action === 'up' ? -1 : 1);
    if (index < 0 || target < 0 || target >= ids.length || index === target) return;
    ids.splice(index, 1); ids.splice(target, 0, String(photo.id));
    await mutatePhoto(() => api('/api/admin/photos/reorder', { method: 'POST', json: { ids } }), action === 'cover' ? 'Cover photo updated. Fresh visitors will see it first.' : 'Gallery order saved.', String(photo.id));
  }
  function renderQueue() {
    // Keep typing and focus stable while other photos finish preparing or describing.
    const active = document.activeElement;
    const editing = active?.closest('#upload-queue') && active.id
      ? { id: active.id, start: active.selectionStart, end: active.selectionEnd } : null;
    $('upload-queue-section').hidden = state.queue.length === 0;
    const ready = readyUploads().length;
    const problems = state.queue.filter((item) => item.status === 'invalid' || item.status === 'failed').length;
    const described = state.queue.filter((item) => item.descriptionStatus === 'done').length;
    $('upload-queue-summary').textContent = `${state.queue.length} selected · ${ready} prepared${described ? ` · ${described} descriptions added` : ''}${problems ? ` · ${problems} need attention` : ''}`;
    const fragment = document.createDocumentFragment();
    for (const item of state.queue) {
      const card = node('article', 'queue-card');
      const preview = node('div', 'queue-image');
      if (item.url) { const image = node('img'); image.src = item.url; image.alt = 'Full preview of ' + item.name; preview.append(image); }
      else preview.append(node('span', '', item.status === 'invalid' ? 'Preview unavailable' : 'Preparing preview…'));
      const body = node('div', 'queue-body');
      const title = node('h4', '', item.name);
      const label = item.status === 'ready' ? 'Ready to upload' : item.status === 'waiting' ? 'Waiting to prepare' : item.status === 'preparing' ? 'Preparing photo…' : item.status === 'uploading' ? 'Uploading…' : item.error || 'Please try again';
      const status = node('p', 'queue-status' + (['invalid', 'failed'].includes(item.status) ? ' is-error' : ''), label);
      body.append(title, status);
      if (item.file) {
        const caption = node('p', 'queue-caption', item.caption || defaultCaption);
        caption.id = 'queue-caption-preview-' + item.id;
        const description = node('p', 'queue-description', visibleDescription(item.caption, item.alt));
        description.id = 'queue-description-preview-' + item.id;
        description.hidden = !description.textContent;
        const descriptionLabel = item.descriptionStatus === 'writing' ? 'Writing the description…'
          : item.descriptionStatus === 'done' ? 'Description filled in automatically'
          : item.descriptionStatus === 'failed' ? item.descriptionError || 'Couldn’t write a description. You can still upload with the standard caption.'
          : descriptionsEnabled() ? 'Waiting for its description…' : 'Standard caption. Editing is optional.';
        const descriptionStatus = node('p', 'queue-description-status' + (item.descriptionStatus === 'failed' ? ' is-error' : ''), descriptionLabel);
        body.append(caption, description, descriptionStatus);
        const details = node('details', 'queue-edit');
        details.open = item.detailsOpen;
        details.append(node('summary', '', 'Edit caption & description'));
        details.append(node('p', 'photo-text-help', 'Only the caption appears below the photo. Use the vehicle, view and package. Alt text describes the image for screen readers.'));
        for (const [field, labelText, limit] of [['caption', 'Website caption', photoTextLimit], ['alt', 'Alt text for screen readers', photoTextLimit]]) {
          const id = 'queue-' + field + '-' + item.id;
          const label = node('label', '', labelText); label.htmlFor = id;
          const input = node('textarea');
          input.id = id; input.name = field; input.rows = 2; input.maxLength = limit;
          input.value = item[field]; input.disabled = state.uploading;
          input.placeholder = field === 'caption' ? 'TRD front · Full Detail' : 'Describe what is visible for screen readers';
          input.addEventListener('input', () => {
            item[field] = input.value;
            item[field + 'Edited'] = true;
            if (field === 'caption') $('queue-caption-preview-' + item.id).textContent = item.caption || defaultCaption;
            const preview = $('queue-description-preview-' + item.id);
            preview.textContent = visibleDescription(item.caption, item.alt);
            preview.hidden = !preview.textContent;
          });
          details.append(label, input);
        }
        details.addEventListener('toggle', () => { item.detailsOpen = details.open; });
        body.append(details);
        if (item.descriptionStatus === 'failed' && state.session?.descriptions?.configured) {
          const retry = node('button', 'text-button queue-retry', 'Retry description');
          retry.type = 'button'; retry.disabled = state.uploading || state.describing || state.preparing;
          retry.addEventListener('click', () => {
            if (state.uploading || state.describing || state.preparing) return;
            item.descriptionStatus = 'pending'; item.descriptionError = ''; item.retryDescription = true;
            writeDescriptions();
          });
          body.append(retry);
        }
      }
      const remove = node('button', 'button button-secondary button-small', 'Remove');
      remove.type = 'button'; remove.disabled = state.uploading; remove.setAttribute('aria-label', 'Remove ' + item.name + ' from the upload queue');
      remove.addEventListener('click', () => {
        if (state.uploading) return;
        if (item.url) URL.revokeObjectURL(item.url);
        state.queue = state.queue.filter((entry) => entry !== item); renderQueue();
      });
      body.append(remove); card.append(preview, body); fragment.append(card);
    }
    $('upload-queue').replaceChildren(fragment);
    if (editing) {
      const input = $(editing.id);
      if (input && !input.disabled) {
        input.focus({ preventScroll: true });
        if (typeof input.setSelectionRange === 'function' && editing.start !== null) input.setSelectionRange(editing.start, editing.end);
      }
    }
    updateUploadControls();
  }
  function clearUpload() {
    if (state.uploading) return;
    for (const item of state.queue) if (item.url) URL.revokeObjectURL(item.url);
    state.queue = []; $('photo-file').value = '';
    message('upload-status', ''); renderQueue();
  }
  function decodePhoto(file) {
    return new Promise((resolve, reject) => {
      const source = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(source); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(source); reject(new Error('This photo couldn’t be opened. For an iPhone HEIC photo, export or share a JPEG copy, then choose it again.')); };
      img.src = source;
    });
  }
  function jpegBlob(canvas, quality) {
    return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Couldn’t prepare this photo. Try a smaller JPEG image.')), 'image/jpeg', quality));
  }
  function uploadImageBlob(canvas, type, quality) {
    return new Promise((resolve, reject) => {
      try {
        canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Couldn’t prepare this photo. Choose a JPEG or WebP copy.')), type, quality);
      } catch (error) { reject(error); }
    });
  }
  async function responsiveVariants(file) {
    const img = await decodePhoto(file), canvas = document.createElement('canvas');
    const source = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())), b => b.toString(16).padStart(2,'0')).join('');
    const form = new FormData(); form.append('source_fingerprint',source);
    let lastEdge = 0;
    try {
      for (const edge of [480,960,1600]) {
        const actual = Math.min(edge,Math.max(img.naturalWidth,img.naturalHeight));
        if (actual === lastEdge) continue;
        lastEdge = actual;
        const scale = actual / Math.max(img.naturalWidth,img.naturalHeight);
        canvas.width = Math.max(1,Math.round(img.naturalWidth*scale));
        canvas.height = Math.max(1,Math.round(img.naturalHeight*scale));
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Your browser could not prepare smaller photo sizes.');
        context.fillStyle = '#ffffff'; context.fillRect(0,0,canvas.width,canvas.height);
        context.drawImage(img,0,0,canvas.width,canvas.height);
        let blob = await uploadImageBlob(canvas,'image/webp',0.8);
        if (blob.type !== 'image/webp') blob = await uploadImageBlob(canvas,'image/jpeg',0.8);
        if (blob.size > 1500000) blob = await uploadImageBlob(canvas,'image/jpeg',0.65);
        if (blob.size > 1500000) throw new Error('This image needs a smaller copy before optimization.');
        form.append('size_'+edge,blob,'photo-'+edge+(blob.type === 'image/webp' ? '.webp' : '.jpg'));
      }
    } finally { canvas.width = 1; canvas.height = 1; }
    return form;
  }
  async function optimizePhoto(photo, file) {
    const form = await responsiveVariants(file);
    return api('/api/admin/photos/'+encodeURIComponent(photo.id)+'/variants',{method:'POST',body:form});
  }
  async function optimizeGallery() {
    if (state.photoBusy || state.preparing || state.describing || state.uploading || state.optimizing) return;
    const pending = state.photos.filter(photo => !photo.optimized && String(photo.url).startsWith('/media/'));
    if (!pending.length) return;
    state.optimizing = true; setPhotoBusy(true);
    let complete = 0, failures = 0, originalBytes = 0, displayBytes = 0, lastError = '';
    try {
      for (const photo of pending) {
        message('optimization-status',`Optimizing photo ${complete+failures+1} of ${pending.length}…`);
        try {
          const controller = new AbortController(), timer = window.setTimeout(() => controller.abort(),30000);
          let file;
          try {
            const response = await fetch(photoImageURL(photo.url),{credentials:'same-origin',cache:'no-store',signal:controller.signal});
            if (!response.ok) throw new Error('The original photo could not load.');
            file = await response.blob();
          } finally { window.clearTimeout(timer); }
          const result = await optimizePhoto(photo,file);
          complete++; originalBytes += result.photo.originalBytes || 0; displayBytes += result.photo.displayBytes || 0;
        } catch (error) {
          failures++; lastError = error.name === 'AbortError' ? 'An original photo took too long to download.' : error.message;
          if (error.status === 401 || error.status === 403 || !navigator.onLine) break;
        }
      }
      if (state.session) await loadPhotos(true);
    } finally {
      state.optimizing = false; setPhotoBusy(false); renderPhotos();
      const format = bytes => (bytes/1024/1024).toFixed(2)+' MB';
      const copy = `${complete} photo${complete === 1 ? '' : 's'} optimized. Largest display copies: ${format(displayBytes)}; originals: ${format(originalBytes)}.${failures ? ` ${failures} did not finish. ${lastError} Select Optimize again to retry only unfinished photos.` : ' Originals, captions and visibility are unchanged.'}`;
      message('optimization-status',copy,failures ? 'error' : 'success');
      toast(copy,failures>0);
    }
  }
  async function optimizedUploadBlob(img, canvas) {
    const byteLimit = Math.min(250000, maxUploadBytes());
    let type = 'image/webp';
    // Keep the entire photo and discard source metadata. Reduce resolution only
    // when a detailed image cannot meet the budget at a useful quality level.
    for (const longEdge of [1600, 1280, 1024, 800]) {
      const scale = Math.min(1, longEdge / Math.max(img.naturalWidth, img.naturalHeight));
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Your browser couldn’t prepare this photo. Try a smaller image.');
      context.fillStyle = '#ffffff'; context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(img, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.82, 0.74, 0.66, 0.58]) {
        let blob;
        try { blob = await uploadImageBlob(canvas, type, quality); }
        catch (error) { if (type !== 'image/webp') throw error; type = 'image/jpeg'; }
        // Browsers without WebP encoding commonly return a PNG instead.
        if (!blob || (type === 'image/webp' && blob.type !== 'image/webp')) {
          type = 'image/jpeg'; blob = await uploadImageBlob(canvas, type, quality);
        }
        if (blob.type !== type) throw new Error('Your browser couldn’t prepare a supported photo. Try a JPEG copy.');
        if (blob.size <= byteLimit) return blob;
      }
    }
    throw new Error('This photo couldn’t be reduced enough for the website. Choose a smaller copy.');
  }
  function readyMessage() {
    if (state.preparing || state.describing || state.uploading) return;
    const ready = readyUploads().length;
    const invalid = state.queue.filter((item) => item.status === 'invalid').length;
    const missing = state.queue.filter((item) => item.descriptionStatus === 'failed').length;
    message('upload-status', state.queue.length
      ? `${ready} photo${ready === 1 ? '' : 's'} ready to upload.${invalid ? ` ${invalid} couldn’t be prepared; see each photo’s message.` : ''}${missing ? ` ${missing} description${missing === 1 ? '' : 's'} unavailable. Those photos can use the standard caption.` : ''}`
      : '', invalid || missing ? 'error' : '');
  }
  async function descriptionImage(item) {
    if (item.descriptionFile) return item.descriptionFile;
    // The prepared photo has no original EXIF. Send a smaller copy for descriptions.
    const img = await decodePhoto(item.file);
    const scale = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    try {
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Couldn’t prepare an automatic description. You can still upload this photo.');
      context.fillStyle = '#ffffff'; context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(img, 0, 0, canvas.width, canvas.height);
      let blob = await jpegBlob(canvas, 0.78);
      if (blob.size > 2 * 1024 * 1024) blob = await jpegBlob(canvas, 0.55);
      if (blob.size > 2 * 1024 * 1024) throw new Error('Couldn’t make a small description preview. You can still upload this photo.');
      item.descriptionFile = new File([blob], 'photo-description.jpg', { type: 'image/jpeg' });
      return item.descriptionFile;
    } finally { canvas.width = 1; canvas.height = 1; }
  }
  async function writeDescriptions() {
    if (state.describing || state.preparing || state.uploading || !state.session?.descriptions?.configured) return;
    const eligible = (entry) => entry.file && entry.descriptionStatus === 'pending' && (descriptionsEnabled() || entry.retryDescription);
    if (!state.queue.some(eligible)) { renderQueue(); return; }
    state.describing = true;
    const total = state.queue.filter(eligible).length;
    let completed = 0;
    try {
      let item;
      while (state.session?.descriptions?.configured && (item = state.queue.find(eligible))) {
        const explicitRetry = item.retryDescription;
        item.retryDescription = false;
        item.descriptionStatus = 'writing'; item.descriptionError = '';
        state.descriptionProgress = `Writing descriptions ${++completed} of ${total}…`;
        message('upload-status', state.descriptionProgress); renderQueue();
        try {
          const image = await descriptionImage(item);
          if (!state.queue.includes(item)) continue;
          // Turning automatic writing off stops any requests not yet sent.
          if (!descriptionsEnabled() && !explicitRetry) { item.descriptionStatus = 'pending'; continue; }
          const form = new FormData();
          form.append('image', image); form.append('draft_id', item.id);
          const result = await api('/api/admin/photos/describe', {
            method: 'POST', body: form,
            timeoutMessage: 'The description took too long. You can retry it or upload with the standard caption.'
          });
          if (!state.queue.includes(item)) continue;
          if (typeof result.caption !== 'string' || !result.caption.trim() || result.caption.length > 160 ||
              typeof result.alt !== 'string' || !result.alt.trim() || result.alt.length > 180) {
            throw new Error('The description wasn’t complete. Retry it or upload with the standard caption.');
          }
          // Never replace wording the owner has started editing, even during a request.
          if (!item.captionEdited) item.caption = result.caption.trim();
          if (!item.altEdited) item.alt = result.alt.trim();
          item.descriptionStatus = 'done'; item.descriptionError = '';
        } catch (error) {
          if (state.queue.includes(item)) { item.descriptionStatus = 'failed'; item.descriptionError = error.message; }
          if ([401, 403, 429, 503].includes(error.status) || !navigator.onLine) {
            for (const queued of state.queue.filter(eligible)) {
              queued.descriptionStatus = 'failed'; queued.retryDescription = false;
              queued.descriptionError = 'Automatic descriptions paused. Retry later or upload with the standard caption.';
            }
            break;
          }
        }
        renderQueue();
      }
    } finally {
      state.describing = false; state.descriptionProgress = ''; renderQueue();
      if (state.queue.some((item) => item.status === 'waiting')) await prepareQueue();
      else readyMessage();
    }
  }
  async function prepareQueue() {
    if (state.preparing || state.describing) return;
    state.preparing = true;
    try {
      let item;
      // Decode only one original at a time to avoid exhausting a phone's memory.
      while ((item = state.queue.find((entry) => entry.status === 'waiting'))) {
        item.status = 'preparing';
        message('upload-status', `Preparing photo ${state.queue.indexOf(item) + 1} of ${state.queue.length}…`);
        renderQueue();
        let canvas;
        try {
          const original = item.original;
          if (!/^image\/(jpeg|jpg|png|webp|heic|heif)$/i.test(original.type) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(original.name)) throw new Error('Choose a JPG, PNG or WebP photo instead.');
          if (original.size > 40 * 1024 * 1024) throw new Error('Choose a copy smaller than 40 MB so your phone can prepare it.');
          const img = await decodePhoto(original);
          if (!state.queue.includes(item)) continue;
          if (!img.naturalWidth || !img.naturalHeight || img.naturalWidth * img.naturalHeight > 64000000) throw new Error('This photo is too large to prepare on your device. Choose a smaller copy.');
          canvas = document.createElement('canvas');
          const blob = await optimizedUploadBlob(img, canvas);
          if (!state.queue.includes(item)) continue;
          const stem = original.name.replace(/\.[^.]+$/, '').replace(/[^a-z0-9_-]/gi, '-').slice(0, 65) || 'bubble-lane-photo';
          item.file = new File([blob], stem + (blob.type === 'image/webp' ? '.webp' : '.jpg'), { type: blob.type });
          item.url = URL.createObjectURL(blob); item.status = 'ready'; item.error = '';
        } catch (error) { if (state.queue.includes(item)) { item.status = 'invalid'; item.error = error.message; } }
        finally { if (canvas) { canvas.width = 1; canvas.height = 1; } item.original = null; }
        renderQueue();
      }
    } finally {
      state.preparing = false; renderQueue();
      await writeDescriptions();
      readyMessage();
    }
  }
  function queueFiles(files) {
    if (state.uploading) return;
    const chosen = Array.from(files || []);
    let added = 0;
    for (const file of chosen) {
      if (state.queue.length >= maxPhotos()) break;
      const key = [file.name, file.size, file.lastModified, file.type].join(':');
      if (state.queue.some((item) => item.key === key)) continue;
      state.queue.push({ id: crypto.randomUUID(), key, name: file.name, original: file, file: null, url: '', status: 'waiting', error: '',
        caption: '', alt: '', captionEdited: false, altEdited: false, detailsOpen: false,
        descriptionFile: null, descriptionStatus: 'pending', descriptionError: '', retryDescription: false }); added++;
    }
    $('photo-file').value = '';
    renderQueue();
    if (added < chosen.length) toast(`Added ${added} photo${added === 1 ? '' : 's'}. A batch can hold up to ${maxPhotos()} photos; duplicate selections are skipped.`);
    return prepareQueue();
  }
  async function uploadPhotos(event) {
    event.preventDefault();
    const pending = readyUploads();
    if (!pending.length) { if (!state.uploading) $('photo-file').click(); return; }
    if (state.uploading || state.preparing || state.describing || state.photoBusy) return;
    state.uploading = true; setPhotoBusy(true);
    let saved = 0; let attempted = 0; let optimizationPending = 0;
    try {
      // Let an earlier gallery read finish before writes; selecting/preparing never waits for it.
      if (state.photoRequest) await state.photoRequest;
      for (const item of pending) {
        attempted++; item.status = 'uploading'; item.error = '';
        state.uploadProgress = `Uploading ${attempted} of ${pending.length}…`;
        message('upload-status', state.uploadProgress); renderQueue();
        const form = new FormData();
        const caption = item.caption.trim() || defaultCaption;
        const alt = item.alt.trim() || caption;
        form.append('image', item.file); form.append('caption', caption); form.append('alt', alt);
        // One stable ID per queued image makes an uncertain network retry safe.
        form.append('upload_id', item.id);
        try {
          const result = await api('/api/admin/photos', { method: 'POST', body: form });
          if (!result.photo?.id) throw new Error('The upload response was incomplete. Retry this photo to confirm it.');
          saved++;
          try { await optimizePhoto(result.photo,item.file); } catch (_) { optimizationPending++; }
          if (item.url) URL.revokeObjectURL(item.url);
          state.queue = state.queue.filter((entry) => entry !== item);
        } catch (error) {
          item.status = 'failed'; item.error = error.message;
          if (error.status === 401 || error.status === 403 || !navigator.onLine) break;
        }
        renderQueue();
      }
      if (state.session) await loadPhotos(true);
    } finally {
      state.uploading = false; state.uploadProgress = ''; setPhotoBusy(false); renderQueue();
      const remaining = readyUploads().length;
      const summary = `${saved} photo${saved === 1 ? '' : 's'} uploaded.${remaining ? ` ${remaining} remain queued. Review any errors, then retry; completed photos won’t be sent again.` : state.queue.length ? ' Remove or replace the photos that could not be prepared.' : ' Your slideshow is up to date.'}${optimizationPending ? ' Smaller photo sizes can be finished with Optimize gallery.' : ''}`;
      message('upload-status', summary, remaining || state.queue.length ? 'error' : 'success');
      toast(summary, saved === 0 && state.queue.length > 0);
    }
  }

  const chicagoDateTime = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const chicagoTime = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', minute: '2-digit' });
  function createdDate(value) { const date = new Date(value); return Number.isNaN(date.getTime()) ? '' : chicagoDateTime.format(date) + ' CT'; }
  function preferredDate(value) {
    if (!value) return 'Flexible date';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return String(value);
    const date = new Date(value + 'T12:00:00');
    return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).format(date);
  }
  function fact(title, value, note) {
    const item = node('div'); const dd = node('dd', '', value || 'Not provided');
    if (note) dd.append(node('small', '', note));
    item.append(node('dt', '', title), dd); return item;
  }
  // Where the request came from. Requests saved before source tracking, and
  // visits that arrived with no source, have none of these fields.
  function sourceFact(booking) {
    const labels = [booking.utmSource, booking.utmMedium, booking.utmCampaign, booking.utmContent]
      .filter((item) => typeof item === 'string' && item);
    const from = typeof booking.referrerHost === 'string' && booking.referrerHost ? booking.referrerHost : '';
    if (labels.length) return fact('Source', labels.join(' / '), from ? 'Sent by ' + from : '');
    if (from) return fact('Source', 'Link from ' + from, '');
    return fact('Source', 'Not recorded', '');
  }
  function contact(value, type) {
    const raw = String(value || '').trim();
    if (!raw) return null;
    const phone = raw.replace(/[^\d+]/g, '');
    const valid = type === 'phone' ? /^\+?\d{7,15}$/.test(phone) : /^[^\s@<>?]+@[^\s@<>?]+\.[^\s@<>?]+$/.test(raw);
    const item = node(valid ? 'a' : 'span', 'contact-link');
    if (valid) item.href = type === 'phone' ? 'tel:' + phone : 'mailto:' + raw;
    item.append(icon(type), node('span', '', type === 'phone' && valid ? 'Call ' + raw : raw)); return item;
  }
  function smsActions(value) {
    const phone = String(value || '').replace(/[^\d+]/g, '');
    if (!/^\+?\d{7,15}$/.test(phone)) return null;
    const group = node('div', 'sms-actions');
    const label = node('label', '', 'Saved reply');
    const select = node('select');
    for (const [title, body] of replies) select.add(new Option(title, body));
    const text = node('a', 'button button-secondary', 'Text');
    const setReply = () => {
      text.href = 'sms:' + phone + (isIOS ? '&body=' : '?body=') + encodeURIComponent(select.value);
    };
    select.addEventListener('change', setReply); setReply();
    label.append(select); group.append(label,text);
    return group;
  }
  function updateWaitClocks() {
    const now = Date.now();
    for (const clock of document.querySelectorAll('[data-wait-since]')) {
      const elapsed = Math.max(0, Math.floor((now - Number(clock.dataset.waitSince)) / 60000));
      clock.textContent = 'Waiting ' + elapsed + ' min';
    }
  }
  function renderBookings() {
    const filter = $('booking-filter').value;
    const shown = state.bookings.filter((booking) => filter === 'all' || booking.status === filter);
    const fragment = document.createDocumentFragment();
    shown.forEach((booking, index) => {
      const id = String(booking.id); const status = statusLabels[booking.status] ? booking.status : 'new';
      const card = node('article', 'booking-card' + (status === 'new' ? ' is-new' : ''));
      card.dataset.bookingId = id;
      const main = node('div', 'booking-card-main');
      const top = node('div', 'booking-card-top'); const person = node('div', 'booking-person');
      person.append(node('h3', '', booking.name || 'Customer'), node('p', 'booking-created', 'Received ' + createdDate(booking.createdAt) + ' · ' + id));
      const received = Date.parse(booking.createdAt);
      const responded = Date.parse(booking.contactedAt);
      if (Number.isFinite(received) && Number.isFinite(responded)) {
        person.append(node('p','reply-clock','First reply after ' + Math.max(0,Math.floor((responded-received)/60000)) + ' min'));
      } else if (status === 'new' && Number.isFinite(received)) {
        const clock = node('p','reply-clock'); clock.dataset.waitSince = String(received); person.append(clock);
      }
      top.append(person, node('span', 'status-chip status-' + status, statusLabels[status])); main.append(top);
      const facts = node('dl', 'booking-facts');
      facts.append(fact('Service', booking.service, [booking.menuEstimate, booking.quoteConfirmation].filter(Boolean).join(' · ')), fact('Requested visit', preferredDate(booking.preferredDate), booking.preferredTime || 'Flexible time'), fact('Vehicle', booking.vehicle, booking.vehicleSize), sourceFact(booking));
      main.append(facts);
      const contacts = node('div', 'booking-contact');
      for (const item of [contact(booking.phone, 'phone'), contact(booking.email, 'mail')]) if (item) contacts.append(item);
      main.append(contacts);
      const sms = smsActions(booking.phone); if (sms) main.append(sms);
      if (status === 'lost' && booking.lostReason) main.append(node('p','lost-note','Lost reason: ' + booking.lostReason));
      if (booking.notes || booking.notificationStatus) {
        const details = node('details', 'booking-details'); details.open = state.bookingExpanded.has(id);
        details.append(node('summary', '', booking.notes ? 'Customer note & notification status' : 'Notification status'));
        if (booking.notes) details.append(node('p', '', booking.notes));
        if (booking.notificationStatus) details.append(node('p', 'delivery-note', 'Owner notifications: ' + booking.notificationStatus));
        const mail = node('a', 'contact-link', 'Find this reference in business Gmail');
        mail.href = 'https://mail.google.com/mail/?authuser=info%40bubblelaneautospa.com#search/' + encodeURIComponent('in:anywhere subject:"' + id + '"');
        mail.target = '_blank'; mail.rel = 'noopener noreferrer'; if (state.session?.owner) details.append(mail);
        if (state.session?.owner && !booking.emailReceiptConfirmed) {
          const confirm = node('button', 'button', 'I verified this alert in the owner inbox');
          confirm.type = 'button';
          confirm.addEventListener('click', async () => {
            confirm.disabled = true;
            try {
              await api('/api/admin/bookings/' + encodeURIComponent(id) + '/email-receipt', {method:'POST', json:{}});
              await loadBookings();
            } catch (error) { confirm.disabled = false; if (error.status === 404) await loadBookings(); notice('booking-error', error.message); }
          });
          details.append(confirm);
        }
        details.addEventListener('toggle', () => { if (details.open) state.bookingExpanded.add(id); else state.bookingExpanded.delete(id); });
        main.append(details);
      }
      const footer = node('div', 'booking-card-footer'); const label = node('label', '', 'Update status');
      const select = node('select'); select.id = 'booking-status-' + index; select.dataset.bookingStatus = id;
      label.htmlFor = select.id;
      for (const [value, text] of Object.entries(statusLabels)) { const option = node('option', '', text); option.value = value; select.append(option); }
      select.value = status; select.disabled = state.bookingBusy.has(id); label.append(select);
      footer.append(label, node('p', 'booking-request-note', status === 'new' ? 'Requested time. Contact the customer to confirm availability.' : 'Status saved in your inbox. Contact the customer about any changes.'));
      card.append(main, footer); fragment.append(card);
    });
    $('booking-list').replaceChildren(fragment);
    updateWaitClocks();
    $('booking-empty').hidden = shown.length > 0;
    $('booking-empty-title').textContent = filter === 'all' ? 'You’re all caught up.' : 'No ' + (filter === 'new' ? 'new requests' : filter + ' bookings') + '.';
    $('booking-empty-copy').textContent = filter === 'all' ? 'New website booking requests will appear here.' : 'Choose another filter to see your other booking requests.';
  }
  async function loadBookings(silent = false) {
    if (!staffTabs[state.session?.role]?.includes('bookings')) return false;
    if (state.bookingRequest) return state.bookingRequest;
    if (silent && (state.bookingBusy.size || lostSelection || state.activeTab !== 'bookings')) return false;
    if (silent && document.activeElement?.closest('#booking-list')) return false;
    state.bookingRequest = (async () => {
      if (!silent) $('booking-loading').hidden = false;
      notice('booking-error', '');
      try {
        const data = await api('/api/admin/bookings');
        const bookings = [];
        let page = data;
        for (;;) {
          if (!Array.isArray(page.bookings)) throw new Error('Couldn’t read your bookings. Please refresh.');
          bookings.push(...page.bookings);
          if (!page.nextCursor) break;
          page = await api('/api/admin/bookings?' + new URLSearchParams(page.nextCursor));
        }
        state.bookings = bookings;
        const fresh = Number.isFinite(Number(data.counts?.new)) ? Number(data.counts.new) : state.bookings.filter((booking) => booking.status === 'new').length;
        $('new-booking-count').textContent = String(fresh); $('booking-badge').textContent = fresh > 99 ? '99+' : String(fresh); $('booking-badge').hidden = fresh < 1;
        $('booking-updated').textContent = 'Updated ' + chicagoTime.format(new Date()) + ' CT';
        document.title = (fresh ? '(' + fresh + ') ' : '') + 'Owner Dashboard | Bubble Lane Auto Spa';
        renderBookings(); return true;
      } catch (error) { notice('booking-error', error.message); return false; }
      finally { $('booking-loading').hidden = true; state.bookingRequest = null; }
    })();
    return state.bookingRequest;
  }
  async function updateBooking(select, lostReason = '') {
    const id = select.dataset.bookingStatus; const booking = state.bookings.find((item) => String(item.id) === id);
    if (!booking || state.bookingBusy.has(id)) return;
    const previous = booking.status; const status = select.value;
    if (!statusLabels[status]) return;
    if (status === 'lost' && !lostReason) {
      lostSelection = select; $('lost-reason').value = ''; $('lost-dialog').showModal(); $('lost-reason').focus(); return;
    }
    select.disabled = true; state.bookingBusy.add(id);
    try {
      if (state.bookingRequest) await state.bookingRequest;
      await api('/api/admin/bookings/' + encodeURIComponent(id), { method: 'PATCH', json: { status, expectedStatus: previous, lostReason } });
      booking.status = status; toast('Booking marked ' + statusLabels[status].toLowerCase() + '.');
      await loadBookings(false);
    } catch (error) { select.value = previous; if (error.status === 409 || error.status === 404) await loadBookings(); notice('booking-error', error.message); toast(error.message, true); }
    finally { state.bookingBusy.delete(id); select.disabled = false; for (const control of $('booking-list').querySelectorAll('[data-booking-status]')) control.disabled = state.bookingBusy.has(control.dataset.bookingStatus); }
  }

  function renderRegistrations(counts = state.session?.notifications?.registrations) {
    const count = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
    const total = count(counts?.total);
    $('registration-summary').textContent = total === null ? 'Saved connections are unavailable. Refresh to check.' :
      total === 0 ? 'No browsers are registered for alerts yet.' : `${total} saved browser registration${total === 1 ? '' : 's'}.`;
    for (const family of ['apple', 'google', 'mozilla', 'microsoft', 'unavailable']) {
      const value = count(counts?.[family]);
      $('registrations-' + family).textContent = value === null ? '—' : String(value);
      const row = $('registrations-' + family + '-row');
      if (row) row.hidden = value === null || value === 0;
    }
    $('apple-registration-note').hidden = count(counts?.apple) !== 0;
  }
  function saveRegistrationCounts(counts) {
    if (state.session?.notifications && counts) state.session.notifications.registrations = counts;
    renderRegistrations();
  }
  async function refreshRegistrations() {
    $('refresh-registrations').disabled = true;
    try {
      const session = await api('/api/admin/session');
      if (!session.owner || !session.csrfToken) throw new Error('Sign in again to check saved connections.');
      state.session = session; state.csrf = session.csrfToken;
      renderRegistrations();
    } catch (error) { $('registration-summary').textContent = error.message; }
    finally { $('refresh-registrations').disabled = false; }
  }
  function pushUI(mode, description) {
    const labels = { enabled: 'Enabled on this device', ready: 'Ready to enable', install: 'Add to Home Screen first', blocked: 'Blocked in device settings', unsupported: 'Not supported here', unavailable: 'Not configured yet', checking: 'Checking device' };
    $('alert-state-badge').textContent = labels[mode] || 'Phone alerts';
    $('alert-state-badge').className = 'status-chip ' + (mode === 'enabled' ? 'status-confirmed' : mode === 'ready' ? 'status-new' : 'status-muted');
    $('alerts-description').textContent = description;
    $('ios-install-guide').hidden = mode !== 'install';
    $('enable-alerts').hidden = mode === 'enabled';
    $('enable-alerts').disabled = mode !== 'ready' || state.alertBusy;
    $('test-alert').hidden = mode !== 'enabled'; $('disable-alerts').hidden = mode !== 'enabled';
    $('test-alert').disabled = state.alertBusy; $('disable-alerts').disabled = state.alertBusy;
  }
  function pushKey(value) {
    const padded = (value + '='.repeat((4 - value.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/');
    return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
  }
  async function getRegistration() {
    if (state.registration) return state.registration;
    const registration = await navigator.serviceWorker.register('/admin/sw.js', { scope: '/admin/' });
    if (!registration.active) {
      const worker = registration.installing || registration.waiting;
      if (!worker) throw new Error('The owner app is still getting ready. Please try again.');
      await new Promise((resolve, reject) => {
        const timer = window.setTimeout(() => { worker.removeEventListener('statechange', changed); reject(new Error('The owner app took too long to start. Refresh and try again.')); }, 20000);
        function changed() {
          if (worker.state === 'activated') { window.clearTimeout(timer); worker.removeEventListener('statechange', changed); resolve(); }
          if (worker.state === 'redundant') { window.clearTimeout(timer); worker.removeEventListener('statechange', changed); reject(new Error('Couldn’t start phone alerts. Please refresh and try again.')); }
        }
        worker.addEventListener('statechange', changed); changed();
      });
    }
    state.registration = registration; return registration;
  }
  async function setupAlerts(syncExisting = true) {
    renderRegistrations();
    const standalone = isStandalone();
    $('installed-note').hidden = !standalone;
    $('install-copy').textContent = standalone ? 'Your owner dashboard is already running as a Home Screen app.' : isIOS ? 'On iPhone, use Safari’s Share menu, then Add to Home Screen. Open the saved app to enable phone alerts.' : 'Use your browser’s Install app or Add to Home Screen option for quick access to bookings and photos.';
    if (!state.session?.notifications?.configured || !state.session?.notifications?.publicKey) { pushUI('unavailable', 'Phone alerts are not configured yet. New requests still appear in your booking inbox.'); return; }
    if (isIOS && !standalone) { pushUI('install', 'On iPhone, alerts work from the owner app saved to your Home Screen. Follow these steps, then enable alerts inside the app.'); return; }
    if (!supportsPush()) { pushUI('unsupported', 'This browser can’t receive web push alerts. Try a current supported browser, or check your booking inbox here.'); return; }
    if (Notification.permission === 'denied') { pushUI('blocked', 'Notifications are blocked for this website. Allow them in your browser or device settings, then reopen this page.'); return; }
    pushUI('checking', 'Checking whether this device is connected…');
    try {
      const registration = await getRegistration();
      const subscription = await registration.pushManager.getSubscription();
      state.subscription = subscription;
      if (subscription && Notification.permission === 'granted') {
        if (syncExisting) {
          const result = await api('/api/admin/push/subscribe', { method: 'POST', json: { subscription: subscription.toJSON() } });
          saveRegistrationCounts(result.registrations);
        }
        state.subscribed = true; pushUI('enabled', 'This browser is registered for booking alerts. Send a test and check this device to confirm receipt.');
      } else { state.subscribed = false; pushUI('ready', 'Tap Enable alerts and allow notifications when your device asks. You can turn them off here at any time.'); }
    } catch (error) { state.subscribed = false; pushUI('ready', 'Tap Enable alerts to connect this device to your booking inbox.'); message('alert-status', error.message, 'error'); }
  }
  async function enableAlerts() {
    if (state.alertBusy || !supportsPush() || (isIOS && !isStandalone())) return;
    state.alertBusy = true; $('enable-alerts').disabled = true; message('alert-status', 'Connecting this device…');
    try {
      // Request permission directly from the owner’s button click, before network work.
      const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
      if (permission !== 'granted') {
        state.subscribed = false;
        pushUI(permission === 'denied' ? 'blocked' : 'ready', permission === 'denied' ? 'Notifications were blocked. Allow them in your device or browser settings, then reopen this page.' : 'No problem. You can enable alerts whenever you’re ready.');
        message('alert-status', 'Your booking inbox still keeps every request.'); return;
      }
      const registration = await getRegistration();
      const subscription = await registration.pushManager.getSubscription() || await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: pushKey(state.session.notifications.publicKey) });
      const result = await api('/api/admin/push/subscribe', { method: 'POST', json: { subscription: subscription.toJSON() } });
      saveRegistrationCounts(result.registrations);
      state.subscription = subscription; state.subscribed = true;
      pushUI('enabled', 'This browser is registered for booking alerts. Send a test and check this device to confirm receipt.');
      message('alert-status', 'Alert registration saved for this browser.', 'success');
    } catch (error) { state.subscribed = false; pushUI('ready', 'The connection wasn’t confirmed. Tap Enable alerts to try again.'); message('alert-status', error.message, 'error'); }
    finally { state.alertBusy = false; $('test-alert').disabled = false; $('disable-alerts').disabled = false; if (!state.subscribed && Notification.permission !== 'denied') $('enable-alerts').disabled = false; }
  }
  async function disableAlerts() {
    if (state.alertBusy) return;
    state.alertBusy = true; $('test-alert').disabled = true; $('disable-alerts').disabled = true;
    message('alert-status', 'Turning off alerts on this device…');
    try {
      const subscription = state.subscription || await (await getRegistration()).pushManager.getSubscription();
      if (subscription) {
        const result = await api('/api/admin/push/unsubscribe', { method: 'POST', json: { endpoint: subscription.endpoint } });
        saveRegistrationCounts(result.registrations);
        await subscription.unsubscribe();
      }
      state.subscription = null; state.subscribed = false;
      pushUI('ready', 'Alerts are off on this device. Your bookings are still available in the inbox.');
      message('alert-status', 'Phone alerts turned off on this device.', 'success');
    } catch (error) { message('alert-status', error.message, 'error'); }
    finally { state.alertBusy = false; $('test-alert').disabled = false; $('disable-alerts').disabled = false; if (!state.subscribed) $('enable-alerts').disabled = false; }
  }
  async function testAlert() {
    if (state.alertBusy) return;
    state.alertBusy = true; $('test-alert').disabled = true; $('disable-alerts').disabled = true;
    message('alert-status', 'Sending a test alert…');
    try {
      const result = await api('/api/admin/push/test', { method: 'POST', json: {} });
      saveRegistrationCounts(result.registrations);
      if (Number(result.sent) === 0) throw new Error(result.message || 'No push provider accepted the test. Try turning alerts off and on again.');
      message('alert-status', result.message || 'Push provider accepted the test. Check the intended device to confirm receipt.', 'success');
    } catch (error) { message('alert-status', error.message, 'error'); }
    finally { state.alertBusy = false; $('test-alert').disabled = false; $('disable-alerts').disabled = false; }
  }

  async function start() {
    $('access-spinner').hidden = false; $('access-retry').hidden = true; $('signin-button').hidden = true;
    $('access-title').textContent = 'Opening your dashboard'; $('access-copy').textContent = 'Checking your owner access…';
    try {
      const session = await api('/api/admin/session');
      if (!Object.hasOwn(staffTabs,session.role) || !session.csrfToken) { showAccess('Staff access required', 'Sign in with a ChatGPT account authorized by the owner.', true); return; }
      state.session = session; state.csrf = session.csrfToken;
      if (session.owner) descriptionSettings();
      $('dashboard-heading').textContent = session.owner ? 'Owner dashboard' : session.role === 'manager' ? 'Manager dashboard' : 'Booth';
      $('access-role').textContent = session.role.charAt(0).toUpperCase() + session.role.slice(1) + ' access';
      if (session.role === 'manager') $('welcome-copy').textContent = 'Update the lane and follow up on customer requests.';
      if (session.role === 'attendant') $('welcome-copy').textContent = 'Keep customers up to date on the lane.';
      $('access-state').hidden = true; $('dashboard').hidden = false;
      switchTab(location.hash.slice(1) || (location.pathname === '/admin/photos' ? 'photos' : 'today'));
      if ('serviceWorker' in navigator && (!session.owner || !session.notifications?.configured || !supportsPush() || (isIOS && !isStandalone()))) {
        getRegistration().catch(() => {});
      }
      if (session.owner) await Promise.allSettled([loadPhotos(), loadBookings(), setupAlerts(), writeDescriptions()]);
      else if (session.role === 'manager') await loadBookings();
    } catch (error) {
      if (error.status !== 401) showAccess('Couldn’t open your dashboard.', error.message, error.status === 403 ? true : false, error.status !== 403);
    }
  }

  for (const tab of document.querySelectorAll('[data-tab]')) tab.addEventListener('click', () => switchTab(tab.dataset.tab));
  document.querySelector('.dashboard-tabs').addEventListener('keydown', (event) => {
    const tabs = [...document.querySelectorAll('[data-tab]:not([hidden])')]; const index = tabs.indexOf(document.activeElement);
    if (index < 0) return;
    let next;
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = tabs.length - 1;
    if (next !== undefined) { event.preventDefault(); switchTab(tabs[next].dataset.tab, true); }
  });
  for (const button of document.querySelectorAll('[data-go-tab]')) button.addEventListener('click', () => switchTab(button.dataset.goTab, true));
  window.addEventListener('hashchange', () => switchTab(location.hash.slice(1)));
  $('access-retry').addEventListener('click', start);
  if ($('optimize-photos')) $('optimize-photos').addEventListener('click', optimizeGallery);
  $('refresh-photos').addEventListener('click', async () => { $('refresh-photos').disabled = true; await loadPhotos(); $('refresh-photos').disabled = false; });
  $('refresh-bookings').addEventListener('click', async () => { $('refresh-bookings').disabled = true; await loadBookings(); $('refresh-bookings').disabled = false; });
  $('booking-filter').addEventListener('change', renderBookings);
  $('booking-list').addEventListener('change', (event) => { if (event.target.matches('[data-booking-status]')) updateBooking(event.target); });
  $('lost-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const reason = $('lost-reason').value.trim();
    if (!reason) { $('lost-reason').setCustomValidity('Enter a reason.'); $('lost-reason').reportValidity(); return; }
    const select = lostSelection; lostSelection = null;
    $('lost-dialog').close();
    if (select) updateBooking(select,reason);
  });
  $('lost-reason').addEventListener('input', () => $('lost-reason').setCustomValidity(''));
  $('lost-cancel').addEventListener('click', () => $('lost-dialog').close());
  $('lost-dialog').addEventListener('close', () => {
    $('lost-reason').setCustomValidity('');
    if (!lostSelection) return;
    const booking = state.bookings.find(item=>item.id === lostSelection.dataset.bookingStatus);
    if (booking) lostSelection.value = booking.status;
    lostSelection.focus(); lostSelection = null;
  });
  $('photo-file').addEventListener('change', (event) => queueFiles(event.target.files));
  $('clear-upload').addEventListener('click', () => clearUpload());
  $('retry-descriptions').addEventListener('click', () => {
    if (state.uploading || state.preparing || state.describing || state.photoBusy || !state.session?.descriptions?.configured) return;
    for (const item of state.queue) {
      if (item.file && item.descriptionStatus === 'failed') {
        item.descriptionStatus = 'pending'; item.descriptionError = ''; item.retryDescription = true;
      }
    }
    writeDescriptions();
  });
  $('empty-upload-button').addEventListener('click', () => $('photo-file').click());
  $('upload-form').addEventListener('submit', uploadPhotos);
  $('choose-more-photos').addEventListener('click', () => $('photo-file').click());
  $('auto-descriptions').addEventListener('change', () => {
    state.autoDescriptions = $('auto-descriptions').checked;
    renderQueue();
    if (state.autoDescriptions) writeDescriptions();
    else if (state.describing) message('upload-status', 'Finishing the current description. The remaining photos will use the standard caption.');
    else readyMessage();
  });
  for (const name of ['dragenter', 'dragover']) $('drop-zone').addEventListener(name, (event) => { event.preventDefault(); if (!state.photoBusy) $('drop-zone').classList.add('drag-active'); });
  for (const name of ['dragleave', 'drop']) $('drop-zone').addEventListener(name, (event) => { event.preventDefault(); $('drop-zone').classList.remove('drag-active'); });
  $('drop-zone').addEventListener('drop', (event) => queueFiles(event.dataTransfer?.files));
  $('photo-list').addEventListener('input', (event) => {
    const form = event.target.closest('form[data-photo-edit]');
    if (form) state.photoDrafts.set(form.dataset.photoEdit, { caption: form.elements.caption.value, alt: form.elements.alt.value });
  });
  $('photo-list').addEventListener('submit', async (event) => {
    const form = event.target.closest('form[data-photo-edit]'); if (!form) return;
    event.preventDefault(); const id = form.dataset.photoEdit;
    const caption = form.elements.caption.value.trim() || defaultCaption; const alt = form.elements.alt.value.trim() || caption;
    await mutatePhoto(async () => { await api('/api/admin/photos/' + encodeURIComponent(id), { method: 'PATCH', json: { caption, alt } }); state.photoDrafts.delete(id); }, 'Photo details saved.', id);
  });
  $('photo-list').addEventListener('click', async (event) => {
    const button = event.target.closest('[data-photo-action]'); if (!button || state.photoBusy || state.photoRefreshing || button.disabled) return;
    const photo = state.photos.find((item) => String(item.id) === button.dataset.photoId); if (!photo) return;
    const action = button.dataset.photoAction;
    if (action === 'visibility') await mutatePhoto(() => api('/api/admin/photos/' + encodeURIComponent(photo.id), { method: 'PATCH', json: { published: !photo.published } }), photo.published ? 'Photo hidden from the slideshow.' : 'Photo is now visible.', String(photo.id));
    else if (action === 'delete') {
      state.deleteId = String(photo.id); $('delete-photo-name').textContent = photo.caption || defaultCaption; message('delete-status', ''); $('delete-dialog').showModal(); $('cancel-delete').focus();
    } else await reorder(photo, action);
  });
  $('cancel-delete').addEventListener('click', () => $('delete-dialog').close());
  $('delete-dialog').addEventListener('close', () => { state.deleteId = null; });
  $('delete-dialog').addEventListener('cancel', (event) => { if (state.photoBusy) event.preventDefault(); });
  $('confirm-delete').addEventListener('click', async () => {
    const id = state.deleteId; if (!id || state.photoBusy) return;
    $('confirm-delete').disabled = true; $('cancel-delete').disabled = true; $('delete-dialog').querySelector('.dialog-close').disabled = true;
    message('delete-status', 'Removing photo…');
    const removed = await mutatePhoto(() => api('/api/admin/photos/' + encodeURIComponent(id), { method: 'DELETE' }), 'Photo removed.');
    if (removed) { state.photoDrafts.delete(id); state.photoExpanded.delete(id); $('delete-dialog').close(); $('photo-library-heading').focus(); }
    else message('delete-status', 'The photo wasn’t removed. Please close this message and check the error above your photos.', 'error');
    $('confirm-delete').disabled = false; $('cancel-delete').disabled = false; $('delete-dialog').querySelector('.dialog-close').disabled = false;
  });
  $('enable-alerts').addEventListener('click', enableAlerts);
  $('refresh-registrations').addEventListener('click', refreshRegistrations);
  $('disable-alerts').addEventListener('click', disableAlerts);
  $('test-alert').addEventListener('click', testAlert);
  window.addEventListener('beforeinstallprompt', (event) => { event.preventDefault(); state.installPrompt = event; if (!isStandalone()) $('install-app').hidden = false; });
  $('install-app').addEventListener('click', async () => {
    if (!state.installPrompt) return;
    const prompt = state.installPrompt; state.installPrompt = null; $('install-app').hidden = true;
    try { await prompt.prompt(); }
    catch (_) { message('alert-status', 'Use your browser’s Install app or Add to Home Screen option to add the owner app.'); }
  });
  window.addEventListener('appinstalled', () => { $('install-app').hidden = true; $('installed-note').textContent = 'Owner app added to your Home Screen'; $('installed-note').hidden = false; });
  function connectionChanged() { $('offline-banner').hidden = navigator.onLine; }
  window.addEventListener('online', () => { connectionChanged(); if (state.session) { loadBookings(true); updateLane(); } });
  window.addEventListener('offline', connectionChanged);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && state.session && navigator.onLine) { loadBookings(true); updateLane(); } });
  window.setInterval(() => { if (!document.hidden && state.activeTab === 'bookings') updateWaitClocks(); }, 15000);
  window.setInterval(() => { if (!document.hidden && state.session && navigator.onLine && !state.bookingBusy.size) { loadBookings(true); updateLane(); } }, 60000);
  connectionChanged();
  start();
})();
