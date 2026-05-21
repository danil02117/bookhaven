const API = '/api';
let token = localStorage.getItem('token') || null;
let currentUser = null;
let currentPage = 'home';
let suggestionsTimeout = null;

const COLORS = ['#c0392b','#e67e22','#f39c12','#27ae60','#2980b9','#8e44ad','#2c3e50','#16a085','#d35400','#7f8c8d','#1abc9c','#3498db','#9b59b6','#e91e63','#00bcd4','#ff5722','#4caf50','#673ab7','#3f51b5','#795548'];

function getColor(id) { return COLORS[id % COLORS.length]; }

async function api(path, opts = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${API}${path}`, { ...opts, headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

function showToast(msg, type = 'info') {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = `toast ${type} show`;
  clearTimeout(t._timeout);
  t._timeout = setTimeout(() => t.classList.remove('show'), 3000);
}

function setToken(t) {
  token = t;
  if (t) localStorage.setItem('token', t);
  else localStorage.removeItem('token');
}

async function checkAuth() {
  if (!token) { updateAuthUI(); return; }
  try {
    currentUser = await api('/auth/me');
    updateAuthUI();
  } catch {
    setToken(null);
    currentUser = null;
    updateAuthUI();
  }
}

function updateAuthUI() {
  const guest = document.getElementById('guestBtns');
  const user = document.getElementById('userMenu');
  if (currentUser) {
    guest.style.display = 'none';
    user.style.display = 'flex';
    document.getElementById('usernameDisplay').textContent = currentUser.username;
  } else {
    guest.style.display = 'flex';
    user.style.display = 'none';
  }
}

function toggleTheme() {
  const html = document.documentElement;
  const isDark = html.getAttribute('data-theme') === 'dark';
  html.setAttribute('data-theme', isDark ? 'light' : 'dark');
  localStorage.setItem('theme', isDark ? 'light' : 'dark');
}

function initTheme() {
  const saved = localStorage.getItem('theme');
  if (saved) document.documentElement.setAttribute('data-theme', saved);
}

async function navigate(page, params = {}) {
  currentPage = page;
  const app = document.getElementById('app');

  if (page === 'home') renderHome(app);
  else if (page === 'catalog') renderCatalog(app, params);
  else if (page === 'book') renderBookDetail(app, params.id);
  else if (page === 'profile') renderProfile(app);
  else if (page === 'stats') renderStats(app);
  else renderHome(app);

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderLoading(container) {
  container.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i> Загрузка...</div>';
}

function renderError(container, msg) {
  container.innerHTML = `<div class="empty-state"><i class="fas fa-exclamation-triangle"></i><h3>Ошибка</h3><p>${msg}</p></div>`;
}

async function renderHome(container) {
  renderLoading(container);
  try {
    const [featured, stats, genres, random] = await Promise.all([
      api('/books/featured'),
      api('/stats'),
      api('/books/genres'),
      api('/books/random').catch(() => null)
    ]);

    let html = `
      <section class="hero">
        <div class="hero-content">
          <h1>Добро пожаловать в BookHaven</h1>
          <p>Откройте для себя мир знаний с нашей коллекцией из ${stats.totalBooks} книг. Читайте, оценивайте, создавайте свою библиотеку.</p>
          <div class="hero-btns">
            <button class="btn btn-primary" onclick="navigate('catalog')"><i class="fas fa-book"></i> Перейти к каталогу</button>
            <button class="btn btn-outline" onclick="showRandomBook()"><i class="fas fa-random"></i> Случайная книга</button>
          </div>
        </div>
        <div class="hero-stats">
          <div class="hero-stat"><div class="num">${stats.totalBooks}</div><div class="label">Книг</div></div>
          <div class="hero-stat"><div class="num">${stats.totalGenres}</div><div class="label">Жанров</div></div>
          <div class="hero-stat"><div class="num">${stats.totalAuthors}</div><div class="label">Авторов</div></div>
        </div>
      </section>
      <div class="section-title"><i class="fas fa-star"></i> Популярные книги</div>
      <div class="book-grid">${featured.map(b => renderBookCard(b)).join('')}</div>
      <div class="section-title"><i class="fas fa-tags"></i> Жанры</div>
      <div class="filter-chips">${genres.slice(0, 12).map(g => `<span class="filter-chip" onclick="navigate('catalog',{genre:'${g}'})">${g}</span>`).join('')}</div>
    `;

    if (stats.topGenres && stats.topGenres.length) {
      html += `<div class="section-title" style="margin-top:24px"><i class="fas fa-chart-pie"></i> Популярные жанры</div>
      <div class="stats-grid">${stats.topGenres.map(g => `
        <div class="stat-card">
          <div class="stat-num">${g.count}</div>
          <div class="stat-label">${g.genre}</div>
        </div>
      `).join('')}</div>`;
    }

    container.innerHTML = html;
  } catch (err) {
    renderError(container, 'Не удалось загрузить данные');
  }
}

async function renderCatalog(container, params = {}) {
  renderLoading(container);
  try {
    const [genres, languages] = await Promise.all([
      api('/books/genres'),
      api('/books/languages')
    ]);

    const search = params.search || '';
    const genre = params.genre || '';
    const language = params.language || '';
    const sort = params.sort || '';
    const page = params.page || 1;

    let url = `/books?page=${page}&limit=20&search=${encodeURIComponent(search)}&genre=${encodeURIComponent(genre)}&language=${encodeURIComponent(language)}&sort=${sort}`;
    const data = await api(url);

    let html = `
      <div class="catalog-header">
        <h1>Каталог книг</h1>
        <span style="color:var(--text-secondary)">${data.total} книг найдено</span>
      </div>
      <div class="catalog-controls">
        <input type="text" id="catSearch" placeholder="Поиск..." value="${search}" onkeydown="if(event.key==='Enter')catalogSearch()">
        <select id="catGenre" onchange="catalogFilter()">
          <option value="">Все жанры</option>
          ${genres.map(g => `<option value="${g}" ${genre===g?'selected':''}>${g}</option>`).join('')}
        </select>
        <select id="catLanguage" onchange="catalogFilter()">
          <option value="">Все языки</option>
          ${languages.map(l => `<option value="${l}" ${language===l?'selected':''}>${l}</option>`).join('')}
        </select>
        <select id="catSort" onchange="catalogFilter()">
          <option value="">По умолчанию</option>
          <option value="rating" ${sort==='rating'?'selected':''}>По рейтингу</option>
          <option value="title" ${sort==='title'?'selected':''}>По названию</option>
          <option value="year" ${sort==='year'?'selected':''}>По году</option>
        </select>
        <button class="btn btn-primary btn-sm" onclick="catalogFilter()"><i class="fas fa-filter"></i> Применить</button>
      </div>
      <div class="book-grid">${data.books.map(b => renderBookCard(b)).join('')}</div>
      <div class="pagination">
        <button ${page<=1?'disabled':''} onclick="catalogPage(${page-1})"><i class="fas fa-chevron-left"></i></button>
        ${Array.from({length:Math.min(data.totalPages,5)}, (_,i) => {
          let p = Math.max(1, Math.min(page-2, data.totalPages-4));
          if (data.totalPages <= 5) p = 1;
          const n = p + i;
          if (n > data.totalPages) return '';
          return `<button class="${n===page?'active':''}" onclick="catalogPage(${n})">${n}</button>`;
        }).join('')}
        <button ${page>=data.totalPages?'disabled':''} onclick="catalogPage(${page+1})"><i class="fas fa-chevron-right"></i></button>
      </div>
    `;

    container.innerHTML = html;
    if (data.books.length === 0) {
      container.innerHTML += `<div class="empty-state"><i class="fas fa-search"></i><h3>Ничего не найдено</h3><p>Попробуйте изменить параметры поиска</p></div>`;
    }
  } catch (err) {
    renderError(container, 'Не удалось загрузить каталог');
  }
}

function catalogSearch() {
  const val = document.getElementById('catSearch').value;
  navigate('catalog', { search: val });
}

function catalogFilter() {
  const genre = document.getElementById('catGenre').value;
  const lang = document.getElementById('catLanguage').value;
  const sort = document.getElementById('catSort').value;
  const search = document.getElementById('catSearch').value;
  navigate('catalog', { genre, language: lang, sort, search });
}

function catalogPage(n) {
  const genre = document.getElementById('catGenre')?.value || '';
  const lang = document.getElementById('catLanguage')?.value || '';
  const sort = document.getElementById('catSort')?.value || '';
  const search = document.getElementById('catSearch')?.value || '';
  navigate('catalog', { page: n, genre, language: lang, sort, search });
}

async function renderBookDetail(container, id) {
  renderLoading(container);
  try {
    const book = await api(`/books/${id}`);

    const color = getColor(book.id);
    const letter = book.title.charAt(0).toUpperCase();

    let html = `
      <button class="btn btn-ghost" onclick="navigate('catalog')" style="margin-bottom:16px;background:var(--bg-card);color:var(--text)"><i class="fas fa-arrow-left"></i> Назад к каталогу</button>
      <div class="book-detail">
        <div class="cover-large" style="background:${color}">
          <div class="cover-bg" style="background:linear-gradient(135deg,${color}88,${color}44)"></div>
          <span class="cover-letter">${letter}</span>
        </div>
        <div class="detail-content">
          <h1>${book.title}</h1>
          <div class="author-large">${book.author}</div>
          <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px">
            <div class="rating-display">
              <span class="avg">${book.rating_avg}</span>
              <span style="color:var(--star)">${'<i class="fas fa-star"></i>'.repeat(Math.round(book.rating_avg))}${'<i class="far fa-star"></i>'.repeat(5-Math.round(book.rating_avg))}</span>
              <span class="count">(${book.rating_count} оценок)</span>
            </div>
          </div>
          <div class="book-meta-grid">
            <div class="book-meta-item"><div class="label">Жанр</div><div class="value">${book.genre}</div></div>
            <div class="book-meta-item"><div class="label">Язык</div><div class="value">${book.language}</div></div>
            <div class="book-meta-item"><div class="label">Год издания</div><div class="value">${book.year}</div></div>
            <div class="book-meta-item"><div class="label">Страниц</div><div class="value">${book.pages}</div></div>
            <div class="book-meta-item"><div class="label">Издательство</div><div class="value">${book.publisher}</div></div>
            <div class="book-meta-item"><div class="label">ISBN</div><div class="value">${book.isbn}</div></div>
          </div>
          <p class="book-description">${book.description}</p>
          <div class="detail-actions">
            <button class="btn ${book.isFavorite?'btn-primary':'btn-outline'}" id="favBtn" onclick="toggleFavorite(${book.id})">
              <i class="fa${book.isFavorite?'s':'r'} fa-heart"></i> ${book.isFavorite?'В избранном':'В избранное'}
            </button>
            <button class="btn btn-outline" onclick="showReadingListModal(${book.id},'${book.readingStatus||''}')">
              <i class="fas fa-bookmark"></i> Список чтения
            </button>
          </div>
          <div style="margin-bottom:16px">
            <div style="font-size:14px;font-weight:500;margin-bottom:8px">Оценить книгу:</div>
            <div class="rating-stars" id="rateStars">
              ${[1,2,3,4,5].map(i => `<i class="${book.userRating&&i<=book.userRating?'fas active':'far'} fa-star" onmouseover="hoverStar(this,${i})" onmouseout="resetStars(${book.id})" onclick="rateBook(${book.id},${i})"></i>`).join('')}
            </div>
          </div>
        </div>
      </div>
    `;

    if (book.similar && book.similar.length) {
      html += `<div class="similar-section">
        <div class="section-title"><i class="fas fa-layer-group"></i> Похожие книги</div>
        <div class="similar-grid">${book.similar.map(b => renderBookCard(b)).join('')}</div>
      </div>`;
    }

    container.innerHTML = html;
  } catch (err) {
    renderError(container, 'Книга не найдена');
  }
}

async function renderProfile(container) {
  if (!currentUser) {
    showAuthModal('login');
    navigate('home');
    return;
  }

  renderLoading(container);
  try {
    const [favorites, readingList] = await Promise.all([
      api('/favorites'),
      api('/reading-list')
    ]);

    const initial = currentUser.username.charAt(0).toUpperCase();

    let html = `
      <div class="profile-header">
        <div class="profile-avatar">${initial}</div>
        <div class="profile-info">
          <h1>${currentUser.username}</h1>
          <p>${currentUser.email}</p>
          <p style="font-size:13px;color:var(--text-secondary);margin-top:4px">Зарегистрирован: ${new Date(currentUser.created_at).toLocaleDateString('ru-RU')}</p>
        </div>
      </div>
      <div class="profile-tabs">
        <div class="profile-tab active" onclick="switchProfileTab(this,'favorites')"><i class="fas fa-heart"></i> Избранное (${favorites.length})</div>
        <div class="profile-tab" onclick="switchProfileTab(this,'reading')"><i class="fas fa-bookmark"></i> Список чтения (${readingList.length})</div>
      </div>
      <div id="profileContent">
        <div class="book-grid">
          ${favorites.length ? favorites.map(b => renderBookCard(b)).join('') : '<div class="empty-state" style="grid-column:1/-1"><i class="far fa-heart"></i><h3>Нет избранных книг</h3><p>Добавьте книги в избранное из каталога</p></div>'}
        </div>
      </div>
    `;

    container.innerHTML = html;
    window._profileData = { favorites, readingList };
  } catch (err) {
    renderError(container, 'Ошибка загрузки профиля');
  }
}

function switchProfileTab(el, tab) {
  document.querySelectorAll('.profile-tab').forEach(t => t.classList.remove('active'));
  el.classList.add('active');
  const data = window._profileData || { favorites: [], readingList: [] };
  const content = document.getElementById('profileContent');
  const books = tab === 'favorites' ? data.favorites : data.readingList;
  content.innerHTML = `<div class="book-grid">${books.length ? books.map(b => renderBookCard(b)).join('') : '<div class="empty-state" style="grid-column:1/-1"><i class="far fa-bookmark"></i><h3>Нет книг</h3></div>'}</div>`;
}

async function renderStats(container) {
  renderLoading(container);
  try {
    const [stats, activity] = await Promise.all([
      api('/stats'),
      api('/activity')
    ]);

    let html = `
      <h1 style="margin-bottom:24px;font-size:28px">Статистика библиотеки</h1>
      <div class="stats-grid">
        <div class="stat-card"><div class="stat-icon"><i class="fas fa-book"></i></div><div class="stat-num">${stats.totalBooks}</div><div class="stat-label">Всего книг</div></div>
        <div class="stat-card"><div class="stat-icon"><i class="fas fa-users"></i></div><div class="stat-num">${stats.totalAuthors}</div><div class="stat-label">Авторов</div></div>
        <div class="stat-card"><div class="stat-icon"><i class="fas fa-tags"></i></div><div class="stat-num">${stats.totalGenres}</div><div class="stat-label">Жанров</div></div>
        <div class="stat-card"><div class="stat-icon"><i class="fas fa-star"></i></div><div class="stat-num">${stats.avgRating}</div><div class="stat-label">Средний рейтинг</div></div>
        <div class="stat-card"><div class="stat-icon"><i class="fas fa-user"></i></div><div class="stat-num">${stats.totalUsers}</div><div class="stat-label">Пользователей</div></div>
        <div class="stat-card"><div class="stat-icon"><i class="fas fa-comment"></i></div><div class="stat-num">${stats.totalRatings}</div><div class="stat-label">Оценок</div></div>
      </div>
      ${stats.topGenres && stats.topGenres.length ? `
        <div class="section-title"><i class="fas fa-chart-bar"></i> Топ жанров</div>
        <div class="activity-list" style="margin-bottom:32px">
          ${stats.topGenres.map(g => `
            <div class="activity-item">
              <div class="a-icon"><i class="fas fa-tag"></i></div>
              <div class="a-text"><strong>${g.genre}</strong></div>
              <div style="font-weight:600">${g.count} книг</div>
            </div>
          `).join('')}
        </div>` : ''}
      <div class="section-title"><i class="fas fa-clock"></i> Последние оценки</div>
      <div class="activity-list">
        ${activity.length ? activity.map(a => `
          <div class="activity-item">
            <div class="a-icon"><i class="fas fa-star" style="color:var(--star)"></i></div>
            <div class="a-text"><strong>${a.username}</strong> оценил(а) <a href="#" onclick="navigate('book',{id:${a.bookId}})">${a.bookTitle}</a> на <strong>${a.rating}</strong></div>
            <div class="a-time">${new Date(a.createdAt+'Z').toLocaleDateString('ru-RU')}</div>
          </div>
        `).join('') : '<div class="empty-state"><i class="fas fa-clock"></i><h3>Пока нет активностей</h3></div>'}
      </div>
    `;

    container.innerHTML = html;
  } catch (err) {
    renderError(container, 'Ошибка загрузки статистики');
  }
}

function renderBookCard(book) {
  const color = getColor(book.id);
  const letter = book.title.charAt(0).toUpperCase();
  return `
    <div class="book-card" onclick="navigate('book',{id:${book.id}})">
      <button class="fav-btn ${book.isFavorite?'active':''}" onclick="event.stopPropagation();toggleFavorite(${book.id})">
        <i class="fa${book.isFavorite?'s':'r'} fa-heart"></i>
      </button>
      <div class="cover" style="background:${color}">
        <div class="cover-bg" style="background:linear-gradient(135deg,${color}dd,${color}88)"></div>
        <span class="cover-letter">${letter}</span>
      </div>
      <div class="info">
        <h3 title="${book.title.replace(/"/g,'&quot;')}">${book.title}</h3>
        <div class="author">${book.author}</div>
        <div class="meta">
          <span>${book.genre}</span>
          <span class="rating"><i class="fas fa-star"></i> ${book.rating_avg}</span>
        </div>
      </div>
    </div>`;
}

async function toggleFavorite(bookId) {
  if (!currentUser) { showAuthModal('login'); return; }
  try {
    const btn = document.querySelector(`.fav-btn[onclick*="${bookId}"]`) || document.getElementById('favBtn');
    if (!btn) return;
    const isFav = btn.classList.contains('active');
    if (isFav) {
      await api(`/favorites/${bookId}`, { method: 'DELETE' });
      btn.classList.remove('active');
      btn.innerHTML = '<i class="far fa-heart"></i>';
      if (btn.id === 'favBtn') btn.innerHTML = '<i class="far fa-heart"></i> В избранное';
      showToast('Книга удалена из избранного', 'info');
    } else {
      await api('/favorites', { method: 'POST', body: JSON.stringify({ bookId }) });
      btn.classList.add('active');
      btn.innerHTML = '<i class="fas fa-heart"></i>';
      if (btn.id === 'favBtn') btn.innerHTML = '<i class="fas fa-heart"></i> В избранном';
      showToast('Книга добавлена в избранное!', 'success');
    }
  } catch (err) {
    showToast('Ошибка', 'error');
  }
}

async function rateBook(bookId, rating) {
  if (!currentUser) { showAuthModal('login'); return; }
  try {
    const result = await api('/ratings', { method: 'POST', body: JSON.stringify({ bookId, rating }) });
    const stars = document.querySelectorAll('#rateStars i');
    stars.forEach((s, i) => {
      s.className = i < rating ? 'fas active' : 'far';
    });
    showToast(`Оценка ${rating}★ сохранена!`, 'success');
    const display = document.querySelector('.rating-display .avg');
    if (display) display.textContent = result.rating_avg;
  } catch (err) {
    showToast('Ошибка при оценке', 'error');
  }
}

function hoverStar(el, rating) {
  const stars = el.parentElement.querySelectorAll('i');
  stars.forEach((s, i) => {
    if (i < rating) s.className = 'fas hover-active';
    else s.className = 'far';
  });
}

async function resetStars(bookId) {
  if (!currentUser) return;
  try {
    const data = await api(`/ratings/${bookId}`);
    const stars = document.querySelectorAll('#rateStars i');
    stars.forEach((s, i) => {
      if (data.userRating && i < data.userRating) s.className = 'fas active';
      else s.className = 'far';
    });
  } catch {}
}

function showReadingListModal(bookId, currentStatus) {
  if (!currentUser) { showAuthModal('login'); return; }
  const statuses = [
    { value: 'want_to_read', label: 'Хочу прочитать', icon: 'fa-bookmark' },
    { value: 'reading', label: 'Читаю', icon: 'fa-book-open' },
    { value: 'finished', label: 'Прочитано', icon: 'fa-check-circle' }
  ];

  const overlay = document.createElement('div');
  overlay.className = 'random-book show';
  overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };

  overlay.innerHTML = `
    <div class="rb-card">
      <span class="rb-close" onclick="this.closest('.random-book').remove()">&times;</span>
      <h3 style="margin-bottom:16px">Добавить в список чтения</h3>
      <div style="display:flex;flex-direction:column;gap:8px">
        ${statuses.map(s => `
          <button class="btn ${currentStatus===s.value?'btn-primary':'btn-outline'}" onclick="setReadingStatus(${bookId},'${s.value}');this.closest('.random-book').remove()" style="justify-content:center;padding:12px">
            <i class="fas ${s.icon}"></i> ${s.label}
          </button>
        `).join('')}
        ${currentStatus ? `<button class="btn btn-ghost" onclick="removeReadingStatus(${bookId});this.closest('.random-book').remove()" style="justify-content:center;margin-top:4px;color:var(--danger)"><i class="fas fa-trash"></i> Удалить из списка</button>` : ''}
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
}

async function setReadingStatus(bookId, status) {
  try {
    await api('/reading-list', { method: 'POST', body: JSON.stringify({ bookId, status }) });
    showToast('Список чтения обновлён', 'success');
  } catch (err) {
    showToast('Ошибка', 'error');
  }
}

async function removeReadingStatus(bookId) {
  try {
    await api(`/reading-list/${bookId}`, { method: 'DELETE' });
    showToast('Удалено из списка чтения', 'info');
  } catch {
    showToast('Ошибка', 'error');
  }
}

async function showRandomBook() {
  try {
    const book = await api('/books/random');
    const color = getColor(book.id);
    const overlay = document.createElement('div');
    overlay.className = 'random-book show';
    overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };
    overlay.innerHTML = `
      <div class="rb-card">
        <span class="rb-close" onclick="this.closest('.random-book').remove()">&times;</span>
        <div class="rb-cover" style="background:${color}">${book.title.charAt(0).toUpperCase()}</div>
        <h2>${book.title}</h2>
        <div class="rb-author">${book.author}</div>
        <div class="rb-meta">
          <span class="tag">${book.genre}</span>
          <span class="tag">${book.language}</span>
          <span class="tag">${book.year} г.</span>
          <span class="tag"><i class="fas fa-star" style="color:var(--star)"></i> ${book.rating_avg}</span>
        </div>
        <div class="rb-desc">${book.description.substring(0, 200)}...</div>
        <button class="btn btn-primary" onclick="navigate('book',{id:${book.id}});this.closest('.random-book').remove()">
          <i class="fas fa-info-circle"></i> Подробнее
        </button>
      </div>
    `;
    document.body.appendChild(overlay);
  } catch {
    showToast('Не удалось загрузить книгу', 'error');
  }
}

// Search autocomplete
async function onSearchInput(val) {
  clearTimeout(suggestionsTimeout);
  const container = document.getElementById('suggestions');
  if (!val || val.length < 1) { container.classList.remove('show'); return; }

  suggestionsTimeout = setTimeout(async () => {
    try {
      const results = await api(`/books/search/suggestions?q=${encodeURIComponent(val)}`);
      if (!results.length) { container.classList.remove('show'); return; }
      container.innerHTML = results.map(r => `
        <div class="suggestion-item" onclick="navigate('book',{id:${r.id}});document.getElementById('suggestions').classList.remove('show');document.getElementById('searchInput').blur()">
          <i class="fas fa-book s-icon"></i>
          <div>
            <div class="s-title">${r.title}</div>
            <div class="s-author">${r.author}</div>
          </div>
        </div>
      `).join('');
      container.classList.add('show');
    } catch { container.classList.remove('show'); }
  }, 200);
}

function showSuggestions() {
  const container = document.getElementById('suggestions');
  if (container.children.length) container.classList.add('show');
}

function hideSuggestionsDelayed() {
  setTimeout(() => document.getElementById('suggestions').classList.remove('show'), 200);
}

// Auth
function showAuthModal(mode) {
  document.getElementById('authModal').classList.add('show');
  const form = document.getElementById('authForm');

  if (mode === 'login') {
    form.innerHTML = `
      <div class="auth-form">
        <h2>Вход</h2>
        <div class="form-group"><label>Имя пользователя</label><input type="text" id="loginUser" placeholder="username"></div>
        <div class="form-group"><label>Пароль</label><input type="password" id="loginPass" placeholder="••••••" onkeydown="if(event.key==='Enter')doLogin()"></div>
        <div id="loginError" class="form-error"></div>
        <button class="btn btn-primary" onclick="doLogin()">Войти</button>
        <div class="auth-switch">Нет аккаунта? <a onclick="showAuthModal('register')">Зарегистрироваться</a></div>
      </div>
    `;
  } else {
    form.innerHTML = `
      <div class="auth-form">
        <h2>Регистрация</h2>
        <div class="form-group"><label>Имя пользователя</label><input type="text" id="regUser" placeholder="username"></div>
        <div class="form-group"><label>Email</label><input type="email" id="regEmail" placeholder="email@example.com"></div>
        <div class="form-group"><label>Пароль</label><input type="password" id="regPass" placeholder="••••••" onkeydown="if(event.key==='Enter')doRegister()"></div>
        <div id="regError" class="form-error"></div>
        <button class="btn btn-primary" onclick="doRegister()">Зарегистрироваться</button>
        <div class="auth-switch">Уже есть аккаунт? <a onclick="showAuthModal('login')">Войти</a></div>
      </div>
    `;
  }
}

function closeAuthModal() { document.getElementById('authModal').classList.remove('show'); }
function closeModalOnOutside(e) { if (e.target === e.currentTarget) closeAuthModal(); }

async function doLogin() {
  const username = document.getElementById('loginUser').value;
  const password = document.getElementById('loginPass').value;
  const error = document.getElementById('loginError');
  try {
    const data = await api('/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) });
    setToken(data.token);
    currentUser = data.user;
    updateAuthUI();
    closeAuthModal();
    showToast(`Добро пожаловать, ${data.user.username}!`, 'success');
  } catch (err) {
    error.textContent = err.message;
  }
}

async function doRegister() {
  const username = document.getElementById('regUser').value;
  const email = document.getElementById('regEmail').value;
  const password = document.getElementById('regPass').value;
  const error = document.getElementById('regError');
  if (!username || !email || !password) { error.textContent = 'Заполните все поля'; return; }
  try {
    const data = await api('/auth/register', { method: 'POST', body: JSON.stringify({ username, email, password }) });
    setToken(data.token);
    currentUser = data.user;
    updateAuthUI();
    closeAuthModal();
    showToast('Регистрация успешна!', 'success');
  } catch (err) {
    error.textContent = err.message;
  }
}

function logout() {
  setToken(null);
  currentUser = null;
  updateAuthUI();
  navigate('home');
  showToast('Вы вышли из аккаунта', 'info');
}

function toggleMobileMenu() {
  let menu = document.querySelector('.mobile-menu');
  if (!menu) {
    menu = document.createElement('div');
    menu.className = 'mobile-menu';
    menu.innerHTML = `
      <a href="#" onclick="navigate('home');toggleMobileMenu()"><i class="fas fa-home"></i> Главная</a>
      <a href="#" onclick="navigate('catalog');toggleMobileMenu()"><i class="fas fa-book"></i> Каталог</a>
      <a href="#" onclick="navigate('stats');toggleMobileMenu()"><i class="fas fa-chart-bar"></i> Статистика</a>
      <div class="mobile-auth">
        ${currentUser
          ? `<button class="btn btn-ghost" onclick="navigate('profile');toggleMobileMenu()"><i class="fas fa-user"></i> ${currentUser.username}</button><button class="btn btn-ghost" onclick="logout();toggleMobileMenu()"><i class="fas fa-sign-out-alt"></i> Выйти</button>`
          : `<button class="btn btn-outline" onclick="showAuthModal('login');toggleMobileMenu()">Войти</button><button class="btn btn-primary" onclick="showAuthModal('register');toggleMobileMenu()">Регистрация</button>`
        }
      </div>
    `;
    document.body.appendChild(menu);
  }
  menu.classList.toggle('show');
}

// Init
initTheme();
checkAuth();
navigate('home');
