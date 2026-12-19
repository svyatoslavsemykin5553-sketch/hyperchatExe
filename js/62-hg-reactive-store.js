/* HYPERMES reactive entity store.
 * Stable collection objects + keyed entity updates. This is the migration bridge
 * for SolidJS components; it deliberately does not implement a Virtual DOM.
 */
(function (global) {
  'use strict';

  const hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj || {}, key);
  function shallowEqual(a, b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
    const ak = Object.keys(a), bk = Object.keys(b);
    if (ak.length !== bk.length) return false;
    for (const key of ak) if (!hasOwn(b, key) || !Object.is(a[key], b[key])) return false;
    return true;
  }

  function create(initialCollections = []) {
    const collections = Object.create(null);
    const sizes = Object.create(null);
    const entityListeners = new Map();
    const collectionListeners = new Map();
    let revision = 0;

    function ensure(name) {
      if (!collections[name]) { collections[name] = Object.create(null); sizes[name] = 0; }
      return collections[name];
    }
    function listenerSet(map, key) {
      let set = map.get(key);
      if (!set) map.set(key, set = new Set());
      return set;
    }
    function emit(name, id, type, value) {
      const entityKey = name + '\u0000' + id;
      const entitySet = entityListeners.get(entityKey);
      if (entitySet) for (const fn of Array.from(entitySet)) { try { fn(value, type, revision); } catch (e) { console.error('[HGStore] entity subscriber', e); } }
      const colSet = collectionListeners.get(name);
      if (colSet) for (const fn of Array.from(colSet)) { try { fn({ id, type, value, revision }); } catch (e) { console.error('[HGStore] collection subscriber', e); } }
    }

    for (const name of initialCollections) ensure(name);

    function applySnapshot(snapshot, changeSet = null, isInitial = false) {
      snapshot = snapshot || {};
      const full = !!isInitial || !changeSet || !!changeSet.full;
      const changed = Object.create(null);
      const added = Object.create(null);
      const removed = Object.create(null);
      const touchedCollections = full
        ? new Set([...Object.keys(snapshot), ...Object.keys(collections)])
        : new Set(changeSet.collections || []);
      const deletedByCollection = Object.create(null);
      for (const pair of (changeSet?.deleted || [])) {
        if (!Array.isArray(pair) || pair.length < 2) continue;
        const name = String(pair[0]), id = String(pair[1]);
        (deletedByCollection[name] ||= new Set()).add(id);
        touchedCollections.add(name);
      }

      let any = false;
      for (const name of touchedCollections) {
        const target = ensure(name);
        const incoming = snapshot[name] || Object.create(null);
        const ids = full
          ? new Set([...Object.keys(target), ...Object.keys(incoming)])
          : new Set((changeSet?.ids?.[name] || []).map(String));
        for (const id of (deletedByCollection[name] || [])) ids.add(id);
        const changedIds = [], addedIds = [], removedIds = [];

        for (const id of ids) {
          if (deletedByCollection[name]?.has(id) || !hasOwn(incoming, id)) {
            if (hasOwn(target, id)) {
              delete target[id]; removedIds.push(id); any = true;
              sizes[name] = Math.max(0, (sizes[name] || 0) - 1);
              revision++;
              emit(name, id, 'delete', undefined);
            }
            continue;
          }
          const next = incoming[id];
          if (!hasOwn(target, id) || !shallowEqual(target[id], next)) {
            const wasNew = !hasOwn(target, id);
            target[id] = next;
            if (wasNew) { addedIds.push(id); sizes[name] = (sizes[name] || 0) + 1; }
            changedIds.push(id); any = true;
            revision++;
            emit(name, id, 'set', next);
          }
        }
        if (changedIds.length) changed[name] = changedIds;
        if (addedIds.length) added[name] = addedIds;
        if (removedIds.length) removed[name] = removedIds;
      }
      return { full, changed, added, removed, sizes: { ...sizes }, revision, changedAny: any, collections };
    }

    return {
      collection: ensure,
      get(name, id) { return ensure(name)[String(id)]; },
      has(name, id) { return hasOwn(ensure(name), String(id)); },
      size(name) { ensure(name); return sizes[name] || 0; },
      applySnapshot,
      subscribe(name, id, callback) {
        const key = String(name) + '\u0000' + String(id);
        const set = listenerSet(entityListeners, key); set.add(callback);
        return () => { set.delete(callback); if (!set.size) entityListeners.delete(key); };
      },
      subscribeCollection(name, callback) {
        const set = listenerSet(collectionListeners, String(name)); set.add(callback);
        return () => { set.delete(callback); if (!set.size) collectionListeners.delete(String(name)); };
      },
      get revision() { return revision; },
      snapshot() { return collections; }
    };
  }

  global.HGReactiveStore = { create, shallowEqual };
})(typeof window !== 'undefined' ? window : globalThis);
