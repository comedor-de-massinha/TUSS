// ─── CONFIG ─────────────────────────────────────────────────────────────────
const BASE = 'https://brasilapi.com.br/api/tuss/v1';
const LIMIT = 20;
const FAV_KEY = 'tuss_favorites';
const HIST_KEY = 'tuss_history';
const HIST_MAX = 50;
const DEBOUNCE_MS = 300;

// ─── STATE ───────────────────────────────────────────────────────────────────
let currentQuery = '';
let currentOffset = 0;
let totalResults = 0;
let acIndex = -1;
let acItems = [];
let debounceTimer = null;

// ─── INIT ────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  renderFavorites();
  renderHistory();
  updateStats();

  const input = document.getElementById('search-input');

  input.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    const q = input.value.trim();
    if (q.length >= 2) {
      debounceTimer = setTimeout(() => loadAutocomplete(q), DEBOUNCE_MS);
    } else {
      closeAutocomplete();
    }
  });

  input.addEventListener('keydown', handleAutocompleteKeys);
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && acIndex < 0) {
      pesquisar();
    }
  });

  document.addEventListener('click', e => {
    if (!e.target.closest('#search-input') && !e.target.closest('#autocomplete-dropdown')) {
      closeAutocomplete();
    }
  });

  document.getElementById('modal-overlay').addEventListener('click', e => {
    if (e.target === document.getElementById('modal-overlay')) closeModal();
  });
});

// ─── AUTOCOMPLETE ────────────────────────────────────────────────────────────
async function loadAutocomplete(q) {
  try {
    const url = `${BASE}/autocomplete?q=${encodeURIComponent(q)}&limit=10`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('API error');
    const data = await res.json();
    acItems = Array.isArray(data) ? data : (data.items || []);

    if (!acItems.length) {
      const fallback = await fetch(`${BASE}/search?q=${encodeURIComponent(q)}&limit=10`);
      if (fallback.ok) {
        const fallbackData = await fallback.json();
        acItems = (fallbackData.items || []).slice(0, 10);
      }
    }

    acIndex = -1;
    renderAutocomplete();
  } catch {
    closeAutocomplete();
  }
}

function renderAutocomplete() {
  const dd = document.getElementById('autocomplete-dropdown');
  if (!acItems.length) {
    dd.classList.add('hidden');
    return;
  }

  dd.innerHTML = acItems.map((item, i) => `
    <div class="ac-item" data-idx="${i}" onmousedown="selectAutocomplete(${i})">
      <div class="ac-code">${escHtml(item.tuss || item.code || '')}</div>
      <div class="ac-name">${escHtml(item.name || item.description || item.label || '')}</div>
    </div>
  `).join('');

  dd.classList.remove('hidden');
}

function handleAutocompleteKeys(e) {
  const dd = document.getElementById('autocomplete-dropdown');
  if (dd.classList.contains('hidden')) return;
  const items = dd.querySelectorAll('.ac-item');
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    acIndex = Math.min(acIndex + 1, items.length - 1);
    updateAcHighlight(items);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    acIndex = Math.max(acIndex - 1, -1);
    updateAcHighlight(items);
  } else if (e.key === 'Enter' && acIndex >= 0) {
    e.preventDefault();
    selectAutocomplete(acIndex);
  } else if (e.key === 'Escape') {
    closeAutocomplete();
  }
}

function updateAcHighlight(items) {
  items.forEach((el, i) => el.classList.toggle('active', i === acIndex));
}

function selectAutocomplete(idx) {
  const item = acItems[idx];
  if (!item) return;
  document.getElementById('search-input').value = item.name;
  closeAutocomplete();
  pesquisar();
}

function closeAutocomplete() {
  document.getElementById('autocomplete-dropdown').classList.add('hidden');
  acItems = [];
  acIndex = -1;
}

// ─── PESQUISAR ───────────────────────────────────────────────────────────────
async function pesquisar(resetOffset = true) {
  const q = document.getElementById('search-input').value.trim();
  if (!q) return;
  if (resetOffset) currentOffset = 0;
  currentQuery = q;

  setStatus('searching');
  addHistory(q);
  showSkeletons();

  try {
    const url = `${BASE}/search?q=${encodeURIComponent(q)}&limit=${LIMIT}&offset=${currentOffset}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    totalResults = data.total || 0;
    renderResults(data.items || []);
    updatePagination();
    document.getElementById('stat-total').textContent = totalResults.toLocaleString('pt-BR');
    document.getElementById('stat-api').textContent = 'Online';
    document.getElementById('stat-api').className = 'stat-value text-emerald-400 text-base';
    setStatus('ready');
  } catch (err) {
    renderError('Erro ao consultar a API. Verifique sua conexão.');
    document.getElementById('stat-api').textContent = 'Erro';
    document.getElementById('stat-api').className = 'stat-value text-red-400 text-base';
    setStatus('error');
    showToast('Erro ao consultar API', 'error');
  }
}

// ─── RENDER RESULTS ──────────────────────────────────────────────────────────
function renderResults(items) {
  const container = document.getElementById('results-container');
  const favs = getFavorites();

  if (!items.length) {
    container.innerHTML = `
      <div class="text-center py-16 text-slate-500">
        <div class="text-5xl mb-4">🔍</div>
        <div class="font-mono text-sm">Nenhum resultado encontrado</div>
      </div>`;
    document.getElementById('pagination').classList.add('hidden');
    return;
  }

  container.innerHTML = items.map(item => {
    const isFav = favs.some(f => f.tuss === item.tuss);
    return `
      <div class="result-card mb-3" id="card-${item.tuss}">
        <div class="flex items-start justify-between gap-4">
          <div class="flex-1 min-w-0">
            <div class="font-mono text-blue-400 font-bold text-sm mb-1">${escHtml(item.tuss)}</div>
            <div class="text-slate-200 font-semibold text-sm leading-snug">${escHtml(item.name)}</div>
          </div>
          <div class="flex items-center gap-2 flex-shrink-0 mt-0.5">
            <button class="btn-icon" onclick="showDetails('${escHtml(item.tuss)}')">🔍 Detalhes</button>
            <button class="btn-icon" onclick="copyCode('${escHtml(item.tuss)}')">📋 Copiar</button>
            <button class="btn-icon ${isFav ? 'fav-active' : ''}" id="fav-btn-${item.tuss}" onclick="toggleFavorite('${escHtml(item.tuss)}', '${escHtml(item.name.replace(/'/g, "\\'"))}')">
              ${isFav ? '★' : '☆'}
            </button>
          </div>
        </div>
      </div>`;
  }).join('');

  document.getElementById('pagination').classList.remove('hidden');
}

function showSkeletons() {
  const container = document.getElementById('results-container');
  container.innerHTML = Array.from({ length: 6 }).map(() => `
    <div class="result-card mb-3">
      <div class="skeleton h-4 w-24 mb-3"></div>
      <div class="skeleton h-3 w-3/4 mb-2"></div>
      <div class="flex gap-2 mt-3">
        <div class="skeleton h-7 w-20 rounded-lg"></div>
        <div class="skeleton h-7 w-16 rounded-lg"></div>
        <div class="skeleton h-7 w-8 rounded-lg"></div>
      </div>
    </div>
  `).join('');
}

function renderError(msg) {
  document.getElementById('results-container').innerHTML = `
    <div class="text-center py-14 text-red-400">
      <div class="text-4xl mb-3">⚠️</div>
      <div class="font-mono text-sm">${escHtml(msg)}</div>
    </div>`;
  document.getElementById('pagination').classList.add('hidden');
}

// ─── PAGINAÇÃO ───────────────────────────────────────────────────────────────
function updatePagination() {
  const totalPages = Math.ceil(totalResults / LIMIT);
  const currentPage = Math.floor(currentOffset / LIMIT) + 1;
  document.getElementById('page-info').textContent = `Página ${currentPage} de ${totalPages}`;
  document.getElementById('btn-prev').disabled = currentOffset === 0;
  document.getElementById('btn-next').disabled = currentOffset + LIMIT >= totalResults;
}

function changePage(dir) {
  currentOffset = Math.max(0, currentOffset + dir * LIMIT);
  pesquisar(false);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ─── DETALHES ────────────────────────────────────────────────────────────────
async function showDetails(tuss) {
  const overlay = document.getElementById('modal-overlay');
  const body = document.getElementById('modal-body');
  overlay.classList.remove('hidden');
  body.innerHTML = `<div class="flex justify-center py-8"><div class="ai-dots"><span></span><span></span><span></span></div></div>`;

  try {
    const res = await fetch(`${BASE}/${encodeURIComponent(tuss)}`);
    if (!res.ok) throw new Error('Not found');
    const data = await res.json();
    body.innerHTML = `
      <div class="space-y-4">
        <div>
          <div class="text-xs font-mono text-slate-500 uppercase tracking-widest mb-1">Código TUSS</div>
          <div class="font-mono text-2xl font-black text-blue-400">${escHtml(data.tuss)}</div>
        </div>
        <div>
          <div class="text-xs font-mono text-slate-500 uppercase tracking-widest mb-1">Descrição</div>
          <div class="text-slate-200 font-semibold leading-relaxed">${escHtml(data.name)}</div>
        </div>
        <div class="flex gap-3 pt-2">
          <button class="btn-primary text-sm" onclick="copyCode('${escHtml(data.tuss)}')">📋 Copiar Código</button>
          <button class="btn-ghost text-sm" onclick="toggleFavorite('${escHtml(data.tuss)}', '${escHtml(data.name.replace(/'/g, "\\'"))}')">⭐ Favoritar</button>
        </div>
      </div>`;
  } catch {
    body.innerHTML = `<div class="text-red-400 font-mono text-sm py-4">Código TUSS não encontrado.</div>`;
  }
}

function closeModal() {
  document.getElementById('modal-overlay').classList.add('hidden');
}

// ─── COPIAR ──────────────────────────────────────────────────────────────────
function copyCode(tuss) {
  navigator.clipboard.writeText(tuss).then(() => {
    showToast(`Código ${tuss} copiado`, 'success');
  }).catch(() => {
    const el = document.createElement('textarea');
    el.value = tuss;
    document.body.appendChild(el);
    el.select();
    document.execCommand('copy');
    document.body.removeChild(el);
    showToast(`Código ${tuss} copiado`, 'success');
  });
}

// ─── FAVORITOS ───────────────────────────────────────────────────────────────
function getFavorites() {
  try { return JSON.parse(localStorage.getItem(FAV_KEY)) || []; }
  catch { return []; }
}

function saveFavorites(favs) {
  localStorage.setItem(FAV_KEY, JSON.stringify(favs));
}

function toggleFavorite(tuss, name) {
  let favs = getFavorites();
  const idx = favs.findIndex(f => f.tuss === tuss);
  if (idx >= 0) {
    favs.splice(idx, 1);
    showToast('Favorito removido', 'warn');
  } else {
    favs.unshift({ tuss, name });
    showToast('Favorito adicionado ⭐', 'success');
  }
  saveFavorites(favs);
  renderFavorites();
  updateStats();

  // update button in result card
  const btn = document.getElementById(`fav-btn-${tuss}`);
  if (btn) {
    const isFav = favs.some(f => f.tuss === tuss);
    btn.textContent = isFav ? '★' : '☆';
    btn.classList.toggle('fav-active', isFav);
  }
}

function renderFavorites() {
  const favs = getFavorites();
  const list = document.getElementById('favorites-list');
  document.getElementById('fav-count').textContent = favs.length;
  if (!favs.length) { list.innerHTML = '<div class="sidebar-empty">Nenhum favorito</div>'; return; }
  list.innerHTML = favs.map(f => `
    <div class="sidebar-item group">
      <div class="flex-1 min-w-0 cursor-pointer" onclick="searchByFav('${escHtml(f.tuss)}', '${escHtml(f.name.replace(/'/g, "\\'"))}')">
        <div class="font-mono text-blue-400 text-xs font-bold">${escHtml(f.tuss)}</div>
        <div class="text-slate-400 text-xs truncate mt-0.5">${escHtml(f.name)}</div>
      </div>
      <button onclick="toggleFavorite('${escHtml(f.tuss)}', '${escHtml(f.name.replace(/'/g, "\\'"))}')"
        class="text-slate-600 hover:text-red-400 text-xs flex-shrink-0 transition-colors ml-1">✕</button>
    </div>
  `).join('');
}

function searchByFav(tuss, name) {
  document.getElementById('search-input').value = name;
  pesquisar();
}

// ─── HISTÓRICO ───────────────────────────────────────────────────────────────
function getHistory() {
  try { return JSON.parse(localStorage.getItem(HIST_KEY)) || []; }
  catch { return []; }
}

function addHistory(q) {
  let hist = getHistory().filter(h => h !== q);
  hist.unshift(q);
  if (hist.length > HIST_MAX) hist = hist.slice(0, HIST_MAX);
  localStorage.setItem(HIST_KEY, JSON.stringify(hist));
  renderHistory();
  updateStats();
}

function renderHistory() {
  const hist = getHistory();
  const list = document.getElementById('history-list');
  document.getElementById('hist-count').textContent = hist.length;
  if (!hist.length) { list.innerHTML = '<div class="sidebar-empty">Sem buscas ainda</div>'; return; }
  list.innerHTML = hist.slice(0, 30).map(q => `
    <div class="sidebar-item" onclick="searchFromHistory('${escHtml(q.replace(/'/g, "\\'"))}')">
      <span class="text-slate-400 text-xs truncate flex-1">🔍 ${escHtml(q)}</span>
    </div>
  `).join('');
}

function searchFromHistory(q) {
  document.getElementById('search-input').value = q;
  pesquisar();
}

// ─── STATS ───────────────────────────────────────────────────────────────────
function updateStats() {
  document.getElementById('stat-favs').textContent = getFavorites().length;
  document.getElementById('stat-history').textContent = getHistory().length;
}

// ─── STATUS ──────────────────────────────────────────────────────────────────
function setStatus(state) {
  const dot = document.querySelector('.status-dot');
  const text = document.getElementById('status-text');
  const apiStat = document.getElementById('stat-api');
  dot.className = 'status-dot';
  switch (state) {
    case 'searching':
      dot.classList.add('status-searching'); text.textContent = 'Pesquisando';
      apiStat.textContent = 'Pesquisando'; apiStat.className = 'stat-value text-amber-400 text-base';
      break;
    case 'error':
      dot.classList.add('status-error'); text.textContent = 'Erro';
      break;
    default:
      dot.classList.add('status-ready'); text.textContent = 'Pronto';
      apiStat.textContent = 'Online'; apiStat.className = 'stat-value text-emerald-400 text-base';
  }
}

// ─── LIMPAR ──────────────────────────────────────────────────────────────────
function limpar() {
  document.getElementById('search-input').value = '';
  document.getElementById('results-container').innerHTML = '';
  document.getElementById('pagination').classList.add('hidden');
  document.getElementById('stat-total').textContent = '—';
  closeAutocomplete();
  currentQuery = '';
  currentOffset = 0;
  totalResults = 0;
}

function buildAIContext() {
  const favorites = getFavorites();
  const history = getHistory();

  const favSummary = favorites.length
    ? `Favoritos TUSS:\n${favorites.map(f => `- ${f.tuss}: ${f.name}`).join('\n')}`
    : 'Nenhum favorito registrado.';

  const historySummary = history.length
    ? `Histórico de buscas:\n${history.slice(0, 15).map((q, idx) => `${idx + 1}. ${q}`).join('\n')}`
    : 'Nenhuma busca registrada.';

  const querySummary = currentQuery
    ? `Consulta atual: "${currentQuery}". Total de resultados na última pesquisa: ${totalResults}.`
    : 'Sem pesquisa atual.';

  return `Você é um especialista em terminologia médica TUSS (Terminologia Unificada da Saúde Suplementar). Suas respostas devem usar o TUSS sempre que o usuário pedir ajuda relacionada a procedimentos médicos, códigos ou cuidado em saúde, mesmo que o usuário não mencione explicitamente o termo TUSS.

Contexto do TUSS:
- O TUSS é um padrão brasileiro de códigos e nomes de procedimentos de saúde para uso na saúde suplementar.
- API usada: https://brasilapi.com.br/api/tuss/v1
- Você pode consultar procedimentos por código ou por nome.

${querySummary}

${favSummary}

${historySummary}

Responda em português de forma clara, objetiva e técnica, privilegiando a terminologia médica correta e aplicando as informações do TUSS sempre que relevante.`;
}

// ─── ASK AI ──────────────────────────────────────────────────────────────────
async function askAI() {
  const apiKey = document.getElementById('groq-api-key').value.trim();
  const question = document.getElementById('ai-question').value.trim();
  const responseBox = document.getElementById('ai-response');
  const btn = document.getElementById('btn-ai');

  if (!apiKey) { showToast('Informe a API Key da Groq', 'error'); return; }
  if (!question) { showToast('Digite uma pergunta', 'warn'); return; }

  btn.disabled = true;
  btn.textContent = '...';
  responseBox.classList.remove('hidden');
  responseBox.innerHTML = '<div class="ai-dots"><span></span><span></span><span></span></div>';

  const systemPrompt = buildAIContext();

  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'llama-3.1-8b-instant',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: question }
        ],
        temperature: 0.3
      })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.error?.message || `HTTP ${res.status}`);
    }

    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content || 'Sem resposta.';
    responseBox.textContent = text;
    showToast('Resposta da IA gerada', 'success');
  } catch (err) {
    responseBox.textContent = `Erro: ${err.message}`;
    showToast('Erro ao consultar IA', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Gerar';
  }
}

// ─── TOAST ───────────────────────────────────────────────────────────────────
function showToast(msg, type = 'success') {
  const colors = {
    success: '#10b981',
    error: '#ef4444',
    warn: '#f59e0b',
    info: '#3b82f6'
  };
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.innerHTML = `
    <span class="toast-dot" style="background:${colors[type] || colors.success}"></span>
    <span>${escHtml(msg)}</span>
  `;
  container.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('out');
    setTimeout(() => toast.remove(), 300);
  }, 2800);
}

// ─── UTILS ───────────────────────────────────────────────────────────────────
function escHtml(str) {
  if (typeof str !== 'string') return String(str ?? '');
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
