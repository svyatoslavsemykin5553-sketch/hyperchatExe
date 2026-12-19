/* Cached variable-height feed window calculations. Prefix sums are reused while heights are unchanged. */
(function (global) {
  'use strict';

  const prefixCache = new WeakMap();

  function getPrefix(values, gap) {
    const cached = prefixCache.get(values);
    if (cached && cached.gap === gap && cached.length === values.length) return cached.prefix;
    const prefix = new Array(values.length + 1);
    prefix[0] = 0;
    for (let i = 0; i < values.length; i++) {
      const height = Math.max(1, Number(values[i]) || 1);
      prefix[i + 1] = prefix[i] + height + gap;
    }
    prefixCache.set(values, { gap, length: values.length, prefix });
    return prefix;
  }

  function calculateWindow(heights, scrollOffset, viewportHeight, overscan, gap) {
    const values = Array.isArray(heights) ? heights : [];
    const count = values.length;
    if (!count) return { start: 0, end: 0, topHeight: 0, visibleHeight: 0, bottomHeight: 0, totalHeight: 0 };

    const itemGap = Math.max(0, Number(gap) || 0);
    const prefix = getPrefix(values, itemGap);
    const totalHeight = prefix[count] - itemGap;
    const overscanPx = Math.max(0, Number(overscan) || 0);
    const scroll = Math.max(0, Number(scrollOffset) || 0);
    const from = Math.max(0, scroll - overscanPx);
    const to = Math.max(from, scroll + Math.max(0, Number(viewportHeight) || 0) + overscanPx);

    const findIndex = offset => {
      let low = 0, high = count;
      while (low < high) {
        const mid = (low + high) >> 1;
        if (prefix[mid + 1] <= offset) low = mid + 1;
        else high = mid;
      }
      return Math.min(low, count - 1);
    };

    const start = Math.max(0, findIndex(from) - 1);
    const end = Math.min(count, Math.max(start + 1, findIndex(to) + 2));
    const topHeight = start ? prefix[start] : 0;
    const visibleHeight = prefix[end] - prefix[start] - itemGap;
    const bottomHeight = Math.max(0, totalHeight - topHeight - visibleHeight);
    return { start, end, topHeight, visibleHeight, bottomHeight, totalHeight };
  }

  global.HGFeedVirtualizer = Object.freeze({ calculateWindow });
})(window);
