(function () {
  'use strict';
  const API_BASE = 'https://freakuensidb.vercel.app';

  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, props = {}, ...kids) => {
    const n = document.createElement(tag);
    Object.entries(props).forEach(([k, v]) => {
      if (k === 'class') n.className = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v);
    });
    kids.flat(Infinity).forEach((c) => { if (c != null && c !== false) n.append(c); });
    return n;
  };

  let csrf = '';
  let schema = null;
  let view = null;
  let rows = [];

  /* ---------- API ---------- */
  async function api(method, url, body) {
    const form = typeof FormData !== 'undefined' && body instanceof FormData;
    const res = await fetch(API_BASE + '/api' + url, {
      method,
      credentials: 'same-origin',
      headers: {
        ...(body && !form ? { 'Content-Type': 'application/json' } : {}),
        ...(method !== 'GET' && csrf ? { 'X-CSRF-Token': csrf } : {})
      },
      body: body ? (form ? body : JSON.stringify(body)) : undefined
    });
    if (res.status === 204) return null;
    let data = await res.json().catch(() => ({}));
    // Format seragam { ok, data } / { ok:false, error:{ message, fields } } dari API baru
    const envelope = data && typeof data.ok === 'boolean' && ('data' in data || 'error' in data);
    if (envelope) data = data.ok ? data : { error: data.error?.message, errors: data.error?.fields };
    else if (res.ok) return data;
    if (envelope && res.ok) return data.data;
    if (!res.ok) {
      if (res.status === 401 && !url.startsWith('/auth/login')) showLogin();
      const err = new Error(data.error || 'Terjadi kesalahan');
      err.status = res.status;
      err.errors = data.errors;
      throw err;
    }
    return data;
  }

  let toastTimer;
  function toast(msg, isErr) {
    const t = $('#toast');
    t.textContent = msg;
    t.className = 'show' + (isErr ? ' err' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.className = ''; }, 2600);
  }

  /* ---------- Login / sesi ---------- */
  function showLogin() {
    csrf = '';
    $('#app-view').hidden = true;
    $('#login-view').hidden = false;
    $('#login-form').password.value = '';
  }

  async function startApp(email, token) {
    csrf = token;
    schema = await api('GET', '/admin/schema');
    $('#who').textContent = email;
    $('#login-view').hidden = true;
    $('#app-view').hidden = false;
    buildNav();
    go(Object.keys(schema.resources)[0]);
  }

  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    $('#login-error').textContent = '';
    try {
      const me = await api('POST', '/auth/login', { email: f.email.value, password: f.password.value });
      await startApp(me.email, me.csrf);
    } catch (err) {
      $('#login-error').textContent = err.message;
    }
  });

  $('#logout').addEventListener('click', async () => {
    await api('POST', '/auth/logout').catch(() => {});
    showLogin();
  });

  /* ---------- Navigasi ---------- */
  function buildNav() {
    const nav = $('#nav');
    nav.replaceChildren();
    const items = [
      ...Object.entries(schema.resources).map(([k, r]) => [k, r.label]),
      ['produk', 'Store · Produk'],
      ['pesanan', 'Store · Pesanan'],
      ['profil', 'Profil'],
      ['audit', 'Log aktivitas'],
      ['akun', 'Akun & keamanan']
    ];
    items.forEach(([key, label]) => nav.append(el('button', { type: 'button', 'data-k': key, onclick: () => go(key) }, label)));
  }

  function go(key) {
    view = key;
    document.querySelectorAll('#nav button').forEach((b) => {
      if (b.dataset.k === key) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    const content = $('#content');
    content.replaceChildren();
    $('#add').hidden = true;
    $('#add2').hidden = true;
    if (key === 'produk') return renderProduk();
    if (key === 'pesanan') return renderPesanan();
    if (key === 'profil') return renderProfil();
    if (key === 'audit') return renderAudit();
    if (key === 'akun') return renderAkun();
    $('#title').textContent = schema.resources[key].label;
    $('#add').hidden = false;
    if (key === 'buku') { $('#add2').hidden = false; $('#add2').textContent = '+ Unggah EPUB'; }
    loadList();
  }

  $('#add').addEventListener('click', () => (view === 'produk' ? openProduk(null) : openForm(null)));
  $('#add2').addEventListener('click', () => openEpub(null));

  /* ---------- Daftar ---------- */
  async function loadList() {
    const key = view;
    try {
      rows = await api('GET', '/admin/' + key);
    } catch (err) {
      return toast(err.message, true);
    }
    if (key !== view) return; // pengguna sudah pindah menu
    renderList();
  }

  function renderList() {
    const r = schema.resources[view];
    const content = $('#content');
    content.replaceChildren();
    if (!rows.length) {
      content.append(el('p', { class: 'empty muted' }, 'Belum ada data. Klik "+ Tambah" untuk mulai.'));
      return;
    }
    const head = el('tr', {},
      el('th', {}, 'Judul'),
      r.summaryField ? el('th', {}, labelOf(r, r.summaryField)) : null,
      el('th', {}, 'Status'),
      el('th', {}, 'Tampil'),
      el('th', {}, ''));
    const body = rows.map((row, i) => {
      const toggle = el('input', {
        type: 'checkbox', 'aria-label': 'Tampilkan "' + row[r.titleField] + '" di situs', checked: row.published,
        onchange: async (e) => {
          try {
            await api('PATCH', `/admin/${view}/${row.id}`, { published: e.target.checked });
            row.published = e.target.checked;
            toast(row.published ? 'Ditampilkan di situs' : 'Disembunyikan dari situs');
            renderList();
          } catch (err) { e.target.checked = !e.target.checked; toast(err.message, true); }
        }
      });
      const move = (dir) => async () => {
        const ids = rows.map((x) => x.id);
        const j = i + dir;
        [ids[i], ids[j]] = [ids[j], ids[i]];
        try { await api('POST', `/admin/${view}/reorder`, { ids: ids.map(Number) }); await loadList(); }
        catch (err) { toast(err.message, true); }
      };
      return el('tr', {},
        el('td', { class: 'title-cell' },
          row.mini_id ? el('img', { class: 'thumb', src: API_BASE + '/api/admin/media/' + row.mini_id, alt: '' }) : null,
          row[r.titleField]),
        r.summaryField ? el('td', {}, String(row[r.summaryField] ?? '')) : null,
        el('td', {}, row.epub_key ? el('span', { class: 'badge epub' }, 'EPUB') : '', row.contoh ? el('span', { class: 'badge contoh' }, 'contoh') : '', !row.published ? el('span', { class: 'badge off' }, 'tersembunyi') : ''),
        el('td', {}, toggle),
        el('td', { class: 'actions' },
          r.sortable ? el('button', { class: 'btn small', type: 'button', 'aria-label': 'Naikkan', disabled: i === 0, onclick: move(-1) }, '↑') : null,
          r.sortable ? el('button', { class: 'btn small', type: 'button', 'aria-label': 'Turunkan', disabled: i === rows.length - 1, onclick: move(1) }, '↓') : null,
          view === 'buku' ? el('button', { class: 'btn small', type: 'button', onclick: () => openEpub(row) }, row.epub_key ? 'Ganti EPUB' : 'EPUB') : null,
          view === 'buku' && row.epub_key ? el('button', { class: 'btn small danger', type: 'button', onclick: () => hapusEpub(row) }, 'Hapus EPUB') : null,
          el('button', { class: 'btn small', type: 'button', onclick: () => openForm(row) }, 'Ubah'),
          el('button', { class: 'btn small danger', type: 'button', onclick: () => hapus(row) }, 'Hapus')));
    });
    content.append(el('div', { class: 'table-wrap' }, el('table', {}, el('thead', {}, head), el('tbody', {}, body))));
  }

  const labelOf = (r, name) => (r.fields.find((f) => f.name === name) || {}).label || name;

  async function hapus(row) {
    const r = schema.resources[view];
    if (!confirm(`Hapus "${row[r.titleField]}"? Tindakan ini tidak bisa dibatalkan.`)) return;
    try { await api('DELETE', `/admin/${view}/${row.id}`); toast('Dihapus'); loadList(); }
    catch (err) { toast(err.message, true); }
  }

  /* ---------- Form dinamis ---------- */
  function fieldInput(f, value) {
    const common = { name: f.name, id: 'f-' + f.name };
    switch (f.type) {
      case 'textarea':
        return el('textarea', { ...common, maxlength: f.max || 2000 }, value ?? '');
      case 'select': {
        const s = el('select', common, (f.required ? [] : [el('option', { value: '' }, '—')]),
          f.options.map((o) => el('option', { value: o }, (f.labels && f.labels[o]) || o)));
        s.value = value ?? f.default ?? (f.required ? f.options[0] : '');
        return s;
      }
      case 'bool':
        return el('input', { ...common, type: 'checkbox', checked: value ?? f.default ?? false });
      case 'tags':
        return el('input', { ...common, type: 'text', value: (value || []).join(', ') });
      default: {
        const type = { date: 'date', url: 'url', email: 'email' }[f.type] || 'text';
        const attrs = { ...common, type, value: value ?? '', maxlength: f.type === 'year' ? 4 : f.max };
        if (f.type === 'year') attrs.inputmode = 'numeric';
        if (f.suggestions) attrs.list = 'dl-' + f.name;
        const input = el('input', attrs);
        if (!f.suggestions) return input;
        return [input, el('datalist', { id: 'dl-' + f.name }, f.suggestions.map((s) => el('option', { value: s })))];
      }
    }
  }

  function buildFields(host, fields, data) {
    host.replaceChildren();
    fields.forEach((f) => {
      const input = fieldInput(f, data ? data[f.name] : undefined);
      const err = el('span', { class: 'field-error', 'data-err': f.name });
      const help = f.help ? el('span', { class: 'help' }, f.help) : null;
      if (f.type === 'bool') {
        host.append(el('div', {}, el('label', { class: 'check' }, input, f.label), help, err));
      } else {
        host.append(el('label', {}, f.label + (f.required ? ' *' : ''), input, help, err));
      }
    });
  }

  function readFields(form, fields) {
    const out = {};
    fields.forEach((f) => {
      const input = form.elements[f.name];
      if (f.type === 'bool') out[f.name] = input.checked;
      else if (f.type === 'tags') out[f.name] = input.value.split(',').map((s) => s.trim()).filter(Boolean);
      else out[f.name] = input.value;
    });
    return out;
  }

  function showErrors(scope, err) {
    scope.querySelectorAll('[data-err]').forEach((n) => { n.textContent = ''; });
    if (err.errors) {
      Object.entries(err.errors).forEach(([k, msg]) => {
        const n = scope.querySelector(`[data-err="${k}"]`);
        if (n) n.textContent = msg;
      });
    }
  }

  let editing = null;
  function openForm(row) {
    const r = schema.resources[view];
    editing = row;
    $('#dlg-title').textContent = (row ? 'Ubah ' : 'Tambah ') + r.label.toLowerCase();
    $('#dlg-error').textContent = '';
    buildFields($('#dlg-fields'), r.fields, row);
    if (r.upload) {
      const prev = row && row.mini_id ? el('img', { class: 'preview', src: API_BASE + '/api/admin/media/' + row.mini_id, alt: 'Gambar saat ini' }) : null;
      $('#dlg-fields').prepend(el('label', {}, r.upload.label + (r.upload.wajib && !row ? ' *' : ''),
        prev, el('input', { type: 'file', name: 'gambar', id: 'f-gambar', accept: 'image/jpeg,image/png,image/webp' }),
        el('span', { class: 'help' }, row ? 'Pilih gambar baru hanya kalau ingin menggantinya. Gambar diperkecil otomatis dan disimpan di database.' : 'Gambar diperkecil otomatis dan disimpan di database. Maks. 8 MB.'),
        el('span', { class: 'field-error', 'data-err': 'gambar' })));
    }
    $('#dlg').showModal();
    const first = $('#dlg-fields input, #dlg-fields textarea, #dlg-fields select');
    if (first) first.focus();
  }

  $('#dlg-cancel').addEventListener('click', () => $('#dlg').close());
  $('#dlg-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const r = schema.resources[view];
    let body = readFields(e.target, r.fields);
    if (r.upload) {
      const fd = new FormData();
      Object.entries(body).forEach(([k, v]) => fd.append(k, Array.isArray(v) ? JSON.stringify(v) : String(v)));
      const file = $('#f-gambar').files[0];
      if (file) fd.append('gambar', file);
      body = fd;
    }
    $('#dlg-error').textContent = '';
    try {
      if (editing) await api('PUT', `/admin/${view}/${editing.id}`, body);
      else await api('POST', `/admin/${view}`, body);
      $('#dlg').close();
      toast('Tersimpan');
      loadList();
    } catch (err) {
      showErrors($('#dlg'), err);
      $('#dlg-error').textContent = err.errors ? 'Periksa isian yang ditandai.' : err.message;
    }
  });

  /* ---------- Rupiah & bantuan umum ---------- */
  const rupiah = (n) => 'Rp' + Number(n).toLocaleString('id-ID');
  const pesanGalat = (err) => {
    if (!err.errors) return err.message;
    const bagian = Object.entries(err.errors).map(([k, v]) => `${k}: ${typeof v === 'object' ? Object.values(v).join(', ') : v}`);
    return `Periksa isian: ${bagian.join(' · ')}`;
  };
  const dialogKosong = (id) => { const d = $(id); d.replaceChildren(); return d; };

  /* ---------- Unggah EPUB ---------- */
  function openEpub(row) {
    const r = schema.resources.buku;
    const f = (nama) => r.fields.find((x) => x.name === nama);
    const dlg = dialogKosong('#epub-dlg');
    const kolom = (judul, input, bantu, err) => el('label', {}, judul, input, bantu ? el('span', { class: 'help' }, bantu) : null, el('span', { class: 'field-error', 'data-err': err }));
    const pilihHak = el('select', { name: 'hak_cipta' }, f('hak_cipta').options.filter((o) => o !== 'belum_ditentukan' || !!(row && row.hak_cipta === 'belum_ditentukan'))
      .map((o) => el('option', { value: o }, f('hak_cipta').labels[o])));
    pilihHak.value = row && row.hak_cipta !== 'belum_ditentukan' ? row.hak_cipta : 'domain_publik';
    const status = el('select', { name: 'status' }, f('status').options.map((o) => el('option', { value: o }, o)));
    status.value = row ? row.status : 'Terbit';
    const pesan = el('p', { class: 'form-error', role: 'alert' });
    const kirim = el('button', { class: 'btn primary', type: 'submit' }, 'Unggah');
    const form = el('form', { novalidate: true },
      el('h3', {}, row ? `EPUB untuk "${row[r.titleField]}"` : 'Unggah EPUB baru'),
      el('p', { class: 'muted' }, 'Berkas diperiksa dulu (harus benar-benar EPUB), lalu disimpan ke storage bersama sampulnya. Judul, penulis, tahun, dan sinopsis yang dikosongkan diisi dari metadata EPUB.'),
      el('div', { class: 'stack' },
        kolom('Berkas EPUB *', el('input', { type: 'file', name: 'epub', accept: '.epub,application/epub+zip' }), `Maks. ${Math.round((schema.batas?.epubMb) || 50)} MB.`, 'epub'),
        kolom('Sampul (opsional)', el('input', { type: 'file', name: 'sampul', accept: 'image/jpeg,image/png,image/webp' }), 'Kalau kosong, memakai sampul di dalam EPUB (jika ada).', 'sampul'),
        kolom('Judul', el('input', { name: 'judul', type: 'text', maxlength: 200, value: row ? row.judul : '' }), 'Kosong = dari EPUB', 'judul'),
        kolom('Penulis', el('input', { name: 'penulis', type: 'text', maxlength: 120, value: row ? row.penulis : '' }), null, 'penulis'),
        kolom('Kategori', el('input', { name: 'kategori', type: 'text', maxlength: 60, value: row ? row.kategori : '', list: 'dl-kategori-epub' }), null, 'kategori'),
        el('datalist', { id: 'dl-kategori-epub' }, (f('kategori').suggestions || []).map((x) => el('option', { value: x }))),
        kolom('Status', status, null, 'status'),
        kolom('Tahun', el('input', { name: 'tahun', type: 'text', maxlength: 4, inputmode: 'numeric', value: row ? row.tahun : '' }), null, 'tahun'),
        kolom('Sinopsis', el('textarea', { name: 'ringkas', maxlength: 2000 }, row ? row.ringkas : ''), null, 'ringkas'),
        el('fieldset', { class: 'kotak' }, el('legend', {}, 'Hak cipta (wajib)'),
          el('p', { class: 'muted' }, 'Hanya unggah naskah domain publik, berlisensi terbuka, atau yang kamu punya izinnya.'),
          kolom('Status hak cipta *', pilihHak, null, 'hak_cipta'),
          kolom('Sumber naskah *', el('input', { name: 'sumber', type: 'text', maxlength: 500, value: row ? row.sumber : '', placeholder: 'mis. Arsip Perpustakaan Nasional, tautan sumber, atau keterangan' }), null, 'sumber'),
          kolom('Lisensi / catatan', el('input', { name: 'lisensi', type: 'text', maxlength: 200, value: row ? row.lisensi : '', placeholder: 'mis. Penulis wafat 1950, domain publik' }), null, 'lisensi'))),
      pesan,
      el('div', { class: 'dlg-actions' }, el('button', { class: 'btn', type: 'button', onclick: () => dlg.close() }, 'Batal'), kirim));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      pesan.textContent = '';
      const berkas = form.elements.epub.files[0];
      if (!berkas) { showErrors(dlg, { errors: { epub: 'Pilih berkas EPUB' } }); pesan.textContent = 'Periksa isian yang ditandai.'; return; }
      const fd = new FormData();
      fd.append('epub', berkas);
      if (form.elements.sampul.files[0]) fd.append('sampul', form.elements.sampul.files[0]);
      ['judul', 'penulis', 'kategori', 'status', 'tahun', 'ringkas', 'hak_cipta', 'sumber', 'lisensi'].forEach((k) => fd.append(k, form.elements[k].value));
      if (row) fd.append('id', String(row.id));
      kirim.disabled = true; kirim.textContent = 'Mengunggah…';
      try {
        const hasil = await api('POST', '/admin/upload/epub', fd);
        dlg.close();
        toast(`EPUB tersimpan (${hasil.jumlahKata.toLocaleString('id-ID')} kata)`);
        loadList();
      } catch (err) {
        showErrors(dlg, err);
        pesan.textContent = err.errors ? 'Periksa isian yang ditandai.' : err.message;
      } finally { kirim.disabled = false; kirim.textContent = 'Unggah'; }
    });
    dlg.append(form);
    dlg.showModal();
  }

  async function hapusEpub(row) {
    if (!confirm(`Hapus berkas EPUB dari "${row.judul}"? Buku tetap ada di katalog tapi tidak bisa dibaca lagi.`)) return;
    try { await api('DELETE', `/admin/upload/epub/${row.id}`); toast('EPUB dihapus'); loadList(); } catch (err) { toast(err.message, true); }
  }

  /* ---------- Store: produk ---------- */
  const KATEGORI_PRODUK = { apparel: 'Apparel (kaos, celana, dll)', kopi: 'Kopi (beans)', kaset: 'Kaset (cassette)', vinyl: 'Vinyl records' };
  const SUB_PRODUK = {
    apparel: ['Kaos', 'Celana', 'Jaket', 'Topi', 'Lainnya'],
    kopi: ['Light roast', 'Medium roast', 'Dark roast', 'Green bean'],
    kaset: ['Album', 'EP', 'Single'],
    vinyl: ['LP', 'EP', '7 inci', 'Box set']
  };
  let produk = [];

  async function renderProduk() {
    $('#title').textContent = 'Store · Produk';
    $('#add').hidden = false;
    try { produk = await api('GET', '/admin/produk'); } catch (err) { return toast(err.message, true); }
    const content = $('#content');
    content.replaceChildren();
    if (!produk.length) {
      content.append(el('p', { class: 'empty muted' }, 'Belum ada produk. Selama kosong, halaman Store di landing menampilkan pesan "sedang disiapkan". Klik "+ Tambah" untuk mulai.'));
      return;
    }
    const baris = produk.map((p, i) => {
      const stok = p.varian.reduce((a, v) => a + v.stok, 0);
      const toggle = el('input', {
        type: 'checkbox', checked: p.published, 'aria-label': `Tampilkan "${p.nama}" di Store`,
        onchange: async (e) => {
          try { await api('PATCH', `/admin/produk/${p.id}`, { published: e.target.checked }); toast(e.target.checked ? 'Ditampilkan di Store' : 'Disembunyikan'); renderProduk(); }
          catch (err) { e.target.checked = !e.target.checked; toast(err.message, true); }
        }
      });
      const geser = (arah) => async () => {
        const ids = produk.map((x) => Number(x.id)); const j = i + arah;
        [ids[i], ids[j]] = [ids[j], ids[i]];
        try { await api('POST', '/admin/produk/reorder', { ids }); renderProduk(); } catch (err) { toast(err.message, true); }
      };
      return el('tr', {},
        el('td', { class: 'title-cell' }, p.gambar[0] ? el('img', { class: 'thumb', src: API_BASE + '/api/admin/media/' + p.gambar[0].mini, alt: '' }) : null, p.nama),
        el('td', {}, KATEGORI_PRODUK[p.kategori] || p.kategori, p.subkategori ? ` · ${p.subkategori}` : ''),
        el('td', {}, `${p.varian.length} varian`, el('br'), el('small', { class: 'muted' }, `mulai ${rupiah(Math.min(...p.varian.map((v) => v.harga)))} · stok ${stok}`)),
        el('td', {}, stok === 0 ? el('span', { class: 'badge off' }, 'stok habis') : '', !p.published ? el('span', { class: 'badge off' }, 'tersembunyi') : ''),
        el('td', {}, toggle),
        el('td', { class: 'actions' },
          el('button', { class: 'btn small', type: 'button', 'aria-label': 'Naikkan', disabled: i === 0, onclick: geser(-1) }, '↑'),
          el('button', { class: 'btn small', type: 'button', 'aria-label': 'Turunkan', disabled: i === produk.length - 1, onclick: geser(1) }, '↓'),
          el('button', { class: 'btn small', type: 'button', onclick: () => openProduk(p) }, 'Ubah'),
          el('button', { class: 'btn small danger', type: 'button', onclick: async () => {
            if (!confirm(`Hapus produk "${p.nama}"? Gambar dan variannya ikut terhapus; riwayat pesanan tetap tersimpan.`)) return;
            try { await api('DELETE', `/admin/produk/${p.id}`); toast('Dihapus'); renderProduk(); } catch (err) { toast(err.message, true); }
          } }, 'Hapus')));
    });
    content.append(el('div', { class: 'table-wrap' }, el('table', {},
      el('thead', {}, el('tr', {}, el('th', {}, 'Produk'), el('th', {}, 'Kategori'), el('th', {}, 'Varian & stok'), el('th', {}, 'Status'), el('th', {}, 'Tampil'), el('th', {}, ''))),
      el('tbody', {}, baris))));
  }

  function openProduk(p) {
    const dlg = dialogKosong('#produk-dlg');
    const kolom = (judul, input, bantu, err) => el('label', {}, judul, input, bantu ? el('span', { class: 'help' }, bantu) : null, el('span', { class: 'field-error', 'data-err': err }));
    const kategori = el('select', { name: 'kategori' }, Object.entries(KATEGORI_PRODUK).map(([k, v]) => el('option', { value: k }, v)));
    kategori.value = p ? p.kategori : 'apparel';
    const dl = el('datalist', { id: 'dl-sub-produk' });
    const isiSaran = () => dl.replaceChildren(...(SUB_PRODUK[kategori.value] || []).map((x) => el('option', { value: x })));
    isiSaran();
    kategori.addEventListener('change', isiSaran);
    const published = el('input', { type: 'checkbox', name: 'published', checked: p ? p.published : true });

    // varian
    const wadahVarian = el('div', { class: 'varian-list' });
    const tambahVarian = (v = { nama: '', harga: '', stok: 0, beratGram: '', sku: '' }) => {
      const baris = el('div', { class: 'varian-row', 'data-id': v.id ?? '' },
        el('label', {}, 'Varian', el('input', { type: 'text', 'data-k': 'nama', value: v.nama, placeholder: 'M / 250g / Standar', maxlength: 80 })),
        el('label', {}, 'Harga (Rp)', el('input', { type: 'number', 'data-k': 'harga', value: v.harga, min: 0, step: 1000 })),
        el('label', {}, 'Stok', el('input', { type: 'number', 'data-k': 'stok', value: v.stok, min: 0, step: 1 })),
        el('label', {}, 'Berat (gram)', el('input', { type: 'number', 'data-k': 'beratGram', value: v.beratGram, min: 1, step: 1 })),
        el('label', {}, 'SKU', el('input', { type: 'text', 'data-k': 'sku', value: v.sku || '', maxlength: 60 })),
        el('button', { class: 'btn small danger', type: 'button', 'aria-label': 'Hapus varian', onclick: () => { if (wadahVarian.children.length > 1) baris.remove(); } }, '✕'));
      wadahVarian.append(baris);
    };
    (p && p.varian.length ? p.varian : [undefined]).forEach((v) => tambahVarian(v));

    // gambar yang sudah ada
    const hapusGambar = new Set();
    const gambarAda = el('div', { class: 'img-grid' }, (p ? p.gambar : []).map((g) => {
      const kotak = el('div', { class: 'img-item' }, el('img', { src: API_BASE + '/api/admin/media/' + g.mini, alt: 'Gambar produk' }),
        el('button', { class: 'btn small', type: 'button', onclick: () => {
          if (hapusGambar.has(g.id)) { hapusGambar.delete(g.id); kotak.classList.remove('dihapus'); } else { hapusGambar.add(g.id); kotak.classList.add('dihapus'); }
        } }, 'Hapus'));
      return kotak;
    }));
    const fileBaru = el('input', { type: 'file', name: 'gambar', multiple: true, accept: 'image/jpeg,image/png,image/webp' });

    const pesan = el('p', { class: 'form-error', role: 'alert' });
    const kirim = el('button', { class: 'btn primary', type: 'submit' }, 'Simpan');
    const form = el('form', { novalidate: true },
      el('h3', {}, p ? 'Ubah produk' : 'Tambah produk'),
      el('div', { class: 'stack' },
        kolom('Nama produk *', el('input', { name: 'nama', type: 'text', maxlength: 200, value: p ? p.nama : '' }), null, 'nama'),
        kolom('Kategori *', kategori, null, 'kategori'),
        kolom('Subkategori', el('input', { name: 'subkategori', type: 'text', maxlength: 60, value: p ? p.subkategori : '', list: 'dl-sub-produk' }), 'Mis. Kaos, Celana, Medium roast, Album, LP.', 'subkategori'), dl,
        kolom('Artis / merek', el('input', { name: 'artis_merek', type: 'text', maxlength: 120, value: p ? p.artis_merek : '' }), null, 'artis_merek'),
        kolom('Deskripsi', el('textarea', { name: 'deskripsi', maxlength: 4000 }, p ? p.deskripsi : ''), null, 'deskripsi'),
        el('fieldset', { class: 'kotak' }, el('legend', {}, 'Varian, harga, stok, dan berat *'),
          el('p', { class: 'muted' }, 'Berat dipakai untuk menghitung ongkir otomatis. Satu produk minimal punya satu varian (mis. ukuran kaos, atau berat kopi).'),
          wadahVarian, el('span', { class: 'field-error', 'data-err': 'varian' }),
          el('button', { class: 'btn small', type: 'button', onclick: () => tambahVarian() }, '+ Tambah varian')),
        el('fieldset', { class: 'kotak' }, el('legend', {}, 'Gambar (disimpan di database)'),
          gambarAda, kolom('Tambah gambar', fileBaru, 'JPG/PNG/WebP, maks. 8 gambar per produk dan 8 MB per gambar. Gambar pertama jadi gambar utama.', 'gambar')),
        el('label', { class: 'check' }, published, 'Tampilkan di Store')),
      pesan,
      el('div', { class: 'dlg-actions' }, el('button', { class: 'btn', type: 'button', onclick: () => dlg.close() }, 'Batal'), kirim));

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      pesan.textContent = '';
      const varian = [...wadahVarian.children].map((b) => {
        const v = Object.fromEntries([...b.querySelectorAll('[data-k]')].map((i) => [i.dataset.k, i.value]));
        return { id: b.dataset.id || undefined, nama: v.nama, harga: v.harga === '' ? NaN : Number(v.harga), stok: Number(v.stok || 0), beratGram: v.beratGram === '' ? NaN : Number(v.beratGram), sku: v.sku };
      });
      const fd = new FormData();
      ['nama', 'kategori', 'subkategori', 'artis_merek', 'deskripsi'].forEach((k) => fd.append(k, form.elements[k].value));
      fd.append('published', String(published.checked));
      fd.append('varian', JSON.stringify(varian));
      fd.append('hapus_gambar', JSON.stringify([...hapusGambar]));
      [...fileBaru.files].forEach((f) => fd.append('gambar', f));
      kirim.disabled = true; kirim.textContent = 'Menyimpan…';
      try {
        await api(p ? 'PUT' : 'POST', p ? `/admin/produk/${p.id}` : '/admin/produk', fd);
        dlg.close(); toast('Produk tersimpan'); renderProduk();
      } catch (err) {
        showErrors(dlg, err);
        pesan.textContent = pesanGalat(err);
      } finally { kirim.disabled = false; kirim.textContent = 'Simpan'; }
    });
    dlg.append(form);
    dlg.showModal();
  }

  /* ---------- Store: pesanan ---------- */
  const STATUS_PESANAN = { menunggu_pembayaran: 'Menunggu pembayaran', dibayar: 'Sudah dibayar', diproses: 'Diproses', dikirim: 'Dikirim', selesai: 'Selesai', batal: 'Dibatalkan', kedaluwarsa: 'Kedaluwarsa' };
  let filterPesanan = '';

  async function renderPesanan() {
    $('#title').textContent = 'Store · Pesanan';
    $('#add').hidden = true;
    let daftar;
    try { daftar = await api('GET', '/admin/pesanan' + (filterPesanan ? `?status=${filterPesanan}` : '')); } catch (err) { return toast(err.message, true); }
    const pilih = el('select', { 'aria-label': 'Saring status', onchange: (e) => { filterPesanan = e.target.value; renderPesanan(); } },
      el('option', { value: '' }, 'Semua status'), Object.entries(STATUS_PESANAN).map(([k, v]) => el('option', { value: k }, v)));
    pilih.value = filterPesanan;
    const content = $('#content');
    content.replaceChildren(el('div', { class: 'toolbar' }, pilih,
      el('span', { class: 'muted' }, 'Data pembeli bersifat pribadi: jangan dibagikan dan hapus saat sudah tidak diperlukan.')));
    if (!daftar.length) { content.append(el('p', { class: 'empty muted' }, 'Belum ada pesanan.')); return; }
    content.append(el('div', { class: 'table-wrap' }, el('table', {},
      el('thead', {}, el('tr', {}, el('th', {}, 'Kode'), el('th', {}, 'Pembeli'), el('th', {}, 'Total'), el('th', {}, 'Pengiriman'), el('th', {}, 'Status'), el('th', {}, ''))),
      el('tbody', {}, daftar.map((o) => el('tr', {},
        el('td', { class: 'title-cell' }, o.kode, el('br'), el('small', { class: 'muted' }, new Date(o.dibuat_pada).toLocaleString('id-ID'))),
        el('td', {}, o.nama),
        el('td', {}, rupiah(o.total)),
        el('td', {}, `${o.kurir_nama} ${o.layanan_nama}`, o.resi ? el('br') : null, o.resi ? el('small', { class: 'muted' }, 'Resi ' + o.resi) : null),
        el('td', {}, el('span', { class: `badge st-${o.status}` }, o.statusNama)),
        el('td', { class: 'actions' }, el('button', { class: 'btn small', type: 'button', onclick: () => detailPesanan(o.id) }, 'Detail'))))))));
  }

  async function detailPesanan(id) {
    let o;
    try { o = await api('GET', `/admin/pesanan/${id}`); } catch (err) { return toast(err.message, true); }
    const dlg = dialogKosong('#pesanan-dlg');
    const baris = (k, v) => el('tr', {}, el('th', {}, k), el('td', {}, v));
    const resi = el('input', { type: 'text', placeholder: 'Nomor resi', maxlength: 80, value: o.resi || '' });
    const pesan = el('p', { class: 'form-error', role: 'alert' });
    const ubah = async (status) => {
      pesan.textContent = '';
      if (status === 'batal' && !confirm('Batalkan pesanan ini? Stok dikembalikan. Kalau sudah dibayar, refund dilakukan manual di dasbor Midtrans.')) return;
      try { await api('PATCH', `/admin/pesanan/${o.id}`, { status, resi: resi.value }); dlg.close(); toast('Status diperbarui'); renderPesanan(); }
      catch (err) { pesan.textContent = pesanGalat(err); }
    };
    const aksi = { menunggu_pembayaran: ['batal'], dibayar: ['diproses', 'dikirim', 'batal'], diproses: ['dikirim'], dikirim: ['selesai'] }[o.status] || [];
    dlg.append(el('div', { class: 'stack' },
      el('h3', {}, `Pesanan ${o.kode}`),
      el('p', {}, el('span', { class: `badge st-${o.status}` }, o.statusNama), ' ', new Date(o.dibuat_pada).toLocaleString('id-ID')),
      el('table', { class: 'detail' }, el('tbody', {},
        baris('Penerima', o.nama), baris('Alamat', `${o.alamat}, ${o.kode_pos}`),
        baris('WhatsApp', el('a', { href: `https://wa.me/${o.telepon}`, target: '_blank', rel: 'noreferrer' }, '+' + o.telepon)),
        baris('Email', o.email), o.catatan ? baris('Catatan', o.catatan) : null,
        baris('Pengiriman', `${o.kurir_nama} ${o.layanan_nama}${o.estimasi ? ' (' + o.estimasi + ')' : ''} · ${o.berat_total_gram} g`),
        baris('Pembayaran', o.metode_bayar ? o.metode_bayar : '—'),
        baris('Email bukti', o.email_terkirim_pada ? 'Terkirim ' + new Date(o.email_terkirim_pada).toLocaleString('id-ID') : 'Belum terkirim (periksa pengaturan SMTP)'))),
      el('table', { class: 'detail' }, el('tbody', {},
        o.items.map((i) => el('tr', {}, el('td', {}, `${i.produk_nama} (${i.varian_nama}) × ${i.qty}`), el('td', { class: 'kanan' }, rupiah(i.harga * i.qty)))),
        el('tr', {}, el('td', {}, 'Subtotal'), el('td', { class: 'kanan' }, rupiah(o.subtotal))),
        el('tr', {}, el('td', {}, 'Ongkir'), el('td', { class: 'kanan' }, rupiah(o.ongkir))),
        el('tr', {}, el('td', {}, 'Biaya layanan aplikasi'), el('td', { class: 'kanan' }, rupiah(o.biaya_layanan))),
        el('tr', { class: 'total' }, el('td', {}, 'Total'), el('td', { class: 'kanan' }, rupiah(o.total))))),
      aksi.length ? el('label', {}, 'Nomor resi (wajib saat menandai dikirim)', resi) : null,
      pesan,
      el('div', { class: 'dlg-actions' },
        el('button', { class: 'btn', type: 'button', onclick: () => dlg.close() }, 'Tutup'),
        aksi.map((a) => el('button', { class: `btn ${a === 'batal' ? 'danger' : 'primary'}`, type: 'button', onclick: () => ubah(a) }, { batal: 'Batalkan', diproses: 'Tandai diproses', dikirim: 'Tandai dikirim', selesai: 'Tandai selesai' }[a])))));
    dlg.showModal();
  }

  /* ---------- Profil ---------- */
  async function renderProfil() {
    $('#title').textContent = 'Profil';
    let data;
    try { data = await api('GET', '/admin/profil'); } catch (err) { return toast(err.message, true); }
    const form = el('form', { class: 'stack', novalidate: true });
    const host = el('div', { class: 'stack' });
    const msg = el('p', { class: 'form-error', role: 'alert' });
    buildFields(host, schema.profil.fields, data);
    form.append(host, msg, el('div', {}, el('button', { class: 'btn primary', type: 'submit' }, 'Simpan profil')));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      msg.textContent = '';
      try {
        await api('PUT', '/admin/profil', readFields(form, schema.profil.fields));
        showErrors(form, {});
        toast('Profil tersimpan');
      } catch (err) { showErrors(form, err); msg.textContent = err.errors ? 'Periksa isian yang ditandai.' : err.message; }
    });
    $('#content').replaceChildren(form);
  }

  /* ---------- Log aktivitas ---------- */
  const NAMA_AKSI = {
    login_ok: 'Login berhasil', login_gagal: 'Login gagal', login_terkunci: 'Login saat akun dikunci',
    logout: 'Keluar', logout_semua: 'Keluar dari semua perangkat', ganti_password: 'Ganti password',
    ganti_password_gagal: 'Ganti password gagal', tambah: 'Tambah data', ubah: 'Ubah data',
    hapus: 'Hapus data', urutkan: 'Urutkan ulang', ubah_profil: 'Ubah profil', unggah_epub: 'Unggah EPUB', hapus_epub: 'Hapus EPUB', ubah_pesanan: 'Ubah status pesanan'
  };
  async function renderAudit() {
    $('#title').textContent = 'Log aktivitas';
    let data;
    try { data = await api('GET', '/admin/audit'); } catch (err) { return toast(err.message, true); }
    const head = el('tr', {}, el('th', {}, 'Waktu'), el('th', {}, 'Aksi'), el('th', {}, 'Akun'), el('th', {}, 'Target'), el('th', {}, 'IP'));
    const body = data.map((r) => el('tr', {},
      el('td', {}, new Date(r.at).toLocaleString('id-ID')),
      el('td', { class: 'title-cell' }, NAMA_AKSI[r.action] || r.action),
      el('td', {}, r.email || '—'),
      el('td', {}, r.target || ''),
      el('td', {}, r.ip || '')));
    $('#content').replaceChildren(
      el('p', { class: 'muted' }, '200 aktivitas terakhir. Kalau ada "Login gagal" atau IP yang tidak kamu kenal, segera ganti password.'),
      el('div', { class: 'table-wrap' }, el('table', {}, el('thead', {}, head), el('tbody', {}, body))));
  }

  /* ---------- Akun ---------- */
  function renderAkun() {
    $('#title').textContent = 'Akun & keamanan';
    const msg = el('p', { class: 'form-error', role: 'alert' });
    const form = el('form', { class: 'stack', autocomplete: 'off' },
      el('label', {}, 'Password lama', el('input', { name: 'lama', type: 'password', autocomplete: 'current-password', required: true })),
      el('label', {}, 'Password baru (12–72 karakter, jangan pakai kata umum)', el('input', { name: 'baru', type: 'password', autocomplete: 'new-password', minlength: 12, required: true })),
      el('label', {}, 'Ulangi password baru', el('input', { name: 'ulang', type: 'password', autocomplete: 'new-password', required: true })),
      msg,
      el('div', {}, el('button', { class: 'btn primary', type: 'submit' }, 'Ganti password')),
      el('hr'),
      el('p', { class: 'muted' }, 'Mengganti password otomatis mengeluarkan perangkat lain. Kamu juga bisa keluar dari semua perangkat, termasuk yang ini, kapan saja.'),
      el('div', {}, el('button', {
        class: 'btn danger', type: 'button',
        onclick: async () => {
          if (!confirm('Keluar dari semua perangkat?')) return;
          try { await api('POST', '/auth/logout-all'); } catch (err) { return toast(err.message, true); }
          showLogin();
        }
      }, 'Keluar dari semua perangkat')));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      msg.textContent = '';
      if (form.baru.value !== form.ulang.value) { msg.textContent = 'Password baru dan ulangannya tidak sama'; return; }
      try {
        await api('POST', '/auth/password', { lama: form.lama.value, baru: form.baru.value });
        form.reset();
        toast('Password diganti');
      } catch (err) { msg.textContent = err.message; }
    });
    $('#content').replaceChildren(form);
  }

  /* ---------- Mulai ---------- */
  (async function init() {
    try {
      const me = await api('GET', '/auth/me');
      await startApp(me.email, me.csrf);
    } catch {
      showLogin();
    }
  })();
})();
