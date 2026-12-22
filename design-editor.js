(() => {
'use strict';
const { COPY_GROUPS, COLOR_FIELDS, SURFACES, IMAGE_FIELDS, IMAGE_TYPES, IMAGE_MAX_BYTES, IMAGE_BATCH_BYTES, cleanDesign } = window.TotiSettings;

const dialog = document.querySelector('#design-editor');
const openButton = document.querySelector('#edit-design');
const imagesButton = document.querySelector('#edit-images');
const closeButton = document.querySelector('#close-design');
const resetButton = document.querySelector('#reset-design');
const mainBanner = document.querySelector('#main-banner');
const prizeImage = document.querySelector('#prize-image');
const defaultPrize = prizeImage.getAttribute('src');
const defaultPrizeAlt = prizeImage.alt;
const puzzleAvatar = document.querySelector('#puzzle .avatar');
const defaultAvatar = puzzleAvatar.getAttribute('src');
const defaultBanner = mainBanner.getAttribute('src');
const mobile = matchMedia('(max-width: 600px)');
const pendingImages = new Map();
let opener = openButton;
let imagesLoading = 0;
const form = document.querySelector('#design-form');
const fields = document.querySelector('#design-fields');
const status = document.querySelector('#design-status');
const saveButton = document.querySelector('#save-design');
const title = document.querySelector('#main-title');
const nodes = new Map(Array.from(document.querySelectorAll('[data-copy]'), node => [node.dataset.copy, node]));
const originalCopy = Object.fromEntries(Array.from(nodes, ([key, node]) => [key, node.textContent]));
let saved = { files: {}, design: cleanDesign({}), editAllowed: false };
let draft;

function el(tag, text, props = {}) {
  const node = Object.assign(document.createElement(tag), props);
  if (text) node.textContent = text;
  return node;
}

function imageUrl(key, design) {
  const pending = design === draft ? pendingImages.get(key) : null;
  if (pending) return pending.url;
  const id = design.images?.[key];
  if (id && saved.files[id]) return saved.files[id];
  return key === 'pageTexture' && !design.hideTexture ? 'assets/page-texture-v2.png' : '';
}


function renderImages(design) {
  const banner = (mobile.matches && imageUrl('bannerMobile', design)) || imageUrl('bannerDesktop', design) || defaultBanner;
  const uploadedPrize = (mobile.matches && imageUrl('prizeMobile', design)) || imageUrl('prizeDesktop', design);
  // Keep the editable text layout available when the owner overrides the offer copy.
  const customOffer = ['weeklyLabel', 'weeklyDiscount', 'weeklyOrder'].some(key => design.copy[key] !== undefined);
  const prize = uploadedPrize || (customOffer ? '' : defaultPrize);
  prizeImage.alt = uploadedPrize ? 'Toti’s weekly reward' : defaultPrizeAlt;
  if (mainBanner.getAttribute('src') !== banner) mainBanner.src = banner;
  if (prize && prizeImage.getAttribute('src') !== prize) prizeImage.src = prize;
  if (!prize) prizeImage.removeAttribute('src');
  prizeImage.hidden = !prize;
  prizeImage.parentElement.classList.toggle('has-design-image', Boolean(prize));
  const avatar = imageUrl('puzzleAvatar', design) || defaultAvatar;
  if (puzzleAvatar.getAttribute('src') !== avatar) puzzleAvatar.src = avatar;
  const texture = imageUrl('pageTexture', design);
  document.documentElement.style.setProperty('--page-texture', texture ? 'url("' + texture + '")' : 'none');
}

function clearPendingImage(key) {
  const pending = pendingImages.get(key);
  if (pending) URL.revokeObjectURL(pending.url);
  pendingImages.delete(key);
}

function clearPendingImages() {
  for (const key of pendingImages.keys()) clearPendingImage(key);
}

function renderDesign(design) {
  renderImages(design);
  for (const [key, node] of nodes) node.textContent = design.copy[key] ?? originalCopy[key];
  title.dir = design.copy.title === undefined ? 'ltr' : 'auto';
  document.title = design.copy.title?.trim().replace(/\.$/, '') ?
    design.copy.title.trim().replace(/\.$/, '') + ' | Gutty' : 'Toti’s Puzzle | Gutty';
  const style = document.documentElement.style;
  for (const [key] of COLOR_FIELDS) {
    style.setProperty('--design-' + key, design.colors[key] ?? '');
  }
  document.querySelector('meta[name="theme-color"]').content =
    design.surfaces.page?.start ?? design.colors.brand ?? '#811A23';
  for (const [key] of SURFACES) {
    const config = design.surfaces[key];
    const color = config?.mode === 'gradient' ?
      'linear-gradient(' + config.angle + 'deg, ' + config.start + ', ' + config.end + ')' : config?.start;
    style.setProperty('--surface-' + key, color ?? '');
  }
}

function section(text, open = false) {
  const details = el('details', '', { className: 'editor-section', open });
  details.append(el('summary', text));
  fields.append(details);
  return details;
}

function textField(key, label) {
  const input = el('input', '', { type: 'text', dir: 'auto', value: draft.copy[key] ?? originalCopy[key], maxLength: 220 });
  input.addEventListener('input', () => {
    if (input.value === originalCopy[key]) delete draft.copy[key];
    else draft.copy[key] = input.value;
    renderDesign(draft);
  });
  const wrap = el('label', '', { className: 'editor-field' });
  wrap.append(el('span', label), input);
  return wrap;
}

function colorField(label, initial, update) {
  const picker = el('input', '', { type: 'color', value: initial });
  picker.setAttribute('aria-label', label + '  color picker');
  const code = el('input', '', {
    type: 'text', dir: 'ltr', value: initial.toUpperCase(), pattern: '#[0-9A-Fa-f]{6}', maxLength: 7, required: true,
  });
  code.setAttribute('aria-label', label + ' hex code');
  const row = el('div', '', { className: 'editor-color' });
  row.append(el('span', label), picker, code);
  picker.addEventListener('input', () => {
    code.value = picker.value.toUpperCase();
    update(code.value);
  });
  code.addEventListener('input', () => {
    if (code.validity.valid) {
      picker.value = code.value;
      update(code.value.toUpperCase());
    }
  });
  return row;
}

function surfaceField(key, label, initial) {
  const previous = draft.surfaces[key];
  const wrap = el('fieldset', '', { className: 'editor-surface' });
  const mode = el('select');
  mode.append(new Option('Brand Default', ''), new Option('Solid Color', 'solid'), new Option('Gradient', 'gradient'));
  mode.value = previous?.mode ?? '';
  mode.setAttribute('aria-label', 'Background type for ' + label);
  const controls = el('div');
  const gradientControls = el('div');
  let start = previous?.start ?? initial;
  let end = previous?.end ?? (initial === '#811A23' ? '#541019' : '#F2DFC5');
  const angle = el('input', '', { type: 'number', min: 0, max: 360, value: previous?.angle ?? 135, required: true });
  function change() {
    controls.hidden = !mode.value;
    gradientControls.hidden = mode.value !== 'gradient';
    for (const input of controls.querySelectorAll('input')) input.disabled = !mode.value;
    for (const input of gradientControls.querySelectorAll('input')) input.disabled = gradientControls.hidden;
    if (!mode.value) delete draft.surfaces[key];
    else if (mode.value === 'solid') draft.surfaces[key] = { mode: 'solid', start };
    else if (angle.validity.valid) draft.surfaces[key] = { mode: 'gradient', start, end, angle: Number(angle.value) };
    renderDesign(draft);
  }
  const angleLabel = el('label', '', { className: 'editor-field' });
  angleLabel.append(el('span', 'Gradient angle in degrees'), angle);
  gradientControls.append(colorField('Second color', end, next => { end = next; change(); }), angleLabel);
  controls.append(colorField('First color', start, next => { start = next; change(); }), gradientControls);
  wrap.append(el('legend', label), mode, controls);
  mode.addEventListener('change', change);
  angle.addEventListener('input', change);
  change();
  return wrap;
}

function imageField(key, label, size) {
  const field = el('fieldset', '', { className: 'editor-image' });
  const preview = el('img', '', { alt: '', hidden: true });
  const input = el('input', '', { type: 'file', accept: IMAGE_TYPES.join(',') });
  input.setAttribute('aria-label', label);
  const clear = el('button', key === 'pageTexture' ? 'Remove Texture' : 'Use Default', {
    type: 'button', className: 'editor-secondary',
  });
  let selection = 0;
  function refresh() {
    const url = imageUrl(key, draft);
    preview.hidden = !url;
    clear.hidden = !url;
    if (url) preview.src = url;
    else preview.removeAttribute('src');
  }
  input.addEventListener('change', async () => {
    const file = input.files[0];
    if (!file) return;
    input.value = '';
    const targetDraft = draft;
    const attempt = ++selection;
    if (!IMAGE_TYPES.includes(file.type) || file.size > IMAGE_MAX_BYTES) {
      status.textContent = 'Choose a JPG, PNG, or WebP image up to 8 MB.';
      return;
    }
    const url = URL.createObjectURL(file);
    const probe = el('img', '', { src: url });
    imagesLoading++;
    try {
      await probe.decode();
    } catch {
      URL.revokeObjectURL(url);
      if (dialog.open && field.isConnected && draft === targetDraft && attempt === selection) {
        status.textContent = 'This image could not be opened. Try another file.';
      }
      return;
    } finally {
      imagesLoading--;
    }
    if (!dialog.open || !field.isConnected || draft !== targetDraft || attempt !== selection || saveButton.disabled) {
      URL.revokeObjectURL(url);
      return;
    }
    const others = Array.from(pendingImages).reduce((sum, [slot, pending]) =>
      slot === key ? sum : sum + pending.file.size, 0);
    if (others + file.size > IMAGE_BATCH_BYTES) {
      URL.revokeObjectURL(url);
      status.textContent = 'Save the selected images first. A single save can include up to 24 MB.';
      return;
    }
    clearPendingImage(key);
    pendingImages.set(key, { file, url });
    refresh();
    renderImages(draft);
    status.textContent = 'Image ready. Save Changes to keep it in this browser.';
  });
  clear.addEventListener('click', () => {
    selection++;
    clearPendingImage(key);
    delete draft.images[key];
    if (key === 'pageTexture') draft.hideTexture = true;
    refresh();
    renderImages(draft);
    status.textContent = 'Preview updated. Save Changes to apply it.';
  });
  field.append(el('legend', label), el('p', 'Suggested size: ' + size), preview, input, clear);
  refresh();
  return field;
}

function buildForm() {
  fields.replaceChildren();
  const showImages = opener === imagesButton;
  const images = section('Images', showImages);
  images.append(el('p', 'JPG, PNG, or WebP, up to 8 MB per image.'), ...IMAGE_FIELDS.map(values => imageField(...values)));
  for (const [i, [label, items]] of COPY_GROUPS.entries()) {
    const visibleItems = items.filter(([key]) => nodes.has(key));
    section(label, !showImages && i === 0).append(...visibleItems.map(([key, name]) => textField(key, name)));
  }
  const colors = section('Brand and Text Colors');
  for (const [key, label, initial] of COLOR_FIELDS) {
    if (key === 'heroText') continue;
    colors.append(colorField(label, draft.colors[key] ?? initial, value => {
      draft.colors[key] = value;
      renderDesign(draft);
    }));
  }
  const backgrounds = section('Backgrounds and Gradients');
  const visibleSurfaces = SURFACES.filter(([key]) => key !== 'banner' && key !== 'bannerText');
  backgrounds.append(...visibleSurfaces.map(values => surfaceField(...values)));
}

// This standalone edition stores editor changes locally. No network requests.
const storageKey = 'gutty-puzzle-design-v15:' + location.pathname;
function storeDesign(value) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('toti-puzzle-local-v15', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('designs');
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Storage blocked'));
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction('designs', value ? 'readwrite' : 'readonly');
      const store = tx.objectStore('designs');
      const operation = value ? store.put(value, storageKey) : store.get(storageKey);
      tx.oncomplete = () => { db.close(); resolve(operation.result); };
      tx.onabort = () => { db.close(); reject(tx.error); };
    };
  });
}

function asDataURL(file) {
  return new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

let useLocalStorage = false;
async function load() {
  let previous;
  try { previous = await storeDesign(); }
  catch {
    useLocalStorage = true;
    try { previous = JSON.parse(localStorage.getItem(storageKey)); } catch {}
  }
  if (previous) {
    try {
      const { hideTexture, ...sections } = previous.design;
      const design = cleanDesign(sections);
      design.hideTexture = Boolean(hideTexture);
      const files = {};
      for (const id of Object.values(design.images)) {
        const url = previous.files[id];
        if (typeof url === 'string' && /^data:image\/(jpeg|webp|png);base64,[a-zA-Z0-9+/=]+$/.test(url)) files[id] = url;
      }
      saved = { design, files };
    } catch { /* Ignore damaged local settings. */ }
  }
  renderDesign(saved.design);
  saved.editAllowed = true;
  openButton.hidden = imagesButton.hidden = document.querySelector('#demo-time-controls').hidden = false;
}


for (const button of [openButton, imagesButton]) {
  button.addEventListener('click', () => {
    if (!saved.editAllowed || (dialog.open && opener === button)) return;
    opener.setAttribute('aria-expanded', 'false');
    opener = button;
    if (!dialog.open) {
      draft = structuredClone(saved.design);
      status.textContent = '';
      dialog.show();
    }
    buildForm();
    opener.setAttribute('aria-expanded', 'true');
    fields.scrollTop = 0;
    fields.querySelector('details[open] summary')?.focus();
  });
}
mobile.addEventListener('change', () => renderImages(dialog.open ? draft : saved.design));
closeButton.addEventListener('click', () => dialog.close());
dialog.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !saveButton.disabled) dialog.close();
});
dialog.addEventListener('close', () => {
  clearPendingImages();
  renderDesign(saved.design);
  opener.setAttribute('aria-expanded', 'false');
  opener.focus();
});
resetButton.addEventListener('click', () => {
  clearPendingImages();
  draft = cleanDesign({});
  buildForm();
  renderDesign(draft);
  status.textContent = 'You’re previewing the default design. Save Changes to apply it.';
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!saved.editAllowed || saveButton.disabled) return;
  if (imagesLoading) {
    status.textContent = 'The image is still loading. Save once the preview is ready.';
    return;
  }
  status.textContent = 'Saving…';
  openButton.disabled = imagesButton.disabled = closeButton.disabled = resetButton.disabled = saveButton.disabled = true;
  fields.inert = true;
  try {
    const { hideTexture, ...sections } = draft;
    const design = cleanDesign(sections);
    design.hideTexture = Boolean(hideTexture);
    const files = {};
    for (const [key, pending] of pendingImages) {
      const id = crypto.randomUUID();
      design.images[key] = id;
      files[id] = await asDataURL(pending.file);
      if (key === 'pageTexture') design.hideTexture = false;
    }
    for (const id of Object.values(design.images)) files[id] ??= saved.files[id];
    const snapshot = { design, files };
    if (useLocalStorage) localStorage.setItem(storageKey, JSON.stringify(snapshot));
    else await storeDesign(snapshot);
    saved = { ...snapshot, editAllowed: true };
    clearPendingImages();
    draft = structuredClone(saved.design);
    renderDesign(draft);
    buildForm();
    status.textContent = 'Changes saved in this browser only.';
  } catch {
    status.textContent = 'Local save failed. Allow browser storage or try a smaller image.';
  } finally {
    fields.inert = false;
    openButton.disabled = imagesButton.disabled = closeButton.disabled = resetButton.disabled = saveButton.disabled = false;
  }
});
void load();

})();
