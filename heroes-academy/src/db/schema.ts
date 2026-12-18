export const SCHEMA = `
CREATE TABLE IF NOT EXISTS children (id TEXT PRIMARY KEY, name TEXT, age INTEGER, grade TEXT, avatar_id TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS skills (id TEXT PRIMARY KEY, subject TEXT, unit TEXT, title TEXT, order_index INTEGER, mastery_threshold REAL);
CREATE TABLE IF NOT EXISTS attempts (id INTEGER PRIMARY KEY AUTOINCREMENT, child_id TEXT, skill_id TEXT, correct INTEGER, response_ms INTEGER, created_at TEXT);
CREATE TABLE IF NOT EXISTS mastery (child_id TEXT, skill_id TEXT, score REAL, streak INTEGER, last_seen TEXT, next_review TEXT, PRIMARY KEY(child_id, skill_id));
CREATE TABLE IF NOT EXISTS rewards (child_id TEXT PRIMARY KEY, xp INTEGER, coins INTEGER, stars INTEGER, level TEXT, updated_at TEXT);
CREATE TABLE IF NOT EXISTS sessions (id INTEGER PRIMARY KEY AUTOINCREMENT, child_id TEXT, started_at TEXT, ended_at TEXT, seconds INTEGER);
CREATE TABLE IF NOT EXISTS assessments (child_id TEXT, subject TEXT, placed_skill_id TEXT, report_json TEXT, created_at TEXT);
`;
