'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { Blob } = require('buffer');
const { webcrypto } = require('crypto');

function request(run) {
  const req = { onsuccess: null, onerror: null, result: undefined, error: null };
  queueMicrotask(() => {
    try { req.result = run(); if (req.onsuccess) req.onsuccess({ target: req }); }
    catch (error) { req.error = error; if (req.onerror) req.onerror({ target: req }); }
  });
  return req;
}

function mockIndexedDb() {
  const stores = { snippets: new Map(), blobs: new Map() };
  function transaction(names) {
    idb.transactions++;
    const work = {};
    names.forEach((name) => { work[name] = new Map(stores[name]); });
    let aborted = false;
    let timer = null;
    const tx = {
      oncomplete: null, onerror: null, onabort: null, error: null,
      abort() { if (!aborted) { aborted = true; if (timer) clearTimeout(timer); queueMicrotask(() => tx.onabort && tx.onabort()); } },
      objectStore(name) {
        const map = work[name];
        function fail(error) {
          tx.error = error;
          queueMicrotask(() => {
            if (tx.onerror) tx.onerror();
            tx.abort();
          });
        }
        return {
          get: (id) => request(() => map.get(id)),
          getAll: () => request(() => Array.from(map.values())),
          getAllKeys: () => request(() => Array.from(map.keys())),
          add(value) {
            const req = request(() => {
              if (name === 'snippets' && value.id === idb.failSnippetId) throw new Error('simulated write failure');
              if (map.has(value.id)) throw new Error('ConstraintError');
              map.set(value.id, value);
              return value.id;
            });
            const original = req.onerror;
            req.onerror = (event) => { if (original) original(event); fail(req.error); };
            return req;
          },
          put: (value) => request(() => { map.set(value.id, value); return value.id; }),
          delete: (id) => request(() => map.delete(id)),
          index: () => ({ getAll: () => request(() => Array.from(map.values())) }),
        };
      },
    };
    timer = setTimeout(() => {
      if (aborted) return;
      names.forEach((name) => { stores[name] = work[name]; });
      if (tx.oncomplete) tx.oncomplete();
    }, 10);
    return tx;
  }
  const idb = {
    failSnippetId: null,
    transactions: 0,
    open() {
      const req = { onsuccess: null, onerror: null, onupgradeneeded: null, result: null };
      queueMicrotask(() => {
        req.result = {
          objectStoreNames: { contains: (name) => Object.prototype.hasOwnProperty.call(stores, name) },
          createObjectStore: () => ({ createIndex: () => {} }),
          transaction,
        };
        if (req.onupgradeneeded) req.onupgradeneeded({ target: req });
        if (req.onsuccess) req.onsuccess({ target: req });
      });
      return req;
    },
    stores,
  };
  return idb;
}

function snippet(id, imageBlobId) {
  return {
    id, type: imageBlobId ? 'image' : 'text', title: id, content: '', imageBlobId: imageBlobId || null,
    language: '', tags: [], favorite: false, sourceUrl: '', sourceTitle: '', status: 'saved',
    createdAt: 1, updatedAt: 1, aiResults: [],
  };
}

function imported(snippets, blobs) { return { app: 'jawab', schemaVersion: 1, snippets, blobs }; }
function dataUrl(text) { return 'data:image/png;base64,' + Buffer.from(text).toString('base64'); }

async function main() {
  const idb = mockIndexedDb();
  const ctx = vm.createContext({
    indexedDB: idb, Blob, crypto: webcrypto, URL, atob, btoa, setTimeout, clearTimeout,
    JAWAB_LIMITS: { maxImageBytes: 1024, maxImportItems: 20, maxImportTotalBytes: 4096 },
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'storage.js'), 'utf8'), ctx, { filename: 'storage.js' });
  const store = ctx.JawabStore;

  await store.putBlob('blob-existing', 'image/png', new Blob(['old'], { type: 'image/png' }));
  await store.addSnippet(snippet('collision-only-with-snippet'));
  await store.importJson(imported([snippet('independent', 'collision-only-with-snippet')], [
    { id: 'collision-only-with-snippet', mime: 'image/png', dataUrl: dataUrl('not-remapped') },
  ]));
  assert.ok(await store.getBlob('collision-only-with-snippet'), 'collision dengan snippet ID saja tidak boleh mengubah blob ID');
  const importTransactions = idb.transactions;
  await store.importJson(imported([snippet('snippet-1', 'blob-existing')], [
    { id: 'blob-existing', mime: 'image/png', dataUrl: dataUrl('new') },
  ]));
  assert.equal(idb.transactions, importTransactions + 1, 'import harus memakai satu transaksi');
  assert.equal(await (await store.getBlob('blob-existing')).blob.text(), 'old', 'blob lama tidak boleh tertimpa');
  const saved = await store.getSnippet('snippet-1');
  assert.notEqual(saved.imageBlobId, 'blob-existing', 'referensi harus memakai blob hasil remap');
  assert.equal((await store.getBlob(saved.imageBlobId)).blob.size, 3, 'blob hasil remap harus tersimpan');

  const beforeSnippets = idb.stores.snippets.size;
  const beforeBlobs = idb.stores.blobs.size;
  idb.failSnippetId = 'rollback-snippet';
  await assert.rejects(store.importJson(imported([snippet('rollback-snippet', 'rollback-blob')], [
    { id: 'rollback-blob', mime: 'image/png', dataUrl: dataUrl('rollback') },
  ])));
  idb.failSnippetId = null;
  assert.equal(idb.stores.snippets.size, beforeSnippets, 'snippet gagal harus rollback');
  assert.equal(idb.stores.blobs.size, beforeBlobs, 'blob gagal harus rollback');

  const invalid = imported([Object.assign(snippet('broken'), { content: null })], []);
  assert.doesNotThrow(() => ctx.jawabValidateImport(invalid), 'content null tidak boleh memicu TypeError');
  assert.equal(ctx.jawabValidateImport(invalid).ok, false, 'content null harus ditolak');
  assert.equal(ctx.jawabValidateImport(imported([], [
    { id: 'same', mime: 'image/png', dataUrl: dataUrl('a') },
    { id: 'same', mime: 'image/png', dataUrl: dataUrl('b') },
  ])).ok, false, 'blob ID duplikat harus ditolak');
  assert.equal(ctx.jawabValidateImport(imported([], [
    { id: 'mime', mime: 'image/jpeg', dataUrl: dataUrl('a') },
  ])).ok, false, 'MIME dataUrl tidak cocok harus ditolak');
  assert.equal(ctx.jawabValidateImport(imported([], [
    { id: 'base64', mime: 'image/png', dataUrl: 'data:image/png;base64,====' },
  ])).ok, false, 'base64 rusak harus ditolak');
  const beforeInvalid = idb.transactions;
  await assert.rejects(store.importJson(imported([snippet('missing-ref', 'none')], [])), /imageBlobId/);
  assert.equal(idb.transactions, beforeInvalid, 'input rusak tidak boleh membuka transaksi');
  await store.importJson(imported([snippet('no-blobs-field')], undefined));

  const beforeImage = idb.transactions;
  const imageId = await store.addImageSnippet(Object.assign(snippet('image-atomic', 'image-blob'), { createdAt: 0 }), 'image/png', new Blob(['image'], { type: 'image/png' }));
  assert.equal(imageId, 'image-atomic');
  assert.equal(idb.transactions, beforeImage + 1, 'addImageSnippet harus memakai satu transaksi');
  await assert.rejects(store.addImageSnippet(snippet('bad-image', 'image-blob'), 'image/png', new Blob(['x'], { type: 'image/png' })));
  assert.equal(await store.getSnippet('bad-image'), undefined, 'blob collision tidak boleh menyimpan snippet');
  assert.ok(await store.getBlob('image-blob'), 'addImageSnippet menyimpan blob');
  assert.ok(await store.getSnippet('image-atomic'), 'addImageSnippet menyimpan snippet');
  console.log('PASS storage-tests');
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
