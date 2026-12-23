// SQLite база (node:sqlite, бе вобастагии беруна)
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA synchronous = NORMAL;   -- бо WAL бехатар ва чанд маротиба тезтар
PRAGMA busy_timeout = 5000;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  login TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  pass_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('teacher','student','parent')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS groups (
  id INTEGER PRIMARY KEY,
  teacher_id INTEGER NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  invite_code TEXT UNIQUE NOT NULL,
  start_date TEXT NOT NULL,          -- YYYY-MM-DD (Душанбе)
  lesson_time TEXT NOT NULL,         -- HH:MM (Душанбе)
  weekdays TEXT NOT NULL,            -- '1,2,3,4,5,6' (1=душанбе)
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS group_members (
  group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('pending','active')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (group_id, user_id)
);

CREATE TABLE IF NOT EXISTS problems (
  id INTEGER PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  owner_id INTEGER REFERENCES users(id),
  topic TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  current_version INTEGER NOT NULL DEFAULT 0,  -- 0 = ҳанӯз нашр нашудааст
  draft TEXT,                                   -- JSON-и таҳрири нашрнашуда
  practice_tags TEXT NOT NULL DEFAULT '[]'      -- барои кадом тамғаҳо машқ аст
);

CREATE TABLE IF NOT EXISTS problem_versions (
  id INTEGER PRIMARY KEY,
  problem_id INTEGER NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  data TEXT NOT NULL,                -- JSON: title, level, statement, ..., tests, solution
  published_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (problem_id, version)
);

CREATE TABLE IF NOT EXISTS lesson_templates (
  id INTEGER PRIMARY KEY,
  owner_id INTEGER REFERENCES users(id),
  title TEXT NOT NULL,
  topic TEXT NOT NULL,
  steps TEXT NOT NULL,               -- JSON
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS lessons (
  id INTEGER PRIMARY KEY,
  group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  number INTEGER NOT NULL,
  title TEXT NOT NULL,
  topic TEXT NOT NULL,
  scheduled_at TEXT NOT NULL,        -- UTC ISO
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','live','finished')),
  started_at TEXT,
  ended_at TEXT,
  homework_problem_ids TEXT NOT NULL DEFAULT '[]'   -- пешниҳоди вазифаи хонагӣ
);

CREATE TABLE IF NOT EXISTS lesson_steps (
  id INTEGER PRIMARY KEY,
  lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('predict','problem','quiz')),
  title TEXT NOT NULL,
  payload TEXT NOT NULL DEFAULT '{}',
  problem_id INTEGER REFERENCES problems(id),
  skipped INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS step_responses (
  id INTEGER PRIMARY KEY,
  step_id INTEGER NOT NULL REFERENCES lesson_steps(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id),
  answer TEXT NOT NULL,
  correct INTEGER,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (step_id, user_id)
);

-- Ҳосили иҷрои воқеии коди қадами «Пешгӯӣ кун» (як бор иҷро, кэш)
CREATE TABLE IF NOT EXISTS predict_outputs (
  step_id INTEGER PRIMARY KEY REFERENCES lesson_steps(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  stdout TEXT,
  detail TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Нусхаи машқӣ (draft) — алоҳида аз кӯшишҳо
CREATE TABLE IF NOT EXISTS drafts (
  user_id INTEGER NOT NULL REFERENCES users(id),
  problem_id INTEGER NOT NULL REFERENCES problems(id),
  code TEXT NOT NULL,
  stdin TEXT NOT NULL DEFAULT '',
  rev INTEGER NOT NULL DEFAULT 1,
  device TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (user_id, problem_id)
);

-- Нусхаҳое, ки ҳангоми ихтилоф нигоҳ дошта шуданд (ҳеҷ чиз гум намешавад)
CREATE TABLE IF NOT EXISTS draft_conflicts (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL,
  problem_id INTEGER NOT NULL,
  code TEXT NOT NULL,
  device TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Кӯшиши фиристодашуда: нусхаи дақиқи код дар лаҳзаи фиристодан
CREATE TABLE IF NOT EXISTS submissions (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  problem_id INTEGER NOT NULL REFERENCES problems(id),
  problem_version INTEGER NOT NULL,
  number INTEGER NOT NULL,                 -- рақами кӯшиш барои ин шогирд/масъала
  lesson_id INTEGER REFERENCES lessons(id),
  assignment_id INTEGER,
  code TEXT NOT NULL,
  client_token TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','done')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (user_id, client_token)
);

-- Натиҷаи баҳогузорӣ — алоҳида аз кӯшиш
CREATE TABLE IF NOT EXISTS gradings (
  submission_id INTEGER PRIMARY KEY REFERENCES submissions(id) ON DELETE CASCADE,
  verdict TEXT NOT NULL,   -- AC WA CE RE TLE MLE OLE SE
  passed INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  failed_tags TEXT NOT NULL DEFAULT '[]',
  details TEXT NOT NULL DEFAULT '{}',
  driver TEXT,
  finished_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Шарҳи устод ба сатри муайяни як кӯшиш
CREATE TABLE IF NOT EXISTS comments (
  id INTEGER PRIMARY KEY,
  submission_id INTEGER NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  author_id INTEGER NOT NULL REFERENCES users(id),
  line INTEGER NOT NULL,
  text TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS help_requests (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  group_id INTEGER NOT NULL REFERENCES groups(id),
  lesson_id INTEGER REFERENCES lessons(id),
  problem_id INTEGER REFERENCES problems(id),
  submission_id INTEGER REFERENCES submissions(id),
  question TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','taken','done')),
  taken_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  done_at TEXT
);

CREATE TABLE IF NOT EXISTS assignments (
  id INTEGER PRIMARY KEY,
  group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  lesson_id INTEGER REFERENCES lessons(id),
  title TEXT NOT NULL,
  problem_ids TEXT NOT NULL,      -- JSON
  due_at TEXT NOT NULL,           -- UTC ISO
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS projector_state (
  lesson_id INTEGER PRIMARY KEY REFERENCES lessons(id) ON DELETE CASCADE,
  content TEXT NOT NULL,          -- JSON-и аллакай тозашуда
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);

-- Имтиҳон: вайронкуниҳо (нусхабардорӣ, рафтан ба равзанаи дигар). 3 → блок; танҳо устод мекушояд.
CREATE TABLE IF NOT EXISTS exam_violations (
  lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  count INTEGER NOT NULL DEFAULT 0,
  blocked INTEGER NOT NULL DEFAULT 0,
  last_type TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (lesson_id, user_id)
);
CREATE TABLE IF NOT EXISTS exam_events (
  id INTEGER PRIMARY KEY,
  lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Журнал (CRM): маълумоти шогирд барои устод. Шогирд инро намебинад.
CREATE TABLE IF NOT EXISTS student_info (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  phone TEXT NOT NULL DEFAULT '',
  father_name TEXT NOT NULL DEFAULT '',
  father_phone TEXT NOT NULL DEFAULT '',
  mother_name TEXT NOT NULL DEFAULT '',
  mother_phone TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
-- Ҳозирӣ дар ҳар рӯз: омад, дер омад, наомад, бо сабаби узрнок
CREATE TABLE IF NOT EXISTS attendance (
  lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('present','late','absent','excused')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (lesson_id, user_id)
);

-- Хол барои ҳар рӯз (0–5), бонуси ҳафта ва шарҳҳои устод (ғоибӣ, дермонӣ…)
CREATE TABLE IF NOT EXISTS day_scores (
  lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  score INTEGER NOT NULL CHECK (score BETWEEN 0 AND 1000),
  PRIMARY KEY (lesson_id, user_id)
);
CREATE TABLE IF NOT EXISTS week_bonus (
  group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  week INTEGER NOT NULL,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  bonus INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (group_id, week, user_id)
);
CREATE TABLE IF NOT EXISTS copy_flags (
  id INTEGER PRIMARY KEY,
  problem_id INTEGER NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
  group_id INTEGER REFERENCES groups(id) ON DELETE CASCADE,
  teacher_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_a INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_b INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sub_a INTEGER NOT NULL, sub_b INTEGER NOT NULL,
  kind TEXT NOT NULL DEFAULT 'same',
  exam_lesson INTEGER,
  status TEXT NOT NULL DEFAULT 'new',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (problem_id, user_a, user_b)
);
CREATE TABLE IF NOT EXISTS teacher_settings (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  cert TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS lesson_feedback (
  lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mood INTEGER NOT NULL CHECK (mood BETWEEN 1 AND 3),
  text TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (lesson_id, user_id)
);
CREATE TABLE IF NOT EXISTS journal_comments (
  id INTEGER PRIMARY KEY,
  lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'other',
  text TEXT NOT NULL DEFAULT '',
  late_min INTEGER,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX IF NOT EXISTS idx_sub_user_problem ON submissions(user_id, problem_id);
CREATE INDEX IF NOT EXISTS idx_sub_lesson ON submissions(lesson_id);
CREATE INDEX IF NOT EXISTS idx_help_group ON help_requests(group_id, status);
CREATE INDEX IF NOT EXISTS idx_exam_ev ON exam_events(lesson_id, user_id, id);
-- Барои ҳазорҳо шогирд: бе инҳо ҳар саҳифа тамоми ҷадвалро мехонд
CREATE INDEX IF NOT EXISTS idx_member_user ON group_members(user_id, status);
CREATE INDEX IF NOT EXISTS idx_lessons_group ON lessons(group_id, scheduled_at);
CREATE INDEX IF NOT EXISTS idx_steps_lesson ON lesson_steps(lesson_id, position);
CREATE INDEX IF NOT EXISTS idx_groups_teacher ON groups(teacher_id);
CREATE INDEX IF NOT EXISTS idx_sub_problem ON submissions(problem_id, user_id);
CREATE INDEX IF NOT EXISTS idx_sub_status ON submissions(status) WHERE status != 'done';
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_comments_sub ON comments(submission_id);
CREATE INDEX IF NOT EXISTS idx_help_user ON help_requests(user_id, status);
CREATE INDEX IF NOT EXISTS idx_assign_group ON assignments(group_id, due_at);
CREATE INDEX IF NOT EXISTS idx_exam_user ON exam_violations(user_id);
CREATE INDEX IF NOT EXISTS idx_att_user ON attendance(user_id);
CREATE INDEX IF NOT EXISTS idx_copy_teacher ON copy_flags(teacher_id, status);
CREATE INDEX IF NOT EXISTS idx_conflicts_user ON draft_conflicts(user_id, problem_id);
CREATE INDEX IF NOT EXISTS idx_jcomm_lesson ON journal_comments(lesson_id, user_id);
`;

export function openDb(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // Папкаи база танҳо барои сервер: барномаи шогирд (корбари nobody) онро хонда наметавонад
  try { fs.chmodSync(path.dirname(file), 0o700); } catch {}
  const db = new DatabaseSync(file);
  try { fs.chmodSync(file, 0o600); } catch {}
  db.exec(SCHEMA);
  // Муҳоҷират: сохтори «ҳафта → рӯз → маҷмӯаҳо»
  const cols = db.prepare('PRAGMA table_info(lessons)').all().map(c => c.name);
  if (!cols.includes('kind')) db.exec("ALTER TABLE lessons ADD COLUMN kind TEXT NOT NULL DEFAULT 'lesson'");
  if (!cols.includes('opened')) db.exec('ALTER TABLE lessons ADD COLUMN opened INTEGER NOT NULL DEFAULT 0');
  if (!cols.includes('extra_problem_ids')) db.exec("ALTER TABLE lessons ADD COLUMN extra_problem_ids TEXT NOT NULL DEFAULT '[]'");
  // Кай бори аввал кушода шуд (рӯз пас аз пӯшидан ҳам «гузашта» ҳисоб мешавад — барои холи ҳафта)
  // Вақти имтиҳон: устод оғоз ва анҷомро мегузорад (UTC ISO)
  const tcols = db.prepare('PRAGMA table_info(teacher_settings)').all().map(c => c.name);
  if (tcols.length && !tcols.includes('tg_chat')) { db.exec('ALTER TABLE teacher_settings ADD COLUMN tg_chat TEXT'); db.exec('ALTER TABLE teacher_settings ADD COLUMN tg_code TEXT'); }
  // Холи ҳадди аксари рӯз (имтиҳон: масалан 15 ё 20; пешфарз 5)
  if (!cols.includes('max_score')) db.exec('ALTER TABLE lessons ADD COLUMN max_score INTEGER');
  const dsql = db.prepare("SELECT sql FROM sqlite_master WHERE name='day_scores'").get()?.sql || '';
  if (/BETWEEN 0 AND 5\)/.test(dsql)) db.exec(`BEGIN;
    CREATE TABLE day_scores_new (lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      score INTEGER NOT NULL CHECK (score BETWEEN 0 AND 1000), PRIMARY KEY (lesson_id, user_id));
    INSERT INTO day_scores_new SELECT lesson_id, user_id, score FROM day_scores; DROP TABLE day_scores; ALTER TABLE day_scores_new RENAME TO day_scores; COMMIT;`);
  if (!cols.includes('exam_start')) db.exec('ALTER TABLE lessons ADD COLUMN exam_start TEXT');
  if (!cols.includes('exam_end')) db.exec('ALTER TABLE lessons ADD COLUMN exam_end TEXT');
  if (!cols.includes('opened_at')) {
    db.exec('ALTER TABLE lessons ADD COLUMN opened_at TEXT');
    db.exec("UPDATE lessons SET opened_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE opened=1 OR status!='planned'");
  }
  const gcols = db.prepare('PRAGMA table_info(groups)').all().map(c => c.name);
  if (!gcols.includes('lock_days')) db.exec('ALTER TABLE groups ADD COLUMN lock_days INTEGER NOT NULL DEFAULT 0');
  const ecols = db.prepare('PRAGMA table_info(exam_violations)').all().map(c => c.name);
  if (!ecols.includes('accepted_at')) db.exec('ALTER TABLE exam_violations ADD COLUMN accepted_at TEXT');
  if (!ecols.includes('finished_at')) db.exec('ALTER TABLE exam_violations ADD COLUMN finished_at TEXT');
  if (!ecols.includes('variant')) db.exec('ALTER TABLE exam_violations ADD COLUMN variant TEXT');
  const ucols = db.prepare('PRAGMA table_info(users)').all().map(c => c.name);
  if (!ucols.includes('weak_pw')) db.exec('ALTER TABLE users ADD COLUMN weak_pw INTEGER NOT NULL DEFAULT 0');
  // Нақши «волидон»: CHECK-и кӯҳнаро бо ҷадвали нав иваз мекунем (маълумот ва пайвандҳо нигоҳ дошта мешаванд)
  const usql = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'").get()?.sql || '';
  if (!usql.includes("'parent'")) {
    const newSql = usql.replace(/CHECK\s*\(\s*role IN \('teacher',\s*'student'\)\s*\)/, "CHECK (role IN ('teacher','student','parent'))").replace(/^CREATE TABLE\s+"?users"?/, 'CREATE TABLE users_new');
    const colsU = db.prepare('PRAGMA table_info(users)').all().map(c => c.name).join(', ');
    db.exec('PRAGMA foreign_keys=OFF');
    db.exec(`BEGIN; ${newSql}; INSERT INTO users_new (${colsU}) SELECT ${colsU} FROM users; DROP TABLE users; ALTER TABLE users_new RENAME TO users; COMMIT;`);
    db.exec('PRAGMA foreign_keys=ON');
  }
  db.exec(`CREATE TABLE IF NOT EXISTS parent_links (
    parent_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (parent_id, student_id))`);
  db.exec('CREATE INDEX IF NOT EXISTS idx_plinks_student ON parent_links(student_id)');
  db.exec(`CREATE TABLE IF NOT EXISTS parent_tg (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    tg_chat TEXT, tg_code TEXT)`);
  db.exec(`CREATE TABLE IF NOT EXISTS teacher_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT, login TEXT NOT NULL UNIQUE, name TEXT NOT NULL, pass_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))`);
  db.exec(`CREATE TABLE IF NOT EXISTS teacher_links (
    teacher_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE)`);
  return db;
}

// Ёрирасонҳои хурд
export function q(db) {
  // Дархостҳои тайёршуда дар хотира мемонанд — SQL ҳар дафъа аз нав таҳлил намешавад
  const cache = new Map();
  const prep = sql => {
    let s = cache.get(sql);
    if (!s) { s = db.prepare(sql); if (cache.size >= 400) cache.delete(cache.keys().next().value); cache.set(sql, s); }
    return s;
  };
  return {
    get: (sql, ...p) => prep(sql).get(...p),
    all: (sql, ...p) => prep(sql).all(...p),
    run: (sql, ...p) => prep(sql).run(...p),
    tx(fn) {
      db.exec('BEGIN');
      try { const r = fn(); db.exec('COMMIT'); return r; }
      catch (e) { db.exec('ROLLBACK'); throw e; }
    },
  };
}
