'use strict';

// Beløb gemmes i øre (heltal) for at undgå afrundingsfejl med decimaltal.
const currencyFormat = new Intl.NumberFormat('da-DK', { style: 'currency', currency: 'DKK' });
const compactFormat = new Intl.NumberFormat('da-DK', { notation: 'compact', maximumFractionDigits: 1 });

function formatKr(ore) {
  return currencyFormat.format(ore / 100);
}

function formatCompact(ore) {
  return compactFormat.format(ore / 100);
}

function parseAmount(input) {
  let text = String(input ?? '').trim().replace(/\s/g, '').replace(/kr\.?$/i, '');
  if (text === '') return NaN;

  if (text.includes(',')) {
    text = text.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(text)) {
    // "4.200" er tusindtal, ikke 4,2
    text = text.replace(/\./g, '');
  }

  if (!/^\d+(\.\d{1,2})?$/.test(text)) return NaN;
  return Math.round(parseFloat(text) * 100);
}

function pad2(number) {
  return String(number).padStart(2, '0');
}

function todayISO() {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

function monthKeyOf(isoDate) {
  return isoDate.slice(0, 7);
}

function addMonths(monthKey, count) {
  const [year, month] = monthKey.split('-').map(Number);
  const total = year * 12 + (month - 1) + count;
  return `${Math.floor(total / 12)}-${pad2((total % 12) + 1)}`;
}

function daysInMonth(monthKey) {
  const [year, month] = monthKey.split('-').map(Number);
  return new Date(year, month, 0).getDate();
}

function isValidISODate(isoDate) {
  if (typeof isoDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return false;
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function monthLabel(monthKey, options = { month: 'long', year: 'numeric' }) {
  const [year, month] = monthKey.split('-').map(Number);
  return new Intl.DateTimeFormat('da-DK', options).format(new Date(year, month - 1, 1));
}

function shortMonthLabel(monthKey) {
  const label = monthLabel(monthKey, { month: 'short' }).replace('.', '');
  return monthKey.endsWith('-01') ? `${label} ${monthKey.slice(2, 4)}` : label;
}

function formatDate(isoDate) {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Intl.DateTimeFormat('da-DK', { day: 'numeric', month: 'short' }).format(new Date(year, month - 1, day));
}

function formatDateLong(isoDate) {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Intl.DateTimeFormat('da-DK', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(year, month - 1, day));
}

function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function escapeHtml(text) {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(text).replace(/[&<>"']/g, (char) => entities[char]);
}

function createId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
