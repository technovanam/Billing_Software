// Minimal in-memory Firestore for the payment and 2FA tests: doc/collection
// refs, where('==') and collectionGroup queries with limit, add, merge sets,
// and transactions (get / set / create / update) that apply on commit.
const crypto = require('crypto');

function clone(v) {
  return v === undefined ? undefined : JSON.parse(JSON.stringify(v));
}

function createFakeFirestore() {
  const store = new Map(); // path -> data

  function snap(path) {
    const data = store.get(path);
    return { id: path.split('/').pop(), exists: data !== undefined, data: () => clone(data), ref: docRef(path) };
  }

  function write(path, data, opts = {}) {
    store.set(path, opts.merge ? { ...(store.get(path) || {}), ...clone(data) } : clone(data));
  }

  function docRef(path) {
    const parts = path.split('/');
    return {
      id: parts[parts.length - 1],
      path,
      parent: { id: parts[parts.length - 2], parent: parts.length > 2 ? docRef(parts.slice(0, -2).join('/')) : null },
      get: async () => snap(path),
      set: async (data, opts) => write(path, data, opts),
      update: async (data) => {
        if (!store.has(path)) throw Object.assign(new Error(`No document to update: ${path}`), { code: 5 });
        write(path, data, { merge: true });
      },
      delete: async () => { store.delete(path); },
      collection: (name) => collectionRef(`${path}/${name}`),
    };
  }

  function makeQuery(matchPath, filters, max) {
    return {
      where: (f, op, v) => makeQuery(matchPath, [...filters, [f, op, v]], max),
      limit: (n) => makeQuery(matchPath, filters, n),
      get: async () => {
        let docs = [...store.keys()].filter(matchPath).sort().map(snap)
          .filter((s) => filters.every(([f, op, v]) => op === '==' && s.data()[f] === v));
        if (max) docs = docs.slice(0, max);
        return { docs, empty: docs.length === 0, size: docs.length };
      },
    };
  }

  function collectionRef(path) {
    const depth = path.split('/').length + 1;
    const inCol = (k) => k.startsWith(`${path}/`) && k.split('/').length === depth;
    return {
      path,
      doc: (id) => docRef(`${path}/${id || crypto.randomBytes(10).toString('hex')}`),
      add: async (data) => {
        const ref = docRef(`${path}/${crypto.randomBytes(10).toString('hex')}`);
        await ref.set(data);
        return ref;
      },
      where: (f, op, v) => makeQuery(inCol, [[f, op, v]]),
      get: () => makeQuery(inCol, []).get(),
    };
  }

  return {
    store,
    collection: (name) => collectionRef(name),
    collectionGroup: (name) => makeQuery((k) => { const p = k.split('/'); return p.length % 2 === 0 && p[p.length - 2] === name; }, []),
    doc: (path) => docRef(path),
    async runTransaction(fn) {
      const writes = [];
      const tx = {
        get: async (ref) => snap(ref.path),
        set: (ref, data, opts) => writes.push(() => write(ref.path, data, opts)),
        create: (ref, data) => writes.push(() => {
          if (store.has(ref.path)) throw Object.assign(new Error('Already exists'), { code: 6 });
          write(ref.path, data);
        }),
        update: (ref, data) => writes.push(() => write(ref.path, data, { merge: true })),
        delete: (ref) => writes.push(() => store.delete(ref.path)),
      };
      const result = await fn(tx);
      writes.forEach((w) => w());
      return result;
    },
  };
}

module.exports = { createFakeFirestore };
