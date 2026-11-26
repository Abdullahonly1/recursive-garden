// Tiny JSON-file store with atomic writes (good enough for a hackathon;
// swap for SQLite/Mongo later without touching the routes).

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const MAX_ITEMS = 500;

export class JsonStore {
  constructor(file) {
    this.file = file;
    this.items = [];
    this.ready = this._load();
    this.writing = Promise.resolve();
  }

  async _load() {
    try {
      this.items = JSON.parse(await fs.readFile(this.file, 'utf8'));
    } catch {
      this.items = [];
    }
  }

  _persist() {
    // serialise writes so two requests never clobber each other
    this.writing = this.writing.then(async () => {
      await fs.mkdir(path.dirname(this.file), { recursive: true });
      const tmp = `${this.file}.tmp`;
      await fs.writeFile(tmp, JSON.stringify(this.items, null, 2));
      await fs.rename(tmp, this.file);
    });
    return this.writing;
  }

  async list(limit = 30) {
    await this.ready;
    return this.items.slice(-limit).reverse();
  }

  async get(id) {
    await this.ready;
    return this.items.find((i) => i.id === id) || null;
  }

  async create(data) {
    await this.ready;
    const item = { id: crypto.randomBytes(5).toString('hex'), createdAt: new Date().toISOString(), likes: 0, ...data };
    this.items.push(item);
    if (this.items.length > MAX_ITEMS) this.items.splice(0, this.items.length - MAX_ITEMS);
    await this._persist();
    return item;
  }

  async like(id) {
    const item = await this.get(id);
    if (!item) return null;
    item.likes += 1;
    await this._persist();
    return item;
  }
}
