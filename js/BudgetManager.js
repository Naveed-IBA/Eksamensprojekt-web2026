'use strict';

const DEFAULT_CATEGORIES = [
  { id: 'cat-lon', name: 'Løn', type: 'income', color: '#2b8a3e' },
  { id: 'cat-su', name: 'SU', type: 'income', color: '#1971c2' },
  { id: 'cat-anden-indkomst', name: 'Anden indkomst', type: 'income', color: '#0c8599' },
  { id: 'cat-husleje', name: 'Husleje', type: 'expense', color: '#e8590c' },
  { id: 'cat-laan', name: 'Lånafdrag', type: 'expense', color: '#c2255c' },
  { id: 'cat-mad', name: 'Mad', type: 'expense', color: '#f59f00' },
  { id: 'cat-transport', name: 'Transport', type: 'expense', color: '#5c7cfa' },
  { id: 'cat-rejse', name: 'Rejse', type: 'expense', color: '#12b886' },
  { id: 'cat-abonnementer', name: 'Abonnementer', type: 'expense', color: '#9c36b5' },
  { id: 'cat-fritid', name: 'Fritid', type: 'expense', color: '#e64980' },
  { id: 'cat-andet', name: 'Andet', type: 'expense', color: '#868e96' },
].map((category) => ({ ...category, builtIn: true }));

const FALLBACK_CATEGORY = { income: 'cat-anden-indkomst', expense: 'cat-andet' };

const WARNING_RATIO = 0.9;

const MAX_AMOUNT = 1_000_000_000;

const TYPES = ['income', 'expense'];

class ValidationError extends Error {
  constructor(errors) {
    super('Ugyldige data');
    this.name = 'ValidationError';
    this.errors = errors;
  }
}

class BudgetManager {
  constructor(storage) {
    this.storage = storage;
    this.saveFailed = false;
    this.data = storage.load() ?? BudgetManager.emptyData();

    DEFAULT_CATEGORIES.forEach((category) => {
      if (!this.data.categories.some((c) => c.id === category.id)) {
        this.data.categories.push({ ...category });
      }
    });
  }

  static emptyData() {
    return {
      version: 1,
      categories: DEFAULT_CATEGORIES.map((category) => ({ ...category })),
      transactions: [],
      recurring: [],
    };
  }

  save() {
    this.saveFailed = !this.storage.save(this.data);
  }

  getCategories(type = null) {
    return this.data.categories.filter((category) => !type || category.type === type);
  }

  getCategory(id) {
    return this.data.categories.find((category) => category.id === id);
  }

  countUsage(categoryId) {
    return [...this.data.transactions, ...this.data.recurring]
      .filter((item) => item.categoryId === categoryId).length;
  }

  addCategory({ name, type, color }) {
    const errors = {};
    const cleanName = String(name ?? '').trim();

    if (!TYPES.includes(type)) errors.type = 'Vælg indtægt eller udgift.';
    if (!cleanName) {
      errors.name = 'Skriv et navn til kategorien.';
    } else if (cleanName.length > 30) {
      errors.name = 'Navnet må højst være 30 tegn.';
    } else if (this.getCategories(type).some((c) => c.name.toLowerCase() === cleanName.toLowerCase())) {
      errors.name = 'Der findes allerede en kategori med det navn.';
    }
    if (!/^#[0-9a-f]{6}$/i.test(color)) errors.color = 'Vælg en gyldig farve.';

    if (Object.keys(errors).length > 0) throw new ValidationError(errors);

    const category = { id: createId('cat'), name: cleanName, type, color, builtIn: false };
    this.data.categories.push(category);
    this.save();
    return category;
  }

  deleteCategory(id) {
    const category = this.getCategory(id);
    if (!category) return 0;
    if (category.builtIn) throw new Error('Indbyggede kategorier kan ikke slettes.');

    let moved = 0;
    [...this.data.transactions, ...this.data.recurring].forEach((item) => {
      if (item.categoryId === id) {
        item.categoryId = FALLBACK_CATEGORY[category.type];
        moved++;
      }
    });
    this.data.categories = this.data.categories.filter((c) => c.id !== id);
    this.save();
    return moved;
  }

  validateEntry({ type, amount, date, categoryId, note }) {
    const errors = {};

    if (!TYPES.includes(type)) errors.type = 'Vælg indtægt eller udgift.';

    if (!Number.isInteger(amount) || amount <= 0) {
      errors.amount = 'Skriv et beløb større end 0, fx 312,50.';
    } else if (amount > MAX_AMOUNT) {
      errors.amount = 'Beløbet må højst være 10.000.000 kr.';
    }

    if (!isValidISODate(date)) {
      errors.date = 'Vælg en gyldig dato.';
    } else {
      const year = Number(date.slice(0, 4));
      if (year < 2000 || year > 2100) errors.date = 'Vælg en dato mellem år 2000 og 2100.';
    }

    const category = this.getCategory(categoryId);
    if (!category) {
      errors.categoryId = 'Vælg en kategori.';
    } else if (category.type !== type) {
      errors.categoryId = 'Kategorien passer ikke til typen.';
    }

    if (String(note ?? '').trim().length > 100) errors.note = 'Teksten må højst være 100 tegn.';

    return errors;
  }

  getTransaction(id) {
    return this.data.transactions.find((transaction) => transaction.id === id);
  }

  addTransaction(input) {
    const errors = this.validateEntry(input);
    if (Object.keys(errors).length > 0) throw new ValidationError(errors);

    const transaction = {
      id: createId('t'),
      type: input.type,
      amount: input.amount,
      date: input.date,
      categoryId: input.categoryId,
      note: String(input.note ?? '').trim(),
    };
    this.data.transactions.push(transaction);
    this.save();
    return transaction;
  }

  updateTransaction(id, input) {
    const transaction = this.getTransaction(id);
    if (!transaction) throw new Error('Posten findes ikke længere.');
    const errors = this.validateEntry(input);
    if (Object.keys(errors).length > 0) throw new ValidationError(errors);

    Object.assign(transaction, {
      type: input.type,
      amount: input.amount,
      date: input.date,
      categoryId: input.categoryId,
      note: String(input.note ?? '').trim(),
    });
    this.save();
    return transaction;
  }

  deleteTransaction(id) {
    this.data.transactions = this.data.transactions.filter((transaction) => transaction.id !== id);
    this.save();
  }

  getRecurring() {
    return [...this.data.recurring].sort((a, b) => a.type.localeCompare(b.type) || b.amount - a.amount);
  }

  getRecurringRule(id) {
    return this.data.recurring.find((rule) => rule.id === id);
  }

  addRecurring({ type, amount, categoryId, startDate, endDate, note }) {
    const errors = this.validateEntry({ type, amount, date: startDate, categoryId, note });
    if (errors.date) {
      errors.startDate = errors.date;
      delete errors.date;
    }
    if (!String(note ?? '').trim()) errors.note = 'Giv den faste post et navn, fx Husleje.';
    if (endDate) {
      if (!isValidISODate(endDate)) {
        errors.endDate = 'Vælg en gyldig dato.';
      } else if (!errors.startDate && endDate < startDate) {
        errors.endDate = 'Sidste gang skal ligge efter første gang.';
      }
    }
    if (Object.keys(errors).length > 0) throw new ValidationError(errors);

    const rule = {
      id: createId('r'),
      type,
      amount,
      categoryId,
      startDate,
      endDate: endDate || null,
      note: String(note).trim(),
    };
    this.data.recurring.push(rule);
    this.save();
    return rule;
  }

  endRecurring(id) {
    const rule = this.getRecurringRule(id);
    if (!rule) return;
    rule.endDate = todayISO();
    this.save();
  }

  deleteRecurring(id) {
    this.data.recurring = this.data.recurring.filter((rule) => rule.id !== id);
    this.save();
  }

  isRecurringActive(rule) {
    const today = todayISO();
    return !rule.endDate || rule.endDate > today;
  }

  occurrenceDate(rule, monthKey) {
    if (monthKey < monthKeyOf(rule.startDate)) return null;
    const dayOfMonth = Number(rule.startDate.slice(8, 10));
    // d. 31 bliver til sidste dag i kortere måneder
    const date = `${monthKey}-${pad2(Math.min(dayOfMonth, daysInMonth(monthKey)))}`;
    if (rule.endDate && date > rule.endDate) return null;
    return date;
  }

  getEntriesForMonth(monthKey) {
    const today = todayISO();

    const single = this.data.transactions
      .filter((transaction) => monthKeyOf(transaction.date) === monthKey)
      .map((transaction) => ({ ...transaction, recurring: false }));

    const recurring = this.data.recurring
      .map((rule) => {
        const date = this.occurrenceDate(rule, monthKey);
        if (!date) return null;
        return {
          id: `${rule.id}@${monthKey}`,
          ruleId: rule.id,
          type: rule.type,
          amount: rule.amount,
          categoryId: rule.categoryId,
          date,
          note: rule.note,
          recurring: true,
        };
      })
      .filter(Boolean);

    return [...single, ...recurring]
      .map((entry) => ({ ...entry, planned: entry.date > today }))
      .sort((a, b) => b.date.localeCompare(a.date));
  }

  getMonthSummary(monthKey, extraExpense = 0) {
    let income = 0;
    let expense = extraExpense;

    this.getEntriesForMonth(monthKey).forEach((entry) => {
      if (entry.type === 'income') income += entry.amount;
      else expense += entry.amount;
    });

    const balance = income - expense;
    const ratio = income > 0 ? expense / income : (expense > 0 ? Infinity : 0);

    let level = 'ok';
    if (income === 0 && expense > 0) level = 'noIncome';
    else if (expense > income) level = 'danger';
    else if (income > 0 && ratio >= WARNING_RATIO) level = 'warning';

    return { monthKey, income, expense, balance, ratio, level };
  }

  getCategoryBreakdown(monthKey, type = 'expense') {
    const totals = new Map();
    this.getEntriesForMonth(monthKey)
      .filter((entry) => entry.type === type)
      .forEach((entry) => totals.set(entry.categoryId, (totals.get(entry.categoryId) ?? 0) + entry.amount));

    return [...totals.entries()]
      .map(([categoryId, amount]) => ({
        category: this.getCategory(categoryId) ?? { id: categoryId, name: 'Ukendt', color: '#868e96' },
        amount,
      }))
      .sort((a, b) => b.amount - a.amount);
  }

  getUpcomingWarnings(fromMonth, count = 12) {
    return Array.from({ length: count }, (_, i) => this.getMonthSummary(addMonths(fromMonth, i)))
      .filter((summary) => summary.level !== 'ok');
  }

  resetAll() {
    this.data = BudgetManager.emptyData();
    this.save();
  }

  loadDemoData() {
    const thisMonth = monthKeyOf(todayISO());
    const dateIn = (offset, day) => {
      const key = addMonths(thisMonth, offset);
      return `${key}-${pad2(Math.min(day, daysInMonth(key)))}`;
    };
    const rule = (type, kr, categoryId, startDate, note) => ({
      id: createId('r'), type, amount: kr * 100, categoryId, startDate, endDate: null, note,
    });
    const item = (type, kr, categoryId, date, note) => ({
      id: createId('t'), type, amount: Math.round(kr * 100), categoryId, date, note,
    });

    this.data.recurring = [
      rule('income', 6400, 'cat-su', dateIn(-6, 1), 'SU'),
      rule('expense', 4200, 'cat-husleje', dateIn(-6, 1), 'Husleje'),
      rule('expense', 375, 'cat-transport', dateIn(-6, 1), 'Ungdomskort'),
      rule('expense', 99, 'cat-abonnementer', dateIn(-6, 5), 'Mobilabonnement'),
      rule('expense', 129, 'cat-abonnementer', dateIn(-6, 12), 'Streaming'),
    ];

    const salary = [4100, 3850, 4520, 2980, 5200, 4300];
    const food = [[412.5, 389.75, 510.2], [455, 298.5, 402], [389, 512.25, 344], [620, 488, 530.5], [402.75, 350, 415], [377.5, 441]];
    const leisure = [350, 220, 610, 2500, 180, 450];

    this.data.transactions = [];
    for (let i = 0; i < 6; i++) {
      const offset = i - 5;
      this.data.transactions.push(item('income', salary[i], 'cat-lon', dateIn(offset, 10), 'Café-job'));
      food[i].forEach((kr, n) => this.data.transactions.push(item('expense', kr, 'cat-mad', dateIn(offset, 3 + n * 9), 'Indkøb')));
      this.data.transactions.push(item('expense', leisure[i], 'cat-fritid', dateIn(offset, 18), 'Byen med venner'));
    }

    this.data.transactions.push(
      item('income', 4000, 'cat-lon', dateIn(1, 10), 'Café-job (forventet)'),
      item('expense', 1200, 'cat-mad', dateIn(1, 15), 'Mad (budget)'),
      item('income', 4000, 'cat-lon', dateIn(2, 10), 'Café-job (forventet)'),
      item('expense', 6000, 'cat-rejse', dateIn(2, 20), 'Rejse med venner'),
    );

    this.save();
  }
}
