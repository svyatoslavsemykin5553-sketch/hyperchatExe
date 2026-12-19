/* Variable-height chat history virtualization. Keeps DOM work bounded while preserving scroll geometry. */
(function (global) {
  'use strict';

  const states = new Map();
  const DEFAULT_HEIGHT = 96;
  const DEFAULT_DATE_HEIGHT = 42;
  const DEFAULT_OVERSCAN = 900;
  const DEFAULT_THRESHOLD = 100;
  const MAX_CACHED_CHATS = 12;

  function stateFor(chatId) {
    const id = String(chatId || '');
    let state = states.get(id);
    if (state) {
      states.delete(id);
      states.set(id, state);
      return state;
    }
    state = { id, entries: [], keys: [], heights: new Map(), prefix: null, prefixDirty: true, range: null, container: null, observer: null, raf: 0, scrollRaf: 0, lastSpacerSignature: '' };
    states.set(id, state);
    while (states.size > MAX_CACHED_CHATS) {
      const oldestId = states.keys().next().value;
      const oldest = states.get(oldestId);
      if (oldest?.observer) oldest.observer.disconnect();
      if (oldest?.raf) global.cancelAnimationFrame?.(oldest.raf);
      if (oldest?.scrollRaf) global.cancelAnimationFrame?.(oldest.scrollRaf);
      states.delete(oldestId);
    }
    return state;
  }

  function estimate(entry) {
    return String(entry?.key || '').startsWith('div:') ? DEFAULT_DATE_HEIGHT : DEFAULT_HEIGHT;
  }

  function itemHeight(state, entry) {
    const value = Number(state.heights.get(String(entry.key)));
    return Number.isFinite(value) && value > 0 ? value : estimate(entry);
  }

  function buildPrefix(state) {
    if (!state.prefixDirty && state.prefix && state.prefix.length === state.entries.length + 1) return state.prefix;
    const prefix = new Array(state.entries.length + 1);
    prefix[0] = 0;
    for (let i = 0; i < state.entries.length; i++) prefix[i + 1] = prefix[i] + itemHeight(state, state.entries[i]);
    state.prefix = prefix;
    state.prefixDirty = false;
    return prefix;
  }

  function findIndex(prefix, offset) {
    let low = 0, high = prefix.length - 1;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (prefix[mid + 1] <= offset) low = mid + 1;
      else high = mid;
    }
    return Math.min(low, Math.max(0, prefix.length - 2));
  }

  function calculate(state, scrollTop, viewportHeight, overscan, initialBottom) {
    const count = state.entries.length;
    if (!count) return { start: 0, end: 0, topHeight: 0, bottomHeight: 0, totalHeight: 0, prefix: [0] };
    const prefix = buildPrefix(state);
    const totalHeight = prefix[count];
    const viewport = Math.max(1, Number(viewportHeight) || 600);
    const offset = typeof initialBottom === 'number' ? Math.max(0, Math.min(totalHeight, initialBottom)) : (initialBottom ? Math.max(0, totalHeight - viewport) : Math.max(0, Number(scrollTop) || 0));
    const extra = Math.max(0, Number(overscan) || DEFAULT_OVERSCAN);
    const from = Math.max(0, offset - extra);
    const to = Math.min(totalHeight, offset + viewport + extra);
    const start = Math.max(0, findIndex(prefix, from));
    const end = Math.min(count, Math.max(start + 1, findIndex(prefix, to) + 1));
    return { start, end, topHeight: prefix[start], bottomHeight: Math.max(0, totalHeight - prefix[end]), totalHeight, prefix };
  }

  function measure(state, container) {
    if (!container) return false;
    let changed = false;
    const nodes = container.querySelectorAll('[data-hg-chat-key]');
    nodes.forEach(node => {
      const key = node.getAttribute('data-hg-chat-key');
      if (!key) return;
      const rect = node.getBoundingClientRect();
      const style = global.getComputedStyle ? global.getComputedStyle(node) : null;
      const mt = style ? (parseFloat(style.marginTop) || 0) : 0;
      const mb = style ? (parseFloat(style.marginBottom) || 0) : 0;
      const height = Math.max(1, rect.height + mt + mb);
      const old = state.heights.get(key);
      if (!Number.isFinite(old) || Math.abs(old - height) > 1.5) {
        state.heights.set(key, height);
        state.prefixDirty = true;
        changed = true;
      }
    });
    return changed;
  }

  function hasPinnedInteraction(container) {
    if (!container) return false;
    const active = global.document?.activeElement;
    if (active && container.contains(active) && active.matches?.('input,textarea,select,[contenteditable="true"]')) return true;
    const media = container.querySelectorAll('video,audio');
    for (const player of media) if (!player.paused && !player.ended) return true;
    // Voice messages use a shared Audio instance outside the message DOM.
    // Keep the list mounted while it plays so its controls/progress remain visible.
    const voice = global.__hgVoiceEl;
    if (voice && !voice.paused && !voice.ended) return true;
    return false;
  }

  function sameRange(a, b) {
    return !!a && !!b && a.start === b.start && a.end === b.end;
  }

  function scheduleRender(state) {
    if (state.raf) return;
    state.raf = global.requestAnimationFrame(() => {
      state.raf = 0;
      if (state.container && String(global.__hgActiveChatId || '') === state.id && typeof global.__hgRenderActiveChat === 'function') {
        global.__hgRenderActiveChat();
      }
    });
  }

  function attach(state, container) {
    const previousId = container.__hgChatVirtualChatId;
    if (previousId && previousId !== state.id) {
      const previous = states.get(String(previousId));
      if (previous?.observer) previous.observer.disconnect();
    }
    state.container = container;
    container.__hgChatVirtualChatId = state.id;

    if (!container.__hgChatVirtualEvents) {
      container.__hgChatVirtualEvents = true;
      const activeState = () => states.get(String(global.__hgActiveChatId || ''));
      container.addEventListener('scroll', () => {
        const current = activeState();
        if (!current || current.container !== container || current.entries.length <= DEFAULT_THRESHOLD || hasPinnedInteraction(container)) return;
        if (current.scrollRaf) return;
        current.scrollRaf = global.requestAnimationFrame(() => {
          current.scrollRaf = 0;
          const next = calculate(current, container.scrollTop, container.clientHeight, DEFAULT_OVERSCAN, false);
          const signature = `${next.start}:${next.end}:${Math.round(next.topHeight)}:${Math.round(next.bottomHeight)}`;
          if (!sameRange(current.range, next) || current.lastSpacerSignature !== signature) scheduleRender(current);
        });
      }, { passive: true });

      container.addEventListener('focusin', () => {
        const current = activeState();
        if (current && current.container === container) scheduleRender(current);
      });
      container.addEventListener('focusout', () => {
        global.requestAnimationFrame(() => {
          const current = activeState();
          if (current && current.container === container) scheduleRender(current);
        });
      });
      ['play', 'pause', 'ended'].forEach(type => container.addEventListener(type, () => {
        const current = activeState();
        if (current && current.container === container) scheduleRender(current);
      }, true));
    }

    if (!state.observer && typeof global.ResizeObserver === 'function') {
      state.observer = new global.ResizeObserver(() => {
        if (measure(state, container)) scheduleRender(state);
      });
    }
  }

  function observeRendered(state, container) {
    if (!state.observer) return;
    state.observer.disconnect();
    container.querySelectorAll('[data-hg-chat-key]').forEach(node => state.observer.observe(node));
  }

  function configure(container, chatId, entries, options) {
    const state = stateFor(chatId);
    attach(state, container);
    const nextEntries = Array.isArray(entries) ? entries : [];
    const nextKeys = nextEntries.map(entry => String(entry.key));
    if (nextKeys.length !== state.keys.length || nextKeys.some((key, index) => key !== state.keys[index])) {
      state.prefixDirty = true;
      // Drop measurements for messages that left this chat's loaded history.
      // This bounds per-chat memory as pagination and deletions change the key set.
      const liveKeys = new Set(nextKeys);
      for (const key of state.heights.keys()) if (!liveKeys.has(key)) state.heights.delete(key);
    }
    state.entries = nextEntries;
    state.keys = nextKeys;
    measure(state, container);

    const threshold = Math.max(20, Number(options?.threshold) || DEFAULT_THRESHOLD);
    if (state.entries.length <= threshold || hasPinnedInteraction(container)) {
      state.range = { start: 0, end: state.entries.length };
      state.lastSpacerSignature = 'all';
      container.classList.remove('hg-chat-virtual-active');
      if (state.observer) state.observer.disconnect();
      return { enabled: false, entries: state.entries, rendered: state.entries.length, total: state.entries.length };
    }

    const estimatedTotal = buildPrefix(state).at(-1) || 0;
    const offsetOverride = options?.keepDistance != null ? Math.max(0, estimatedTotal - Number(options.keepDistance)) : !!options?.initialBottom;
    const win = calculate(state, container.scrollTop, container.clientHeight, options?.overscan ?? DEFAULT_OVERSCAN, offsetOverride);
    const visible = state.entries.slice(win.start, win.end);
    const rendered = [];
    if (win.topHeight > 1) rendered.push({ key: '__hg_chat_top_spacer', html: `<div class="hg-chat-virtual-spacer" aria-hidden="true" style="height:${Math.ceil(win.topHeight)}px"></div>` });
    rendered.push(...visible);
    if (win.bottomHeight > 1) rendered.push({ key: '__hg_chat_bottom_spacer', html: `<div class="hg-chat-virtual-spacer" aria-hidden="true" style="height:${Math.ceil(win.bottomHeight)}px"></div>` });

    state.range = { start: win.start, end: win.end };
    state.lastSpacerSignature = `${win.start}:${win.end}:${Math.round(win.topHeight)}:${Math.round(win.bottomHeight)}`;
    container.classList.add('hg-chat-virtual-active');
    return { enabled: true, entries: rendered, rendered: visible.length, total: state.entries.length, start: win.start, end: win.end, totalHeight: win.totalHeight };
  }

  function afterRender(container, chatId) {
    const state = states.get(String(chatId || ''));
    if (!state || state.container !== container) return;
    measure(state, container);
    observeRendered(state, container);
    // Keep only keys and measured heights between renders; discard large HTML strings.
    state.entries = state.entries.map(entry => ({ key: String(entry.key) }));
    const win = calculate(state, container.scrollTop, container.clientHeight, DEFAULT_OVERSCAN, false);
    state.range = { start: win.start, end: win.end };
    state.lastSpacerSignature = `${win.start}:${win.end}:${Math.round(win.topHeight)}:${Math.round(win.bottomHeight)}`;
  }

  function scrollToKey(container, chatId, key) {
    const state = states.get(String(chatId || ''));
    if (!state) return false;
    const index = state.entries.findIndex(entry => String(entry.key) === String(key));
    if (index < 0) return false;
    const prefix = buildPrefix(state);
    container.scrollTop = Math.max(0, prefix[index] - Math.max(80, container.clientHeight * 0.35));
    scheduleRender(state);
    return true;
  }

  function reset(chatId) {
    const state = states.get(String(chatId || ''));
    if (!state) return;
    if (state.observer) state.observer.disconnect();
    if (state.raf) global.cancelAnimationFrame?.(state.raf);
    if (state.scrollRaf) global.cancelAnimationFrame?.(state.scrollRaf);
    states.delete(String(chatId || ''));
  }

  global.HGChatVirtualizer = Object.freeze({ configure, afterRender, scrollToKey, reset, calculateHeights: (heights, scrollTop, viewportHeight, overscan) => {
    const entries = (Array.isArray(heights) ? heights : []).map((height, index) => ({ key: String(index), html: '' }));
    const temp = { entries, heights: new Map(entries.map((entry, index) => [entry.key, Math.max(1, Number(heights[index]) || DEFAULT_HEIGHT)])) };
    return calculate(temp, scrollTop, viewportHeight, overscan, false);
  }, calculateWindow: (chatId, scrollTop, viewportHeight, overscan) => {
    const state = states.get(String(chatId || ''));
    return state ? calculate(state, scrollTop, viewportHeight, overscan, false) : null;
  } });
})(window);
