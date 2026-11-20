(() => {
  const state = { atms: [], csrfToken: '', session: null, map: null, markers: new Map(), selectedAtm: null, location: null, meta: { total: 0, allTotal: 0, page: 1, limit: 100 }, loading: false, reportFreshnessMinutes: 60 };
  const $ = (selector) => document.querySelector(selector);
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const formatDate = (value, withTime = true) => { if (!value) return 'Sem hora registada'; const date = new Date(value); if (Number.isNaN(date.getTime())) return 'Sem hora registada'; return new Intl.DateTimeFormat('pt-AO', withTime ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' }).format(date); };
  const operationalLabels = { operational: 'Operacional', not_operational: 'Fora de serviço', unknown: 'Sem informação' };
  const cashLabels = { available: 'Numerário indicado', low: 'Pouco numerário', empty: 'Sem numerário', unknown: 'Sem informação' };
  const sourceLabels = { osm: 'Localização cartográfica · OpenStreetMap', official: 'Fonte oficial', licensed_partner: 'Fonte autorizada', field_verified: 'Verificado no terreno' };
  const api = async (url, options = {}) => {
    const response = await fetch(url, { credentials: 'same-origin', ...options, headers: { ...(options.body ? { 'content-type': 'application/json' } : {}), ...(options.headers || {}) } });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) { const error = new Error(payload.message || 'Não foi possível concluir o pedido.'); error.status = response.status; throw error; }
    return payload;
  };
  const showToast = (message) => { const toast = $('#toast'); toast.textContent = message; toast.classList.add('visible'); window.setTimeout(() => toast.classList.remove('visible'), 4300); };
  const modalFocusReturn = new WeakMap();
  const focusableSelector = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  const focusableIn = (modal) => Array.from(modal.querySelectorAll(focusableSelector)).filter((element) => element.getClientRects().length > 0);
  const openModal = (id) => {
    const modal = $(id);
    modalFocusReturn.set(modal, document.activeElement);
    modal.classList.remove('hidden');
    (focusableIn(modal)[0] || modal.querySelector('[role="dialog"]'))?.focus();
  };
  const closeModal = (id) => {
    const modal = $(id);
    modal.classList.add('hidden');
    const previous = modalFocusReturn.get(modal);
    if (previous?.isConnected && !previous.closest('.hidden')) previous.focus();
  };
  function trapModalFocus(event) {
    const modal = document.querySelector('.modal-backdrop:not(.hidden)');
    if (!modal) return;
    if (event.key === 'Escape') { event.preventDefault(); closeModal(`#${modal.id}`); return; }
    if (event.key !== 'Tab') return;
    const items = focusableIn(modal);
    if (!items.length) { event.preventDefault(); return; }
    const first = items[0]; const last = items[items.length - 1];
    if (event.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && (document.activeElement === last || !modal.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
  }
  const setStatus = (selector, text, success = false) => { const element = $(selector); element.textContent = text; element.classList.toggle('success', success); };
  const selectedAtm = () => state.atms.find((atm) => atm.id === state.selectedAtm?.id) || state.selectedAtm;
  const queryParams = (page = 1) => {
    const params = new URLSearchParams();
    const q = $('#searchInput').value.trim();
    const bank = $('#bankFilter').value;
    const operational = $('#operationalFilter').value;
    const cash = $('#cashFilter').value;
    if (q) params.set('q', q);
    if (bank) params.set('bank', bank);
    if (operational) params.set('operational', operational);
    if (cash) params.set('cash', cash);
    if (state.location) { params.set('lat', state.location.latitude); params.set('lon', state.location.longitude); }
    params.set('page', String(page)); params.set('limit', '100');
    return params;
  };
  function initMap() {
    const shell = $('#mapShell');
    if (!window.L) {
      const leafletScript = $('#leafletLibrary');
      if (!leafletScript) { shell.classList.add('hidden'); return; }
      leafletScript.addEventListener('load', initMap, { once: true });
      leafletScript.addEventListener('error', () => shell.classList.add('hidden'), { once: true });
      return;
    }
    if (state.map) return;
    try {
      state.map = L.map('map', { scrollWheelZoom: false }).setView([-12.5, 18.5], 5);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>' }).addTo(state.map);
      $('#mapStatus').hidden = true;
      renderMap();
    } catch { shell.classList.add('hidden'); state.map = null; }
  }
  function markerIcon() {
    return L.divIcon({ className: 'custom-map-marker', html: '<span style="display:grid;place-items:center;width:28px;height:28px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#2056a6;border:3px solid #fff;box-shadow:0 3px 9px rgba(18,37,58,.3)"><i class="fa-solid fa-building-columns" style="transform:rotate(45deg);color:#fff;font-size:9px"></i></span>', iconSize: [28, 28], iconAnchor: [14, 28] });
  }
  function renderMap() {
    if (!state.map) return;
    state.markers.forEach((marker) => marker.remove()); state.markers.clear();
    const bounds = [];
    state.atms.forEach((atm) => {
      if (!Number.isFinite(Number(atm.latitude)) || !Number.isFinite(Number(atm.longitude))) return;
      const marker = L.marker([atm.latitude, atm.longitude], { icon: markerIcon() }).addTo(state.map).bindPopup(`<strong>${escapeHtml(atm.terminal_name)}</strong><br>${escapeHtml(atm.bank_name || 'Banco não indicado')}<br>${escapeHtml([atm.neighborhood, atm.municipality, atm.province].filter(Boolean).join(', ') || atm.address || 'Morada não indicada')}`);
      marker.on('click', () => openDetail(atm)); state.markers.set(atm.id, marker); bounds.push([atm.latitude, atm.longitude]);
    });
    if (bounds.length > 1) state.map.fitBounds(bounds, { padding: [24, 24], maxZoom: 15 });
    else if (bounds.length === 1) state.map.setView(bounds[0], 15);
    else if (state.location) state.map.setView([state.location.latitude, state.location.longitude], 13);
    else state.map.setView([-12.5, 18.5], 5);
  }
  function freshnessLabel(official, domain) {
    const status = official?.[domain];
    if (status?.conflict) return `Fontes de estado divergentes · ${status.sources?.map((source) => source.name).filter(Boolean).join(', ') || 'mais de uma fonte'}`;
    if (!status || status.status === 'unknown') {
      if (status?.lastRecordedStatus && status.lastRecordedStatus !== 'unknown') return `Informação antiga · última observação ${formatDate(status.observedAt)}`;
      return 'Sem informação disponível';
    }
    if (!status.fresh) return `Informação antiga · última indicação: ${(domain === 'cash' ? cashLabels : operationalLabels)[status.lastRecordedStatus] || 'estado registado'} · ${formatDate(status.observedAt)}`;
    return `${(domain === 'cash' ? cashLabels : operationalLabels)[status.status] || 'Sem informação'} · ${formatDate(status.observedAt)}`;
  }
  function communityLabel(summary, domain) {
    if (!summary) return '';
    if (summary.divergent) return `Relatos divergentes · ${summary.count} relatos recentes`;
    const value = domain === 'cash' ? cashLabels[summary.status] : operationalLabels[summary.status];
    const label = summary.validation === 'some_reviewed' ? 'Relato revisto — não oficial' : 'Relato recente — não confirmado';
    return `${label}${value ? `: ${value.toLowerCase()}` : ''} · ${formatDate(summary.latestAt)}`;
  }
  function domainState(official, community, domain) {
    const officialLabel = freshnessLabel(official, domain);
    const statusSource = official?.[domain]?.sourceType || official?.sourceType;
    const statusSourceName = official?.[domain]?.sourceName || official?.sourceName;
    const officialFresh = Boolean(official?.[domain]?.fresh && official?.[domain]?.status !== 'unknown' && ['official', 'licensed_partner', 'field_verified'].includes(statusSource));
    const className = officialFresh && official[domain].status === (domain === 'cash' ? 'available' : 'operational') ? 'ok' : officialFresh && official[domain].status === (domain === 'cash' ? 'empty' : 'not_operational') ? 'alert' : 'warn';
    const report = community?.[domain];
    const reportLabel = communityLabel(report, domain);
    return `<div class="state-mini"><span>${domain === 'cash' ? 'Numerário' : 'Funcionamento'}</span><strong class="status-pill ${className}">${escapeHtml(officialFresh ? (domain === 'cash' ? cashLabels[official[domain].status] : operationalLabels[official[domain].status]) : officialLabel)}</strong><small>${escapeHtml(officialFresh ? `${statusSourceName || sourceLabels[statusSource] || 'Fonte'} · ${formatDate(official[domain].observedAt)}` : (sourceLabels[statusSource] || statusSourceName || 'Fonte não indicada'))}</small>${reportLabel ? `<small>${escapeHtml(reportLabel)}</small>` : ''}</div>`;
  }
  function confirmationLabel(atm) {
    const bank = String(atm.bank_name || '').trim().toLocaleLowerCase('pt-AO');
    const status = atm.official?.operational;
    if (status?.sourceType === 'official' && bank && bank === String(status.sourceName || '').trim().toLocaleLowerCase('pt-AO') && status?.fresh && status.status !== 'unknown') return 'Banco confirmou';
    if (status?.conflict) return 'Fontes divergentes';
    if (status?.fresh && status.status !== 'unknown') return 'Estado oficial recente';
    return 'Estado informativo';
  }
  function locationLabel(atm) { return [atm.address, atm.neighborhood, atm.municipality, atm.province].filter(Boolean).join(', ') || 'Morada/localidade não indicada'; }
  function renderPoints() {
    const list = $('#pointsList');
    $('#resultsCount').textContent = `${state.meta.total || 0} ${(state.meta.total || 0) === 1 ? 'caixa encontrada' : 'caixas encontradas'}`;
    const isEmpty = !state.atms.length;
    $('#emptyState').hidden = !isEmpty;
    $('#emptyTitle').textContent = state.meta.allTotal === 0 ? 'Ainda não há caixas com dados verificáveis.' : 'Não há resultados para esta pesquisa.';
    $('#emptyMessage').textContent = state.meta.allTotal === 0 ? 'Consulta a fonte oficial do BNA. Não apresentamos caixas ou estados inventados.' : 'Experimenta alterar o município, bairro, banco ou filtros.';
    if (isEmpty) list.innerHTML = '';
    else list.innerHTML = state.atms.map((atm) => {
      const place = locationLabel(atm);
      const distance = Number.isFinite(atm.distanceKm) ? `<div class="point-distance">${atm.distanceKm < 10 ? atm.distanceKm.toFixed(1) : Math.round(atm.distanceKm)} km de ti</div>` : '';
      return `<article class="point-card" data-atm-id="${escapeHtml(atm.id)}" tabindex="0" aria-label="Ver detalhe: ${escapeHtml(atm.terminal_name)}"><div class="point-top"><div><div class="bank-name">${escapeHtml(atm.bank_name || 'Banco não indicado')}</div><h3>${escapeHtml(atm.terminal_name)}</h3><div class="point-location"><i class="fa-solid fa-location-dot" aria-hidden="true"></i> ${escapeHtml(place)}</div>${distance}</div><span class="status-pill warn">${escapeHtml(confirmationLabel(atm))}</span></div><div class="state-pair">${domainState(atm.official, atm.community, 'operational')}${domainState(atm.official, atm.community, 'cash')}</div><div class="point-meta"><span class="source-pill"><i class="fa-solid fa-database" aria-hidden="true"></i> ${escapeHtml(sourceLabels[atm.official?.sourceType] || atm.official?.sourceName || 'Fonte não indicada')}</span><span class="point-link">Detalhe e direcções <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></span></div></article>`;
    }).join('');
    list.querySelectorAll('.point-card').forEach((card) => {
      const open = () => openDetail(state.atms.find((atm) => atm.id === card.dataset.atmId));
      card.addEventListener('click', open); card.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); } });
    });
    let loadMore = $('#loadMoreButton');
    if (!loadMore) { loadMore = document.createElement('button'); loadMore.id = 'loadMoreButton'; loadMore.className = 'btn btn-outline full-width'; loadMore.type = 'button'; loadMore.textContent = 'Carregar mais caixas'; $('#pointsList').after(loadMore); loadMore.addEventListener('click', () => loadAtms(state.meta.page + 1, true)); }
    loadMore.classList.toggle('hidden', state.atms.length >= state.meta.total || isEmpty);
    loadMore.disabled = state.loading;
    renderMap(); fillReportAtms();
  }
  function fillBanks(banks) {
    const select = $('#bankFilter'); const current = select.value;
    select.innerHTML = '<option value="">Todos os bancos</option>' + banks.map((bank) => `<option value="${escapeHtml(bank)}">${escapeHtml(bank)}</option>`).join('');
    if (banks.includes(current)) select.value = current;
  }
  function fillReportAtms(selectedId = '') {
    const select = $('#reportAtm'); const atms = state.atms;
    select.innerHTML = '<option value="">Seleccionar caixa</option>' + atms.map((atm) => `<option value="${escapeHtml(atm.id)}" ${atm.id === selectedId ? 'selected' : ''}>${escapeHtml(atm.terminal_name)} — ${escapeHtml(atm.bank_name || 'Banco não indicado')} — ${escapeHtml(locationLabel(atm))}</option>`).join('');
  }
  async function loadAtms(page = 1, append = false) {
    if (state.loading) return;
    state.loading = true;
    $('#sourceMessage').textContent = 'A consultar registos e proveniência…';
    try {
      const payload = await api(`/api/atms?${queryParams(page)}`);
      state.meta = payload.meta || state.meta;
      state.atms = append ? [...state.atms, ...(payload.atms || [])] : (payload.atms || []);
      fillBanks(payload.banks || []);
      $('#atmCount').textContent = state.meta.allTotal ?? state.meta.total ?? 0;
      $('#lastUpdate').textContent = state.meta.lastImport?.finished_at ? formatDate(state.meta.lastImport.finished_at, false) : 'Sem importação';
      const recentCashKnownCount = state.atms.filter((atm) => atm.official?.cash?.fresh && ['available', 'low', 'empty'].includes(atm.official.cash.status) && ['official', 'licensed_partner', 'field_verified'].includes(atm.official.cash.sourceType)).length;
      $('#cashKnownCount').textContent = recentCashKnownCount;
      $('#sourceMessage').textContent = state.meta.lastImport ? `Última importação: ${state.meta.lastImport.source_name} · ${formatDate(state.meta.lastImport.finished_at)}. Verifica sempre a actualidade de cada estado.` : 'Sem importação de caixas registada. A localização e os estados não são inventados.';
      if (state.meta.persistence === 'temporary-read-only') $('#persistenceNotice').classList.add('limited');
      renderPoints();
    } catch (error) {
      $('#sourceMessage').textContent = 'Não foi possível consultar os registos agora.';
      $('#resultsCount').textContent = 'Pesquisa temporariamente indisponível';
      $('#emptyState').hidden = false; $('#emptyTitle').textContent = 'Não foi possível carregar os resultados.'; $('#emptyMessage').textContent = error.message;
      showToast(error.message);
    } finally { state.loading = false; const button = $('#loadMoreButton'); if (button) button.disabled = false; }
  }
  async function openDetail(atm) {
    if (!atm) return;
    try {
      const response = await api(`/api/atms/${encodeURIComponent(atm.id)}`);
      atm = response.atm; state.selectedAtm = atm;
    } catch { state.selectedAtm = atm; }
    const record = selectedAtm();
    const place = locationLabel(record);
    const official = record.official;
    const sourceNames = (official?.sources || []).map((source) => `${source.name} · ${formatDate(source.observedAt)}`).join('; ') || '—';
    const sourceLinks = (official?.sources || []).filter((source) => source.url && /^https:\/\//i.test(source.url)).map((source) => `<a href="${escapeHtml(source.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(source.name || 'Fonte')}</a>`).join(' · ');
    const rows = [
      ['Banco', record.bank_name || 'Não indicado na fonte'],
      ['Morada / localidade', place],
      ['Funcionamento', freshnessLabel(official, 'operational')],
      ['Fonte de funcionamento', official?.operational?.sourceName || 'Não indicada'],
      ['Numerário', freshnessLabel(official, 'cash')],
      ['Fonte de numerário', official?.cash?.sourceName || 'Não indicada'],
      ['Origem', sourceLabels[official?.sourceType] || official?.sourceName || 'Não indicada'],
      ['Fontes associadas', sourceNames],
      ['Última observação', formatDate(record.observed_at)],
      ['Importado em', formatDate(record.imported_at)],
      ['Identificador da fonte', record.source_id || 'Não indicado']
    ];
    const reports = ['operational', 'cash'].map((domain) => communityLabel(record.community, domain)).filter(Boolean);
    const sourceLink = official?.sourceUrl && /^https:\/\//i.test(official.sourceUrl) ? `<a href="${escapeHtml(official.sourceUrl)}" target="_blank" rel="noopener noreferrer">Abrir registo de origem</a>` : '';
    $('#detailTitle').textContent = record.terminal_name || 'Caixa automática';
    $('#detailContent').innerHTML = rows.map(([label, value]) => `<div class="detail-row"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`).join('') + `<div class="detail-note">${escapeHtml(official?.attribution || 'A localização cartográfica não confirma operação nem disponibilidade de dinheiro.')}${sourceLink ? `<br>${sourceLink}` : ''}${sourceLinks ? `<br>Fontes associadas: ${sourceLinks}` : ''}</div>` + (reports.length ? `<h3 class="detail-section-title">Relatos comunitários (não oficiais)</h3>${reports.map((report) => `<p class="detail-note">${escapeHtml(report)}</p>`).join('')}` : '');
    const destination = `${record.latitude},${record.longitude}`;
    const origin = state.location ? `&origin=${state.location.latitude},${state.location.longitude}` : '';
    $('#directionsLink').href = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}${origin}`;
    $('#detailReportButton').disabled = !state.reportsEnabled;
    openModal('#detailModal');
  }
  function initMapToAtm(atmId) { const marker = state.markers.get(atmId); if (marker && state.map) { state.map.setView(marker.getLatLng(), 16); marker.openPopup(); } }
  async function loadSession() {
    const payload = await api('/api/session'); state.csrfToken = payload.csrfToken; state.session = payload.user;
    if (state.session) { $('#loginButton').innerHTML = `<i class="fa-solid fa-user-shield" aria-hidden="true"></i> ${escapeHtml(state.session.name)}`; $('#management').classList.remove('hidden'); $('#operatorIdentity').textContent = `${state.session.role} · sessão protegida`; await loadManagement(); }
  }
  async function loadManagement() {
    try {
      const summary = await api('/api/management/atms/summary');
      $('#dashAtms').textContent = summary.totalAtms; $('#dashPending').textContent = summary.pendingReports;
      $('#dashImport').textContent = summary.lastImport ? formatDate(summary.lastImport.finishedAt, false) : '—';
      const payload = await api('/api/management/atm-reports');
      const reports = payload.reports || [];
      $('#atmReportsTable').innerHTML = reports.length ? reports.map((report) => {
        const observation = report.category === 'cash' ? cashLabels[report.cashStatus] : operationalLabels[report.operationalStatus];
        const reviewButton = report.validationStatus === 'pending' ? `<button type="button" data-review-id="${report.id}" data-review-status="verified">Rever como verificado</button> <button type="button" data-review-id="${report.id}" data-review-status="rejected">Rejeitar</button>` : escapeHtml(report.validationStatus);
        return `<tr><td><strong>${escapeHtml(report.reference)}</strong></td><td>${escapeHtml(report.terminalName)}${report.bankName ? `<br>${escapeHtml(report.bankName)}` : ''}</td><td>${escapeHtml(report.category === 'cash' ? 'Numerário' : 'Funcionamento')}<br>${escapeHtml(observation || 'Sem informação')}</td><td>${escapeHtml(formatDate(report.submittedAt))}</td><td>${escapeHtml(formatDate(report.expiresAt))}</td><td>${reviewButton}</td></tr>`;
      }).join('') : '<tr><td colspan="6">Sem relatos para revisão.</td></tr>';
      document.querySelectorAll('[data-review-id]').forEach((button) => button.addEventListener('click', () => reviewReport(button.dataset.reviewId, button.dataset.reviewStatus)));
    } catch (error) { showToast(error.message); }
  }
  async function reviewReport(id, validationStatus) {
    try { await api(`/api/management/atm-reports/${encodeURIComponent(id)}`, { method: 'PATCH', headers: { 'x-csrf-token': state.csrfToken }, body: JSON.stringify({ validationStatus }) }); showToast('Relato revisto. O estado oficial do banco não foi alterado.'); await loadManagement(); await loadAtms(); }
    catch (error) { showToast(error.message); }
  }
  async function submitReport(event) {
    event.preventDefault(); const values = Object.fromEntries(new FormData(event.target).entries());
    const status = $('#reportStatus'); status.textContent = 'A enviar relato…'; status.className = 'form-status';
    try {
      const payload = await api(`/api/atms/${encodeURIComponent(values.atmId)}/reports`, { method: 'POST', headers: { 'x-csrf-token': state.csrfToken }, body: JSON.stringify({ category: values.category, operationalStatus: values.operationalStatus, cashStatus: values.cashStatus }) });
      status.textContent = `${payload.message} Referência: ${payload.reference}`; status.classList.add('success'); event.target.reset(); $('#reportCategory').dispatchEvent(new Event('change')); showToast('Relato recebido para revisão.'); await loadAtms();
    } catch (error) { status.textContent = error.message; }
  }
  async function submitLogin(event) {
    event.preventDefault(); const status = $('#loginStatus'); const values = Object.fromEntries(new FormData(event.target).entries()); status.textContent = 'A validar…';
    try { await api('/api/login', { method: 'POST', headers: { 'x-csrf-token': state.csrfToken }, body: JSON.stringify(values) }); closeModal('#loginModal'); event.target.reset(); await loadSession(); showToast('Sessão iniciada.'); }
    catch (error) { status.textContent = error.message; }
  }
  async function submitImport(event) {
    event.preventDefault(); const form = event.target; const file = $('#importFile').files[0]; const status = $('#importStatus');
    if (!file) { status.textContent = 'Selecciona um ficheiro CSV ou GeoJSON.'; return; }
    if (file.size > 500000) { status.textContent = 'O ficheiro excede o limite de 500 KB.'; return; }
    status.textContent = 'A validar a proveniência e o ficheiro…';
    try {
      const data = await file.text();
      const body = Object.fromEntries(new FormData(form).entries()); body.data = data;
      delete body.importFile; delete body.authorizationNote;
      body.authorizationNote = form.elements.authorizationNote.value;
      const result = await api('/api/management/atms/import', { method: 'POST', headers: { 'x-csrf-token': state.csrfToken }, body: JSON.stringify(body) });
      status.textContent = `${result.imported} registos importados. ${result.message}`; status.classList.add('success'); form.reset(); await loadAtms(); await loadManagement();
    } catch (error) { status.textContent = error.message; status.classList.remove('success'); }
  }
  async function requestLocation() {
    if (!navigator.geolocation) { $('#locationStatus').textContent = 'Este navegador não disponibiliza geolocalização. Pesquisa manual continua disponível.'; return; }
    $('#locationStatus').textContent = 'À espera da permissão e da localização do dispositivo…';
    navigator.geolocation.getCurrentPosition(async (position) => {
      state.location = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      $('#locationStatus').textContent = 'Localização usada apenas nesta sessão para ordenar caixas por proximidade; não é enviada em relatos nem guardada.';
      await loadAtms();
    }, (error) => {
      const message = error.code === 1 ? 'Permissão de localização recusada. Pesquisa manual continua disponível.' : 'Não foi possível obter a localização. Pesquisa manual continua disponível.';
      $('#locationStatus').textContent = message;
    }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 120000 });
  }
  function bind() {
    let debounce;
    ['#searchInput', '#bankFilter', '#operationalFilter', '#cashFilter'].forEach((selector) => $(selector).addEventListener(selector === '#searchInput' ? 'input' : 'change', () => { window.clearTimeout(debounce); debounce = window.setTimeout(() => loadAtms(), 240); }));
    $('#clearFilters').addEventListener('click', () => { $('#searchInput').value = ''; $('#bankFilter').value = ''; $('#operationalFilter').value = ''; $('#cashFilter').value = ''; loadAtms(); });
    $('#refreshButton').addEventListener('click', () => loadAtms());
    $('#locationButton').addEventListener('click', requestLocation);
    $('#loginButton').addEventListener('click', () => state.session ? $('#management').scrollIntoView({ behavior: 'smooth' }) : openModal('#loginModal'));
    $('#reportButton').addEventListener('click', () => { fillReportAtms(); openModal('#reportModal'); });
    $('#detailReportButton').addEventListener('click', () => { const id = selectedAtm()?.id; closeModal('#detailModal'); fillReportAtms(id); openModal('#reportModal'); });
    $('#reportCategory').addEventListener('change', (event) => {
      const isOperational = event.target.value === 'operational'; const isCash = event.target.value === 'cash';
      $('#operationalReportLabel').classList.toggle('hidden', !isOperational); $('#cashReportLabel').classList.toggle('hidden', !isCash);
      $('#operationalReportStatus').required = isOperational; $('#operationalReportStatus').disabled = !isOperational;
      $('#cashReportStatus').required = isCash; $('#cashReportStatus').disabled = !isCash;
    });
    document.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', () => closeModal(`#${button.dataset.close}`)));
    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => backdrop.addEventListener('click', (event) => { if (event.target === backdrop) closeModal(`#${backdrop.id}`); }));
    document.addEventListener('keydown', trapModalFocus);
    $('#reportForm').addEventListener('submit', submitReport); $('#loginForm').addEventListener('submit', submitLogin); $('#importForm').addEventListener('submit', submitImport);
    $('#importSourceType').addEventListener('change', (event) => { const note = $('#authorizationNote'); note.required = event.target.value !== 'osm'; });
    $('#logoutButton').addEventListener('click', async () => { try { await api('/api/logout', { method: 'POST', headers: { 'x-csrf-token': state.csrfToken } }); window.location.reload(); } catch (error) { showToast(error.message); } });
  }
  async function init() {
    initMap(); bind();
    try {
      const health = await api('/api/health'); state.reportsEnabled = Boolean(health.database?.communityReportsEnabled); state.reportFreshnessMinutes = health.reportFreshnessMinutes || 60;
      $('#reportModal .modal-intro').textContent = `Não escrevas o teu nome, telefone, dados de cartão ou códigos. O relato expira após ${state.reportFreshnessMinutes} minutos. Pode não estar disponível se o armazenamento não for durável.`;
      $('#reportAvailability').textContent = state.reportsEnabled ? `Relatos próprios estão activos neste ambiente e expiram após ${state.reportFreshnessMinutes} minutos. São apresentados como não confirmados até revisão.` : 'Relatos públicos temporariamente desligados: ainda não há armazenamento durável configurado para produção.';
      $('#reportButton').disabled = !state.reportsEnabled; $('#detailReportButton').disabled = !state.reportsEnabled;
    } catch { state.reportsEnabled = false; $('#reportAvailability').textContent = 'Não foi possível verificar o modo de armazenamento; os relatos ficam desligados.'; }
    try { await loadSession(); } catch { /* pesquisa pública não depende de sessão */ }
    await loadAtms();
  }
  init();
})();
