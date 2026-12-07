// Lưu dữ liệu dạng file JSON (thư mục DATA_DIR), được GitHub Actions commit vào nhánh "data".
import fs from 'node:fs';
import path from 'node:path';

const DIR = process.env.DATA_DIR || 'data';
const file = (n) => path.join(DIR, n + '.json');

export function load(name, fallback) {
  try { return JSON.parse(fs.readFileSync(file(name), 'utf8')); } catch { return fallback; }
}
export function save(name, value) {
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(file(name), JSON.stringify(value));
}
