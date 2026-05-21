const express = require('express');
const initSqlJs = require('sql.js');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = 'library-secret-key-2024';
const DB_PATH = path.join(__dirname, 'library.db');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

let db;

function saveDb() {
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

function authMiddleware(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  try {
    req.user = jwt.verify(auth.split(' ')[1], JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

function optionalAuth(req, res, next) {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    try {
      req.user = jwt.verify(auth.split(' ')[1], JWT_SECRET);
    } catch {}
  }
  next();
}

async function initDb() {
  const SQL = await initSqlJs();
  let needsSeed = false;

  if (fs.existsSync(DB_PATH)) {
    const buffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(buffer);
    const row = db.exec("SELECT COUNT(*) as cnt FROM books");
    if (!row.length || !row[0].values.length || row[0].values[0][0] === 0) {
      needsSeed = true;
    }
  } else {
    db = new SQL.Database();
    needsSeed = true;
  }

  db.run(`CREATE TABLE IF NOT EXISTS books (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    author TEXT NOT NULL,
    genre TEXT NOT NULL,
    language TEXT NOT NULL DEFAULT 'English',
    year INTEGER,
    pages INTEGER,
    description TEXT,
    isbn TEXT,
    publisher TEXT,
    rating_avg REAL DEFAULT 0,
    rating_count INTEGER DEFAULT 0
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS favorites (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    book_id INTEGER NOT NULL,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (book_id) REFERENCES books(id),
    UNIQUE(user_id, book_id)
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS ratings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    book_id INTEGER NOT NULL,
    rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (book_id) REFERENCES books(id),
    UNIQUE(user_id, book_id)
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS reading_list (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    book_id INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'want_to_read' CHECK(status IN ('want_to_read', 'reading', 'finished')),
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (book_id) REFERENCES books(id),
    UNIQUE(user_id, book_id)
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    book_id INTEGER NOT NULL,
    review_text TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (book_id) REFERENCES books(id)
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS user_preferences (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER UNIQUE NOT NULL,
    favorite_genres TEXT DEFAULT '[]',
    favorite_authors TEXT DEFAULT '[]',
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id)
  )`);

  if (needsSeed) {
    seedBooks();
  }

  saveDb();
}

function seedBooks() {
  const genres = [
    'Fiction', 'Non-Fiction', 'Science Fiction', 'Fantasy', 'Mystery',
    'Romance', 'Thriller', 'Horror', 'Biography', 'History',
    'Science', 'Philosophy', 'Poetry', 'Adventure', 'Drama',
    'Classic', 'Young Adult', 'Self-Help', 'Travel', 'Cooking'
  ];

  const firstNames = [
    'John', 'Jane', 'Michael', 'Sarah', 'Robert', 'Emily', 'William', 'Anna',
    'James', 'Maria', 'Alexander', 'Olivia', 'Daniel', 'Sophia', 'Matthew',
    'Isabella', 'Andrew', 'Mia', 'Nicholas', 'Charlotte', 'Joseph', 'Amelia',
    'Ryan', 'Harper', 'Samuel', 'Evelyn', 'Benjamin', 'Abigail', 'Henry',
    'Ella', 'Lucas', 'Ava', 'Christopher', 'Victoria', 'Nathan', 'Grace',
    'Thomas', 'Chloe', 'Christian', 'Penelope', 'Jonathan', 'Lily', 'Aaron',
    'Hannah', 'Noah', 'Zoey', 'Dylan', 'Nora', 'Isaac', 'Eleanor', 'Ethan',
    'Clara', 'Oliver', 'Violet', 'Sebastian', 'Audrey', 'Julian', 'Naomi',
    'Adrian', 'Hazel', 'Elijah', 'Aurora', 'Miles', 'Lucy', 'Oscar', 'Stella'
  ];

  const lastNames = [
    'Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller',
    'Davis', 'Rodriguez', 'Martinez', 'Anderson', 'Wilson', 'Taylor',
    'Thomas', 'Jackson', 'White', 'Harris', 'Clark', 'Lewis', 'Walker',
    'Hall', 'Allen', 'Young', 'King', 'Wright', 'Scott', 'Green', 'Baker',
    'Adams', 'Hill', 'Campbell', 'Mitchell', 'Carter', 'Roberts', 'Turner',
    'Phillips', 'Parker', 'Evans', 'Collins', 'Stewart', 'Morris', 'Murphy',
    'Cook', 'Rogers', 'Morgan', 'Peterson', 'Cooper', 'Reed', 'Bailey',
    'Bell', 'Howard', 'Ward', 'Torres', 'Ramirez', 'Bennett', 'Wood'
  ];

  const languages = ['English', 'Russian', 'Spanish', 'French', 'German', 'Italian', 'Chinese', 'Japanese', 'Arabic', 'Portuguese'];
  const publishers = [
    'Penguin Books', 'HarperCollins', 'Random House', 'Simon & Schuster',
    'Hachette', 'Macmillan', 'Oxford University Press', 'Vintage Books',
    'Doubleday', 'Knopf', 'Scribner', 'Tor Books', 'Ace Books',
    'Bantam Books', 'Ballantine Books', 'Grove Press', 'Little, Brown and Co.',
    'Bloomsbury', 'Scholastic', 'Alfred A. Knopf'
  ];

  const titleTemplates = [
    (a, b) => `The ${a} ${b}`,
    (a, b) => `The ${b} of ${a}`,
    (a, b) => `${a} and ${b}`,
    (a, b) => `${a}'s ${b}`,
    (a, b) => `A ${a} ${b}`,
    (a, b) => `The ${b} in the ${a}`,
    (a) => `${a} Dreams`,
    (a) => `Beyond the ${a}`,
    (a, b) => `When ${a} Met ${b}`,
    (a, b) => `${a} of ${b}`,
    (a) => `The ${a} Code`,
    (a, b) => `The ${a} and the ${b}`,
    (a) => `Return to ${a}`,
    (a) => `The Last ${a}`,
    (a, b) => `${a} Rising`
  ];

  const adj1 = ['Last', 'Lost', 'Hidden', 'Silent', 'Forgotten', 'Secret', 'Ancient', 'Eternal', 'Crimson', 'Golden', 'Silver', 'Shadow', 'Broken', 'Distant', 'Final', 'Rising', 'Fallen', 'Dark', 'Bright', 'Empty', 'Wandering', 'Burning', 'Frozen', 'Shattered', 'Whispering'];
  const nouns1 = ['Kingdom', 'Garden', 'River', 'Mountain', 'Forest', 'Ocean', 'City', 'Castle', 'Tower', 'Bridge', 'Door', 'Mirror', 'Library', 'Star', 'World', 'Dream', 'Flame', 'Storm', 'Shadow', 'Light', 'Crown', 'Sword', 'Stone', 'Heart', 'Wind'];
  const nouns2 = ['Time', 'Fate', 'Memory', 'Night', 'Blood', 'Fire', 'Ice', 'Soul', 'Truth', 'Power', 'Love', 'War', 'Peace', 'Hope', 'Fear', 'Darkness', 'Light', 'Honor', 'Glory', 'Destiny'];

  const descriptions = [
    'A captivating journey through ${a} that will keep readers on the edge of their seats.',
    'In this stunning work, ${auth} explores themes of ${t1} and ${t2} with unparalleled depth.',
    'A thought-provoking novel that challenges perceptions and delivers a powerful narrative about ${t1}.',
    'A beautifully written story set in ${s}, full of intrigue and emotional resonance.',
    'An unforgettable tale that combines brilliant storytelling with profound insights about ${t1}.',
    'Readers will be drawn into this gripping story of ${t1}, ${t2}, and unexpected discoveries.',
    'A remarkable work that transcends genres, offering a unique perspective on ${t1} and human nature.',
    'This masterful novel weaves together ${t1} and ${t2} in a narrative that is both thrilling and moving.',
    'A book that has captivated millions with its rich characters and compelling plot exploring ${t1}.',
    'An extraordinary narrative that pushes boundaries and redefines storytelling conventions.',
    'A story filled with ${adj} characters and ${adj2} twists that will leave you breathless.',
    'This novel is a masterful blend of ${t1} and ${t2} that creates something truly unique.',
    'A ${adj} and thought-provoking work that examines ${t1} through a fresh lens.',
    'A powerful tale of redemption, courage, and the transformative power of ${t1}.',
    'Gripping fiction that explores the complexities of ${t1} in a rapidly changing world.',
    'An immersive reading experience that transports you to ${s} and keeps you turning pages.',
    'A masterfully crafted story that illuminates the depths of ${t1} and the resilience of the human spirit.'
  ];

  const settings = ['a small coastal town', 'a bustling metropolis', 'a distant planet', 'a magical realm', 'post-war Europe', 'ancient Japan', 'modern-day New York', 'a dystopian future', 'Victorian England', 'a remote island', 'the Arctic wilderness', 'a space station', 'a medieval village', '1920s Paris', 'a underground city'];
  const themes = ['love', 'loss', 'redemption', 'power', 'identity', 'freedom', 'justice', 'betrayal', 'ambition', 'forgiveness', 'courage', 'sacrifice', 'discovery', 'transformation', 'survival'];

  const adjectives = ['vivid', 'complex', 'haunting', 'lyrical', 'gripping', 'poignant', 'riveting', 'spellbinding', 'evocative', 'compelling', 'masterful', 'stunning', 'powerful', 'unforgettable', 'mesmerizing'];

  const usedTitles = new Set();

  db.run("BEGIN TRANSACTION");

  for (let i = 0; i < 200; i++) {
    let title;
    let attempts = 0;
    do {
      const tpl = titleTemplates[Math.floor(Math.random() * titleTemplates.length)];
      if (tpl.length === 2) {
        const w1 = adj1[Math.floor(Math.random() * adj1.length)];
        const w2 = nouns1[Math.floor(Math.random() * nouns1.length)];
        title = tpl(w1, w2);
      } else {
        const w = nouns1[Math.floor(Math.random() * nouns1.length)];
        title = tpl(w);
      }
      attempts++;
    } while (usedTitles.has(title) && attempts < 50);
    usedTitles.add(title);

    const firstName = firstNames[Math.floor(Math.random() * firstNames.length)];
    const lastName = lastNames[Math.floor(Math.random() * lastNames.length)];
    const author = `${firstName} ${lastName}`;
    const genre = genres[Math.floor(Math.random() * genres.length)];
    const language = languages[Math.floor(Math.random() * languages.length)];
    const year = Math.floor(Math.random() * 125) + 1900;
    const pages = Math.floor(Math.random() * 600) + 80;
    const publisher = publishers[Math.floor(Math.random() * publishers.length)];
    const isbn = `978-${String(Math.floor(Math.random() * 10000000000)).padStart(10, '0')}`;

    const setting = settings[Math.floor(Math.random() * settings.length)];
    const t1 = themes[Math.floor(Math.random() * themes.length)];
    const t2 = themes[Math.floor(Math.random() * themes.length)];
    const adj = adjectives[Math.floor(Math.random() * adjectives.length)];
    const adj2 = adjectives[Math.floor(Math.random() * adjectives.length)];
    const s = setting;

    const descTemplate = descriptions[Math.floor(Math.random() * descriptions.length)];
    const description = descTemplate
      .replace('${g}', genre.toLowerCase())
      .replace('${auth}', author)
      .replace('${t1}', t1)
      .replace('${t2}', t2)
      .replace('${adj}', adj)
      .replace('${adj2}', adj2)
      .replace('${s}', s)
      .replace('${a}', nouns2[Math.floor(Math.random() * nouns2.length)].toLowerCase());

    const ratingCount = Math.floor(Math.random() * 500) + 1;
    const ratingAvg = Math.round((Math.random() * 4 + 1) * 10) / 10;

    db.run(`INSERT INTO books (title, author, genre, language, year, pages, description, isbn, publisher, rating_avg, rating_count) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [title, author, genre, language, year, pages, description, isbn, publisher, ratingAvg, ratingCount]);
  }

  db.run("COMMIT");
}

app.get('/api/books', (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;
    const { genre, author, language, search, sort, minRating } = req.query;

    let where = [];
    let params = [];

    if (search) {
      where.push("(title LIKE ? OR author LIKE ?)");
      params.push(`%${search}%`, `%${search}%`);
    }
    if (genre) {
      where.push("genre = ?");
      params.push(genre);
    }
    if (author) {
      where.push("author LIKE ?");
      params.push(`%${author}%`);
    }
    if (language) {
      where.push("language = ?");
      params.push(language);
    }
    if (minRating) {
      where.push("rating_avg >= ?");
      params.push(parseFloat(minRating));
    }

    const whereClause = where.length ? "WHERE " + where.join(" AND ") : "";

    let orderBy = "ORDER BY id DESC";
    if (sort === 'rating') orderBy = "ORDER BY rating_avg DESC";
    if (sort === 'title') orderBy = "ORDER BY title ASC";
    if (sort === 'year') orderBy = "ORDER BY year DESC";
    if (sort === 'pages') orderBy = "ORDER BY pages ASC";

    const countResult = db.exec(`SELECT COUNT(*) as total FROM books ${whereClause}`, params);
    const total = countResult[0].values[0][0];

    const query = `SELECT * FROM books ${whereClause} ${orderBy} LIMIT ? OFFSET ?`;
    const books = db.exec(query, [...params, limit, offset]);

    const columns = ['id', 'title', 'author', 'genre', 'language', 'year', 'pages', 'description', 'isbn', 'publisher', 'rating_avg', 'rating_count'];
    const result = books[0] ? books[0].values.map(row => {
      const obj = {};
      columns.forEach((col, idx) => obj[col] = row[idx]);
      return obj;
    }) : [];

    res.json({
      books: result,
      total,
      page,
      totalPages: Math.ceil(total / limit)
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/books/search/suggestions', (req, res) => {
  try {
    const q = req.query.q;
    if (!q || q.length < 1) return res.json([]);

    const result = db.exec(
      "SELECT id, title, author FROM books WHERE title LIKE ? OR author LIKE ? LIMIT 10",
      [`%${q}%`, `%${q}%`]
    );

    const columns = ['id', 'title', 'author'];
    const suggestions = result[0] ? result[0].values.map(row => {
      const obj = {};
      columns.forEach((col, idx) => obj[col] = row[idx]);
      return obj;
    }) : [];

    res.json(suggestions);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/books/featured', (req, res) => {
  try {
    const result = db.exec(
      "SELECT * FROM books ORDER BY rating_avg DESC, rating_count DESC LIMIT 8"
    );
    const columns = ['id', 'title', 'author', 'genre', 'language', 'year', 'pages', 'description', 'isbn', 'publisher', 'rating_avg', 'rating_count'];
    const books = result[0] ? result[0].values.map(row => {
      const obj = {};
      columns.forEach((col, idx) => obj[col] = row[idx]);
      return obj;
    }) : [];
    res.json(books);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/books/random', (req, res) => {
  try {
    const result = db.exec("SELECT * FROM books ORDER BY RANDOM() LIMIT 1");
    if (!result[0] || !result[0].values.length) {
      return res.status(404).json({ error: 'No books found' });
    }
    const columns = ['id', 'title', 'author', 'genre', 'language', 'year', 'pages', 'description', 'isbn', 'publisher', 'rating_avg', 'rating_count'];
    const row = result[0].values[0];
    const book = {};
    columns.forEach((col, idx) => book[col] = row[idx]);
    res.json(book);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/books/genres', (req, res) => {
  try {
    const result = db.exec("SELECT DISTINCT genre FROM books ORDER BY genre");
    const genres = result[0] ? result[0].values.map(r => r[0]) : [];
    res.json(genres);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/books/languages', (req, res) => {
  try {
    const result = db.exec("SELECT DISTINCT language FROM books ORDER BY language");
    const languages = result[0] ? result[0].values.map(r => r[0]) : [];
    res.json(languages);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/books/:id', (req, res) => {
  try {
    const result = db.exec("SELECT * FROM books WHERE id = ?", [req.params.id]);
    if (!result[0] || !result[0].values.length) {
      return res.status(404).json({ error: 'Book not found' });
    }
    const columns = ['id', 'title', 'author', 'genre', 'language', 'year', 'pages', 'description', 'isbn', 'publisher', 'rating_avg', 'rating_count'];
    const row = result[0].values[0];
    const book = {};
    columns.forEach((col, idx) => book[col] = row[idx]);

    const similar = db.exec(
      "SELECT * FROM books WHERE (genre = ? OR author = ?) AND id != ? ORDER BY RANDOM() LIMIT 4",
      [book.genre, book.author, book.id]
    );
    book.similar = similar[0] ? similar[0].values.map(r => {
      const obj = {};
      columns.forEach((col, idx) => obj[col] = r[idx]);
      return obj;
    }) : [];

    if (req.user) {
      const fav = db.exec("SELECT id FROM favorites WHERE user_id = ? AND book_id = ?", [req.user.id, book.id]);
      book.isFavorite = fav[0] && fav[0].values.length > 0;

      const rl = db.exec("SELECT status FROM reading_list WHERE user_id = ? AND book_id = ?", [req.user.id, book.id]);
      book.readingStatus = rl[0] && rl[0].values.length > 0 ? rl[0].values[0][0] : null;

      const userRating = db.exec("SELECT rating FROM ratings WHERE user_id = ? AND book_id = ?", [req.user.id, book.id]);
      book.userRating = userRating[0] && userRating[0].values.length > 0 ? userRating[0].values[0][0] : null;
    } else {
      book.isFavorite = false;
      book.readingStatus = null;
      book.userRating = null;
    }

    res.json(book);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/auth/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;
    if (!username || !email || !password) {
      return res.status(400).json({ error: 'All fields are required' });
    }
    if (password.length < 4) {
      return res.status(400).json({ error: 'Password must be at least 4 characters' });
    }

    const existing = db.exec("SELECT id FROM users WHERE username = ? OR email = ?", [username, email]);
    if (existing[0] && existing[0].values.length > 0) {
      return res.status(400).json({ error: 'Username or email already exists' });
    }

    const hashed = await bcrypt.hash(password, 10);
    db.run("INSERT INTO users (username, email, password) VALUES (?, ?, ?)", [username, email, hashed]);
    saveDb();

    const user = db.exec("SELECT id, username, email, created_at FROM users WHERE username = ?", [username]);
    const uid = user[0].values[0][0];
    const token = jwt.sign({ id: uid, username }, JWT_SECRET, { expiresIn: '7d' });

    res.json({ token, user: { id: uid, username, email } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    const result = db.exec("SELECT * FROM users WHERE username = ?", [username]);
    if (!result[0] || !result[0].values.length) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const row = result[0].values[0];
    const user = { id: row[0], username: row[1], email: row[2], password: row[3], created_at: row[4] };

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user: { id: user.id, username: user.username, email: user.email } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/auth/me', authMiddleware, (req, res) => {
  const result = db.exec("SELECT id, username, email, created_at FROM users WHERE id = ?", [req.user.id]);
  if (!result[0] || !result[0].values.length) {
    return res.status(404).json({ error: 'User not found' });
  }
  const row = result[0].values[0];
  res.json({ id: row[0], username: row[1], email: row[2], created_at: row[3] });
});

app.get('/api/favorites', authMiddleware, (req, res) => {
  try {
    const result = db.exec(
      `SELECT b.*, f.created_at as favorited_at
       FROM favorites f
       JOIN books b ON f.book_id = b.id
       WHERE f.user_id = ?
       ORDER BY f.created_at DESC`,
      [req.user.id]
    );
    const columns = ['id', 'title', 'author', 'genre', 'language', 'year', 'pages', 'description', 'isbn', 'publisher', 'rating_avg', 'rating_count', 'favorited_at'];
    const books = result[0] ? result[0].values.map(row => {
      const obj = {};
      columns.forEach((col, idx) => obj[col] = row[idx]);
      return obj;
    }) : [];
    res.json(books);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/favorites', authMiddleware, (req, res) => {
  try {
    const { bookId } = req.body;
    db.run("INSERT OR IGNORE INTO favorites (user_id, book_id) VALUES (?, ?)", [req.user.id, bookId]);
    saveDb();
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.delete('/api/favorites/:bookId', authMiddleware, (req, res) => {
  try {
    db.run("DELETE FROM favorites WHERE user_id = ? AND book_id = ?", [req.user.id, req.params.bookId]);
    saveDb();
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/ratings', authMiddleware, (req, res) => {
  try {
    const { bookId, rating } = req.body;
    if (!bookId || !rating || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Invalid rating (1-5)' });
    }

    db.run(
      "INSERT OR REPLACE INTO ratings (user_id, book_id, rating, created_at) VALUES (?, ?, ?, COALESCE((SELECT created_at FROM ratings WHERE user_id = ? AND book_id = ?), datetime('now')))",
      [req.user.id, bookId, rating, req.user.id, bookId]
    );

    const stats = db.exec(
      "SELECT AVG(rating) as avg, COUNT(*) as cnt FROM ratings WHERE book_id = ?",
      [bookId]
    );
    const newAvg = Math.round((stats[0].values[0][0] || rating) * 10) / 10;
    const newCnt = stats[0].values[0][1] || 1;

    db.run("UPDATE books SET rating_avg = ?, rating_count = ? WHERE id = ?", [newAvg, newCnt, bookId]);
    saveDb();

    res.json({ rating_avg: newAvg, rating_count: newCnt });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/ratings/:bookId', optionalAuth, (req, res) => {
  try {
    const stats = db.exec(
      "SELECT AVG(rating) as avg, COUNT(*) as cnt FROM ratings WHERE book_id = ?",
      [req.params.bookId]
    );
    const ratingAvg = stats[0] ? Math.round((stats[0].values[0][0] || 0) * 10) / 10 : 0;
    const ratingCount = stats[0] ? stats[0].values[0][1] || 0 : 0;

    let userRating = null;
    if (req.user) {
      const ur = db.exec("SELECT rating FROM ratings WHERE user_id = ? AND book_id = ?", [req.user.id, req.params.bookId]);
      if (ur[0] && ur[0].values.length) userRating = ur[0].values[0][0];
    }

    const distribution = db.exec(
      "SELECT rating, COUNT(*) as cnt FROM ratings WHERE book_id = ? GROUP BY rating ORDER BY rating DESC",
      [req.params.bookId]
    );

    const dist = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    if (distribution[0]) {
      distribution[0].values.forEach(r => { dist[r[0]] = r[1]; });
    }

    res.json({ ratingAvg, ratingCount, userRating, distribution: dist });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/reading-list', authMiddleware, (req, res) => {
  try {
    const result = db.exec(
      `SELECT b.*, rl.status, rl.created_at as added_at
       FROM reading_list rl
       JOIN books b ON rl.book_id = b.id
       WHERE rl.user_id = ?
       ORDER BY rl.created_at DESC`,
      [req.user.id]
    );
    const columns = ['id', 'title', 'author', 'genre', 'language', 'year', 'pages', 'description', 'isbn', 'publisher', 'rating_avg', 'rating_count', 'status', 'added_at'];
    const books = result[0] ? result[0].values.map(row => {
      const obj = {};
      columns.forEach((col, idx) => obj[col] = row[idx]);
      return obj;
    }) : [];
    res.json(books);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/reading-list', authMiddleware, (req, res) => {
  try {
    const { bookId, status } = req.body;
    if (!bookId) return res.status(400).json({ error: 'bookId is required' });
    const s = status || 'want_to_read';
    db.run(
      "INSERT OR REPLACE INTO reading_list (user_id, book_id, status, created_at) VALUES (?, ?, ?, COALESCE((SELECT created_at FROM reading_list WHERE user_id = ? AND book_id = ?), datetime('now')))",
      [req.user.id, bookId, s, req.user.id, bookId]
    );
    saveDb();
    res.json({ success: true, status: s });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.put('/api/reading-list/:bookId', authMiddleware, (req, res) => {
  try {
    const { status } = req.body;
    if (!status || !['want_to_read', 'reading', 'finished'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }
    db.run("UPDATE reading_list SET status = ? WHERE user_id = ? AND book_id = ?", [status, req.user.id, req.params.bookId]);
    saveDb();
    res.json({ success: true, status });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.delete('/api/reading-list/:bookId', authMiddleware, (req, res) => {
  try {
    db.run("DELETE FROM reading_list WHERE user_id = ? AND book_id = ?", [req.user.id, req.params.bookId]);
    saveDb();
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/stats', (req, res) => {
  try {
    const totalBooks = db.exec("SELECT COUNT(*) as cnt FROM books")[0].values[0][0];
    const totalGenres = db.exec("SELECT COUNT(DISTINCT genre) as cnt FROM books")[0].values[0][0];
    const totalAuthors = db.exec("SELECT COUNT(DISTINCT author) as cnt FROM books")[0].values[0][0];
    const totalUsers = db.exec("SELECT COUNT(*) as cnt FROM users")[0].values[0][0];
    const totalRatings = db.exec("SELECT COUNT(*) as cnt FROM ratings")[0].values[0][0];
    const avgRating = db.exec("SELECT ROUND(AVG(rating_avg), 1) as avg FROM books")[0].values[0][0] || 0;

    const topGenres = db.exec(
      "SELECT genre, COUNT(*) as cnt FROM books GROUP BY genre ORDER BY cnt DESC LIMIT 5"
    );
    const genres = topGenres[0] ? topGenres[0].values.map(r => ({ genre: r[0], count: r[1] })) : [];

    const latestBooks = db.exec(
      "SELECT title, year FROM books ORDER BY year DESC LIMIT 5"
    );
    const latest = latestBooks[0] ? latestBooks[0].values.map(r => ({ title: r[0], year: r[1] })) : [];

    res.json({
      totalBooks,
      totalGenres,
      totalAuthors,
      totalUsers,
      totalRatings,
      avgRating,
      topGenres: genres,
      latestBooks: latest
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/activity', (req, res) => {
  try {
    const recentRatings = db.exec(
      `SELECT r.rating, r.created_at, b.title, b.id as book_id, u.username
       FROM ratings r
       JOIN books b ON r.book_id = b.id
       JOIN users u ON r.user_id = u.id
       ORDER BY r.created_at DESC LIMIT 10`
    );
    const activity = recentRatings[0] ? recentRatings[0].values.map(r => ({
      type: 'rating',
      username: r[4],
      bookTitle: r[2],
      bookId: r[3],
      rating: r[0],
      createdAt: r[1]
    })) : [];
    res.json(activity);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Reviews API
app.post('/api/reviews', authMiddleware, (req, res) => {
  try {
    const { bookId, reviewText } = req.body;
    if (!bookId || !reviewText || reviewText.trim().length < 10) {
      return res.status(400).json({ error: 'Review must be at least 10 characters' });
    }
    
    db.run("INSERT INTO reviews (user_id, book_id, review_text) VALUES (?, ?, ?)", 
      [req.user.id, bookId, reviewText.trim()]);
    saveDb();
    
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/reviews/:bookId', (req, res) => {
  try {
    const result = db.exec(
      `SELECT r.review_text, r.created_at, u.username, r.id as review_id
       FROM reviews r
       JOIN users u ON r.user_id = u.id
       WHERE r.book_id = ?
       ORDER BY r.created_at DESC`,
      [req.params.bookId]
    );
    const reviews = result[0] ? result[0].values.map(row => ({
      id: row[3],
      reviewText: row[0],
      createdAt: row[1],
      username: row[2]
    })) : [];
    res.json(reviews);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.delete('/api/reviews/:id', authMiddleware, (req, res) => {
  try {
    db.run("DELETE FROM reviews WHERE id = ? AND user_id = ?", [req.params.id, req.user.id]);
    saveDb();
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// User preferences API
app.get('/api/preferences', authMiddleware, (req, res) => {
  try {
    const result = db.exec("SELECT favorite_genres, favorite_authors FROM user_preferences WHERE user_id = ?", [req.user.id]);
    if (result[0] && result[0].values.length > 0) {
      res.json({ 
        favoriteGenres: JSON.parse(result[0].values[0][0] || '[]'),
        favoriteAuthors: JSON.parse(result[0].values[0][1] || '[]')
      });
    } else {
      res.json({ favoriteGenres: [], favoriteAuthors: [] });
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.put('/api/preferences', authMiddleware, (req, res) => {
  try {
    const { favoriteGenres, favoriteAuthors } = req.body;
    db.run(`INSERT OR REPLACE INTO user_preferences (user_id, favorite_genres, favorite_authors) 
            VALUES (?, ?, ?)`, 
      [req.user.id, JSON.stringify(favoriteGenres || []), JSON.stringify(favoriteAuthors || [])]);
    saveDb();
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Book recommendations based on user preferences
app.get('/api/books/recommendations', authMiddleware, (req, res) => {
  try {
    const prefs = db.exec("SELECT favorite_genres, favorite_authors FROM user_preferences WHERE user_id = ?", [req.user.id]);
    let where = [];
    let params = [];
    
    if (prefs[0] && prefs[0].values.length > 0) {
      const genres = JSON.parse(prefs[0].values[0][0] || '[]');
      const authors = JSON.parse(prefs[0].values[0][1] || '[]');
      
      if (genres.length > 0) {
        const genrePlaceholders = genres.map(() => '?').join(',');
        where.push(`genre IN (${genrePlaceholders})`);
        params.push(...genres);
      }
      if (authors.length > 0) {
        const authorPlaceholders = authors.map(() => '?').join(',');
        where.push(`author IN (${authorPlaceholders})`);
        params.push(...authors);
      }
    }
    
    const whereClause = where.length > 0 ? 'WHERE ' + where.join(' OR ') : '';
    const result = db.exec(`SELECT * FROM books ${whereClause} ORDER BY RANDOM() LIMIT 10`, params);
    
    const columns = ['id', 'title', 'author', 'genre', 'language', 'year', 'pages', 'description', 'isbn', 'publisher', 'rating_avg', 'rating_count'];
    const books = result[0] ? result[0].values.map(row => {
      const obj = {};
      columns.forEach((col, idx) => obj[col] = row[idx]);
      return obj;
    }) : [];
    
    res.json(books);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

async function start() {
  await initDb();
  app.listen(PORT, () => {
    console.log(`Library server running at http://localhost:${PORT}`);
  });
}

start();
