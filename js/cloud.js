/* OneDrive & SharePoint: sign in with a Microsoft work account, browse, open a PDF,
 * and save it straight back into the same file (Microsoft Graph). Works in Safari on iPad. */
(function () {
  'use strict';
  const PE = (window.PE = window.PE || {});
  const GRAPH = 'https://graph.microsoft.com/v1.0';
  const SCOPES = ['User.Read', 'Files.ReadWrite.All', 'Sites.Read.All'];
  const PENDING = 'pe:cloudPending';
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  /* ---------- configuration (js/config.js for everyone, or this device only) ---------- */
  function config() {
    const shared = (PE.config && PE.config.microsoft) || {};
    let local = {};
    try { local = JSON.parse(localStorage.getItem('pe:msConfig') || '{}'); } catch (e) { /* ignore */ }
    return { clientId: shared.clientId || local.clientId || '', tenant: shared.tenant || local.tenant || 'organizations' };
  }
  const configured = () => !!config().clientId;
  function setLocalConfig(c) {
    try { localStorage.setItem('pe:msConfig', JSON.stringify(c)); } catch (e) { /* ignore */ }
    msal = null;
    loading = null;
  }
  const redirectUri = () => location.origin + location.pathname.replace(/index\.html$/, '');

  /* ---------- sign-in (MSAL, redirect flow: works in home-screen apps on iPad) ---------- */
  let msal = null, loading = null;
  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = res;
      s.onerror = () => rej(new Error('Could not load the Microsoft sign-in library'));
      document.head.append(s);
    });
  }
  function client() {
    if (msal) return Promise.resolve(msal);
    if (!loading) {
      loading = (async () => {
        if (!window.msal) await loadScript('vendor/msal-browser.min.js');
        const c = config();
        const app = new window.msal.PublicClientApplication({
          auth: { clientId: c.clientId, authority: `https://login.microsoftonline.com/${c.tenant}`, redirectUri: redirectUri(), navigateToLoginRequestUrl: false },
          cache: { cacheLocation: 'localStorage' },
        });
        await app.initialize();
        const r = await app.handleRedirectPromise().catch((e) => {
          console.warn('Microsoft sign-in:', e);
          lastError = e;
          return null;
        });
        if (r && r.account) app.setActiveAccount(r.account);
        if (!app.getActiveAccount() && app.getAllAccounts().length) app.setActiveAccount(app.getAllAccounts()[0]);
        msal = app;
        return app;
      })().catch((e) => {
        loading = null;
        throw e;
      });
    }
    return loading;
  }
  let lastError = null;

  function setPending(p) {
    try { localStorage.setItem(PENDING, JSON.stringify({ ...p, t: Date.now() })); } catch (e) { /* ignore */ }
  }
  function takePending() {
    try {
      const p = JSON.parse(localStorage.getItem(PENDING) || 'null');
      localStorage.removeItem(PENDING);
      return p && Date.now() - p.t < 15 * 60 * 1000 ? p : null;
    } catch (e) {
      return null;
    }
  }

  async function account() {
    if (!configured()) return null;
    try {
      return (await client()).getActiveAccount();
    } catch (e) {
      return null;
    }
  }
  async function signIn(pending) {
    const app = await client();
    setPending(pending || { action: 'browse' });
    await app.loginRedirect({ scopes: SCOPES, prompt: 'select_account' });
  }
  async function signOut() {
    const app = await client();
    const acc = app.getActiveAccount();
    if (!acc) return;
    await app.logoutRedirect({ account: acc, postLogoutRedirectUri: redirectUri() });
  }

  /** Access token; when Microsoft needs you to sign in again, goes there and comes back to `pending`. */
  async function getToken(pending, silentOnly) {
    const app = await client();
    const acc = app.getActiveAccount();
    const away = () => Object.assign(new Error('Signing in to Microsoft…'), { code: 'signing-in' });
    const needs = () => Object.assign(new Error('Microsoft sign-in needed'), { code: 'needs-signin' });
    if (!acc) {
      if (silentOnly) throw needs();
      await signIn(pending);
      throw away();
    }
    try {
      return (await app.acquireTokenSilent({ scopes: SCOPES, account: acc })).accessToken;
    } catch (e) {
      if (e instanceof window.msal.InteractionRequiredAuthError || /interaction_required|login_required|consent_required|no_tokens_found/.test(e.errorCode || '')) {
        if (silentOnly) throw needs();
        setPending(pending || { action: 'browse' });
        await app.acquireTokenRedirect({ scopes: SCOPES, account: acc });
        throw away();
      }
      if (!navigator.onLine || /network|post_request_failed|endpoints_resolution|no_network|timed_out/i.test(`${e.errorCode || ''} ${e.message || ''}`)) {
        throw Object.assign(new Error('No internet connection'), { code: 'offline' });
      }
      throw e;
    }
  }

  /** Run once at startup: finish a sign-in that just came back, and say what to do next. */
  async function resume() {
    const returning = /[#?&](code|error)=/.test(location.hash + location.search);
    if (!configured() || (!returning && !localStorage.getItem(PENDING))) return null;
    try {
      await client();
    } catch (e) {
      return null;
    }
    if (lastError) {
      const e = lastError;
      lastError = null;
      return { action: 'error', message: e.errorMessage || e.message || String(e) };
    }
    return takePending();
  }

  /* ---------- Microsoft Graph ---------- */
  const offlineError = () => Object.assign(new Error('No internet connection'), { code: 'offline' });
  /** fetch that reports a lost connection as {code:'offline'} */
  async function net(url, init) {
    if (!navigator.onLine) throw offlineError();
    try {
      return await fetch(url, init);
    } catch (e) {
      throw navigator.onLine ? Object.assign(new Error('Could not reach Microsoft — check the connection'), { code: 'offline' }) : offlineError();
    }
  }
  let pendingForCalls = null; // what to come back to if a call needs a fresh sign-in
  async function graph(path, opts) {
    opts = opts || {};
    if (!navigator.onLine) throw offlineError();
    // never leave for the Microsoft sign-in page while offline: it couldn't load
    const token = await getToken(pendingForCalls, !!opts.silent || !navigator.onLine);
    const { silent, ...init } = opts;
    const res = await net(path.startsWith('http') ? path : GRAPH + path, { ...init, headers: { Authorization: `Bearer ${token}`, ...(opts.headers || {}) } });
    if (!res.ok) {
      let msg = `${res.status}`;
      try {
        const j = await res.json();
        msg = (j.error && j.error.message) || msg;
      } catch (e) { /* not JSON */ }
      throw Object.assign(new Error(msg), { status: res.status });
    }
    return res;
  }
  const getJSON = async (path) => (await graph(path)).json();
  async function getAll(path, max) {
    let url = path, out = [];
    for (let k = 0; url && k < (max || 5); k++) {
      const j = await getJSON(url);
      out = out.concat(j.value || []);
      url = j['@odata.nextLink'];
    }
    return out;
  }

  function norm(it) {
    const r = it.remoteItem || {};
    const pr = r.parentReference || it.parentReference || {};
    const name = it.name || r.name || '';
    return {
      id: r.id || it.id, driveId: pr.driveId, driveType: pr.driveType, parentId: pr.id, name,
      folder: !!(it.folder || r.folder), pdf: /\.pdf$/i.test(name) && !!(it.file || r.file || !it.folder),
      size: it.size || r.size || 0, modified: it.lastModifiedDateTime || r.lastModifiedDateTime,
      by: ((it.lastModifiedBy || r.lastModifiedBy || {}).user || {}).displayName || '',
      cTag: r.cTag || it.cTag, eTag: r.eTag || it.eTag, webUrl: it.webUrl || r.webUrl,
      hash: (((r.file || it.file) || {}).hashes || {}).quickXorHash || '', // what's in it (cTag can change without it)
    };
  }
  const placeOf = (driveType) => (driveType === 'documentLibrary' ? 'SharePoint' : 'OneDrive');

  async function meta(ref, silent) {
    const j = await (await graph(`/drives/${ref.driveId}/items/${ref.id}`, { silent })).json();
    return { ...norm(j), downloadUrl: j['@microsoft.graph.downloadUrl'] };
  }

  /** Download a PDF; returns {bytes, ref}. */
  async function download(item, onProgress, silent) {
    const m = await meta(item, silent);
    const res = m.downloadUrl ? await net(m.downloadUrl) : await graph(`/drives/${m.driveId}/items/${m.id}/content`, { silent });
    if (!res.ok) throw new Error(`Download failed (${res.status})`);
    const total = +res.headers.get('content-length') || m.size || 0;
    let bytes;
    if (res.body && res.body.getReader && total) {
      const reader = res.body.getReader();
      bytes = new Uint8Array(total);
      let got = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (got + value.length > bytes.length) {
          const bigger = new Uint8Array(got + value.length);
          bigger.set(bytes.subarray(0, got));
          bytes = bigger;
        }
        bytes.set(value, got);
        got += value.length;
        if (onProgress) onProgress(got / total);
      }
      bytes = bytes.subarray(0, got);
    } else bytes = new Uint8Array(await res.arrayBuffer());
    const ref = { driveId: m.driveId, id: m.id, parentId: m.parentId, name: m.name, cTag: m.cTag, eTag: m.eTag, hash: m.hash, webUrl: m.webUrl, where: placeOf(m.driveType) };
    return { bytes, ref };
  }

  /** Save bytes into the same file. Throws {code:'conflict'} if someone changed it since `expectCTag`. */
  async function upload(ref, bytes, opts) {
    opts = opts || {};
    const silent = !!opts.silent;
    if (opts.expectCTag) {
      const cur = await meta(ref, silent);
      if (cur.cTag && cur.cTag !== opts.expectCTag) throw Object.assign(new Error('changed'), { code: 'conflict', by: cur.by, when: cur.modified });
    }
    let item = null;
    if (bytes.length <= 60 * 1024 * 1024) {
      item = await (await graph(`/drives/${ref.driveId}/items/${ref.id}/content`, { method: 'PUT', headers: { 'Content-Type': 'application/pdf' }, body: bytes, silent })).json();
      if (opts.onProgress) opts.onProgress(1);
    } else {
      const sess = await (await graph(`/drives/${ref.driveId}/items/${ref.id}/createUploadSession`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item: { '@microsoft.graph.conflictBehavior': 'replace' } }), silent,
      })).json();
      const CHUNK = 32 * 327680; // 10 MiB, a multiple of 320 KiB as Graph requires
      for (let o = 0; o < bytes.length; o += CHUNK) {
        const end = Math.min(bytes.length, o + CHUNK);
        const r = await net(sess.uploadUrl, { method: 'PUT', headers: { 'Content-Range': `bytes ${o}-${end - 1}/${bytes.length}` }, body: bytes.slice(o, end) });
        if (!r.ok) throw new Error(`Upload failed (${r.status})`);
        if (r.status === 200 || r.status === 201) item = await r.json();
        if (opts.onProgress) opts.onProgress(end / bytes.length);
      }
    }
    const n = item ? norm(item) : {};
    return { cTag: n.cTag || null, eTag: n.eTag || null, hash: n.hash || '' };
  }

  /** Save as a new file next to the original (name made unique if taken). */
  async function uploadCopy(ref, name, bytes, silent) {
    const j = await (await graph(`/drives/${ref.driveId}/items/${ref.parentId}:/${encodeURIComponent(name)}:/content?@microsoft.graph.conflictBehavior=rename`, {
      method: 'PUT', headers: { 'Content-Type': 'application/pdf' }, body: bytes, silent,
    })).json();
    const n = norm(j);
    return { ...ref, id: n.id, name: n.name, cTag: n.cTag, eTag: n.eTag, hash: n.hash, sent: undefined, webUrl: n.webUrl };
  }

  /* ---------- file browser ---------- */
  let modal = null, stack = [], resolvePick = null, searchTimer = null;
  const fmtSize = (b) => (b ? (b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1)} MB`) : '');
  const fmtDate = (t) => (t ? new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : '');
  const sortItems = (list) => list.filter((x) => x.folder || x.pdf).sort((a, b) => (b.folder - a.folder) || a.name.localeCompare(b.name));

  const SOURCES = {
    recent: { label: 'Recent', load: async () => (await getAll('/me/drive/recent', 1)).map(norm).filter((x) => x.pdf) },
    mine: { label: 'My files', load: async () => sortItems((await getAll('/me/drive/root/children?$top=200')).map(norm)), driveId: async () => (await getJSON('/me/drive?$select=id')).id },
    shared: { label: 'Shared with me', load: async () => sortItems((await getAll('/me/drive/sharedWithMe', 2)).map(norm)) },
    sites: {
      label: 'SharePoint sites',
      load: async () => (await getAll('/me/followedSites', 2)).map((s) => ({ site: true, id: s.id, name: s.displayName || s.name, webUrl: s.webUrl })),
    },
  };

  function ensureModal() {
    if (modal) return modal;
    modal = document.createElement('div');
    modal.className = 'cloud-modal';
    modal.hidden = true;
    modal.innerHTML = `
      <div class="cloud-box" role="dialog" aria-label="Open from OneDrive or SharePoint">
        <div class="cloud-head"><b>Open from OneDrive &amp; SharePoint</b><span class="muted small cloud-user"></span><button class="mini cloud-close" title="Close" aria-label="Close">×</button></div>
        <div class="cloud-body">
          <nav class="cloud-nav">${Object.entries(SOURCES).map(([k, s]) => `<button data-src="${k}">${s.label}</button>`).join('')}</nav>
          <div class="cloud-main">
            <div class="cloud-tools"><div class="cloud-crumbs"></div><input type="search" class="cloud-search" placeholder="Search all your PDFs…" /></div>
            <div class="cloud-list" tabindex="0"></div>
          </div>
        </div>
        <div class="cloud-foot"><span class="muted small cloud-status"></span><button class="linkish small cloud-signout">Sign out</button></div>
      </div>`;
    document.body.append(modal);
    modal.addEventListener('click', onModalClick);
    $('.cloud-search', modal).addEventListener('input', (e) => {
      clearTimeout(searchTimer);
      const q = e.target.value.trim();
      searchTimer = setTimeout(() => (q.length >= 2 ? showSearch(q) : q ? null : openSource(stack.src || 'recent')), 450);
    });
    return modal;
  }

  function close(result) {
    if (modal) modal.hidden = true;
    if (resolvePick) resolvePick(result || null);
    resolvePick = null;
  }

  async function onModalClick(e) {
    if (e.target === modal || e.target.closest('.cloud-close')) return close(null);
    if (e.target.closest('.cloud-signout')) return signOut();
    const src = e.target.closest('[data-src]');
    if (src) return openSource(src.dataset.src);
    const crumb = e.target.closest('[data-crumb]');
    if (crumb) {
      stack = stack.slice(0, +crumb.dataset.crumb + 1);
      return render(stack[stack.length - 1]);
    }
    const row = e.target.closest('[data-row]');
    if (!row) return;
    const it = row._item;
    if (it.pdf) return close(it);
    if (it.site) return push({ label: it.name, load: async () => (await getAll(`/sites/${it.id}/drives`, 1)).map((d) => ({ drive: true, id: d.id, name: d.name, driveId: d.id })) });
    if (it.drive) return push({ label: it.name, driveId: it.driveId, load: async () => sortItems((await getAll(`/drives/${it.driveId}/root/children?$top=200`)).map(norm)) });
    if (it.folder) return push({ label: it.name, driveId: it.driveId, load: async () => sortItems((await getAll(`/drives/${it.driveId}/items/${it.id}/children?$top=200`)).map(norm)) });
  }

  function openSource(key) {
    stack = [{ label: SOURCES[key].label, load: SOURCES[key].load }];
    stack.src = key;
    $('.cloud-search', modal).value = '';
    modal.querySelectorAll('[data-src]').forEach((b) => b.classList.toggle('active', b.dataset.src === key));
    render(stack[0]);
  }
  function push(level) {
    stack.push(level);
    render(level);
  }

  async function render(level) {
    const list = $('.cloud-list', modal);
    $('.cloud-crumbs', modal).innerHTML = stack.map((l, k) => `<button data-crumb="${k}">${esc(l.label)}</button>`).join('<span>›</span>');
    list.innerHTML = '<p class="muted small cloud-msg">Loading…</p>';
    try {
      const items = await level.load();
      if (stack[stack.length - 1] !== level && level.kind !== 'search') return; // user moved on
      showItems(items, level.kind === 'search' ? 'No PDFs match that search.' : 'No PDFs or folders here.');
    } catch (e) {
      if (e.code === 'signing-in') return;
      list.innerHTML = `<p class="cloud-msg">Couldn't load this list: ${esc(e.message)}</p>`;
    }
  }

  function showItems(items, empty) {
    const list = $('.cloud-list', modal);
    list.innerHTML = '';
    if (!items.length) {
      list.innerHTML = `<p class="muted small cloud-msg">${esc(empty)}</p>`;
      return;
    }
    for (const it of items) {
      const b = document.createElement('button');
      b.className = 'cloud-row';
      b.dataset.row = '1';
      b._item = it;
      const icon = it.pdf ? 'file' : it.site ? 'home' : 'open';
      const sub = it.pdf ? [fmtDate(it.modified), it.by, fmtSize(it.size)].filter(Boolean).join(' · ') : it.site ? 'SharePoint site' : it.drive ? 'Document library' : 'Folder';
      b.innerHTML = `<i data-icon="${icon}"></i><span class="cloud-name">${esc(it.name)}<small>${esc(sub)}</small></span>${it.pdf ? '' : '<span class="cloud-go">›</span>'}`;
      list.append(b);
    }
    if (PE.icons) PE.icons.hydrate(list);
  }

  async function showSearch(q) {
    stack = [{ label: `Search: ${q}`, kind: 'search', load: async () => searchAll(q) }];
    modal.querySelectorAll('[data-src]').forEach((b) => b.classList.remove('active'));
    render(stack[0]);
  }

  /** Search every PDF the account can reach (OneDrive + SharePoint); falls back to My files. */
  async function searchAll(q) {
    try {
      const j = await (await graph('/search/query', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requests: [{ entityTypes: ['driveItem'], query: { queryString: `${q} filetype:pdf` }, from: 0, size: 50 }] }),
      })).json();
      const hits = (((j.value || [])[0] || {}).hitsContainers || []).flatMap((c) => c.hits || []);
      return hits.map((h) => norm(h.resource)).filter((x) => x.pdf);
    } catch (e) {
      if (e.code === 'signing-in') throw e;
      const safe = q.replace(/'/g, "''");
      return (await getAll(`/me/drive/root/search(q='${encodeURIComponent(safe)}')`, 1)).map(norm).filter((x) => x.pdf);
    }
  }

  /** Show the browser; resolves with the chosen PDF item, or null. */
  async function pick() {
    if (!navigator.onLine) throw offlineError();
    ensureModal();
    pendingForCalls = { action: 'browse' };
    const acc = await account();
    if (!acc) {
      await signIn({ action: 'browse' });
      return null;
    }
    $('.cloud-user', modal).textContent = acc.username || acc.name || '';
    modal.hidden = false;
    openSource(stack.src || 'recent');
    return new Promise((res) => (resolvePick = res));
  }

  PE.cloud = {
    configured, config, setLocalConfig, redirectUri, account, signIn, signOut, resume, pick, download, upload, uploadCopy, meta, placeOf,
    set returnTo(p) { pendingForCalls = p; },
    // for automated tests
    _setTokenProvider(fn) { getToken = fn; },
    _setAccountProvider(fn) { account = fn; },
  };
})();
