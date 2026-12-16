'use strict';

class BarChart {
  constructor(container, { height = 260, onSelect = null } = {}) {
    this.container = container;
    this.height = height;
    this.onSelect = onSelect;
    this.options = null;

    container.addEventListener('click', (event) => {
      const hit = event.target.closest('[data-index]');
      if (hit && this.onSelect) this.onSelect(Number(hit.dataset.index));
    });

    if ('ResizeObserver' in window) {
      let lastWidth = 0;
      new ResizeObserver(([entry]) => {
        const width = Math.round(entry.contentRect.width);
        if (width > 0 && width !== lastWidth && this.options) {
          lastWidth = width;
          this.draw();
        }
      }).observe(container);
    }
  }

  render(options) {
    this.options = { highlightIndex: -1, plannedFrom: Infinity, title: '', ...options };
    this.draw();
  }

  draw() {
    const { labels, series, highlightIndex, plannedFrom, title } = this.options;
    const width = Math.max(300, Math.round(this.container.clientWidth) || 640);
    const height = this.height;
    const pad = { top: 12, right: 4, bottom: 28, left: 52 };
    const plotWidth = width - pad.left - pad.right;
    const plotHeight = height - pad.top - pad.bottom;

    const maxValue = Math.max(0, ...series.flatMap((s) => s.values));
    const step = BarChart.niceStep(maxValue || 100000);
    const ticks = Math.max(1, Math.ceil((maxValue || 100000) / step));
    const max = step * ticks;
    const yFor = (value) => pad.top + plotHeight - (value / max) * plotHeight;

    const groupWidth = plotWidth / labels.length;
    const gap = 2;
    const barWidth = Math.max(2, Math.min(18, (groupWidth * 0.7 - gap * (series.length - 1)) / series.length));
    const parts = [];
    const hits = [];

    for (let i = 0; i <= ticks; i++) {
      const value = step * i;
      const y = yFor(value).toFixed(1);
      parts.push(`<line class="chart-grid" x1="${pad.left}" x2="${width - pad.right}" y1="${y}" y2="${y}"></line>`);
      parts.push(`<text class="chart-axis" x="${pad.left - 8}" y="${Number(y) + 4}" text-anchor="end">${escapeHtml(formatCompact(value))}</text>`);
    }

    labels.forEach((label, i) => {
      const groupX = pad.left + i * groupWidth;

      if (i === highlightIndex) {
        parts.push(`<rect class="chart-highlight" x="${(groupX + 1).toFixed(1)}" y="${pad.top}" width="${(groupWidth - 2).toFixed(1)}" height="${plotHeight}" rx="6"></rect>`);
      }

      const barsWidth = series.length * barWidth + (series.length - 1) * gap;
      let x = groupX + (groupWidth - barsWidth) / 2;
      series.forEach((s) => {
        const value = s.values[i];
        const y = yFor(value);
        const barHeight = pad.top + plotHeight - y;
        parts.push(
          `<rect class="chart-bar${i >= plannedFrom ? ' is-planned' : ''}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" `
          + `width="${barWidth.toFixed(1)}" height="${Math.max(0, barHeight).toFixed(1)}" rx="2" fill="${s.color}"></rect>`,
        );
        x += barWidth + gap;
      });

      const tooltip = `${label}: ${series.map((s) => `${s.name.toLowerCase()} ${formatKr(s.values[i])}`).join(', ')}`;
      hits.push(
        `<rect class="chart-hit" data-index="${i}" x="${groupX.toFixed(1)}" y="0" width="${groupWidth.toFixed(1)}" `
        + `height="${height}" fill="transparent"><title>${escapeHtml(tooltip)}</title></rect>`,
      );

      const showLabel = groupWidth >= 36 || (i - Math.max(highlightIndex, 0)) % 2 === 0;
      if (showLabel) {
        parts.push(
          `<text class="chart-label${i === highlightIndex ? ' is-active' : ''}" x="${(groupX + groupWidth / 2).toFixed(1)}" `
          + `y="${height - 8}" text-anchor="middle">${escapeHtml(label)}</text>`,
        );
      }
    });

    this.container.innerHTML = `<svg class="chart" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" `
      + `role="img" aria-label="${escapeHtml(title)}">${parts.join('')}${this.onSelect ? hits.join('') : ''}</svg>`;
  }

  static niceStep(maxValue, targetTicks = 4) {
    const raw = maxValue / targetTicks;
    const exponent = 10 ** Math.floor(Math.log10(raw));
    const fraction = raw / exponent;
    let nice = 10;
    if (fraction <= 1) nice = 1;
    else if (fraction <= 2) nice = 2;
    else if (fraction <= 2.5) nice = 2.5;
    else if (fraction <= 5) nice = 5;
    return nice * exponent;
  }
}
