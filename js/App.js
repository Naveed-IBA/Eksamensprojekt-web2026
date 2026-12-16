'use strict';

class App {
  constructor(manager) {
    this.manager = manager;
    this.thisMonth = monthKeyOf(todayISO());
    this.currentMonth = this.thisMonth;
    this.toastTimer = null;
    this.editingId = null;

    const byId = (id) => document.getElementById(id);
    this.el = {
      tabs: document.querySelectorAll('.tab'),
      views: document.querySelectorAll('.view'),
      monthBar: byId('month-bar'),
      monthLabel: byId('month-label'),
      prevMonth: byId('prev-month'),
      nextMonth: byId('next-month'),
      todayMonth: byId('today-month'),
      overviewAlert: byId('overview-alert'),
      kpiIncome: byId('kpi-income'),
      kpiExpense: byId('kpi-expense'),
      kpiBalance: byId('kpi-balance'),
      kpiRatio: byId('kpi-ratio'),
      categoryChart: byId('category-chart'),
      monthChartCaption: byId('month-chart-caption'),
      upcoming: byId('upcoming'),
      entryForm: byId('entry-form'),
      entryFormTitle: byId('entry-form-title'),
      entrySubmit: byId('entry-submit'),
      entryCancel: byId('entry-cancel'),
      entryCategory: byId('entry-category'),
      entryPreview: byId('entry-preview'),
      entryList: byId('entry-list'),
      entryListTitle: byId('entry-list-title'),
      recurringForm: byId('recurring-form'),
      recurringCategory: byId('recurring-category'),
      recurringList: byId('recurring-list'),
      categoryForm: byId('category-form'),
      categoryLists: byId('category-lists'),
      incomeCategoryList: byId('income-category-list'),
      expenseCategoryList: byId('expense-category-list'),
      demoButton: byId('demo-button'),
      resetButton: byId('reset-button'),
      toast: byId('toast'),
    };

    const styles = getComputedStyle(document.documentElement);
    this.colors = {
      income: styles.getPropertyValue('--color-income').trim() || '#2b8a3e',
      expense: styles.getPropertyValue('--color-expense').trim() || '#e03131',
    };
    this.monthChart = new BarChart(byId('month-chart'), { onSelect: (index) => this.changeMonth(index - 5) });

    this.bindEvents();
    this.resetEntryForm();
    this.resetRecurringForm();
    this.resetCategoryForm();
    this.render();

    if (manager.storage.wasCorrupt) {
      this.toast('De gemte data kunne ikke læses, så appen er startet forfra. En kopi er gemt som backup.', 'error');
    }
  }

  bindEvents() {
    this.el.tabs.forEach((tab) => tab.addEventListener('click', () => this.showView(tab.dataset.view)));

    this.el.prevMonth.addEventListener('click', () => this.changeMonth(-1));
    this.el.nextMonth.addEventListener('click', () => this.changeMonth(1));
    this.el.todayMonth.addEventListener('click', () => this.changeMonth(0, this.thisMonth));

    this.el.entryForm.addEventListener('submit', (event) => this.onEntrySubmit(event));
    this.el.entryForm.addEventListener('change', (event) => {
      if (event.target.name === 'type') this.fillCategorySelect(this.el.entryCategory, event.target.value);
      this.updateEntryPreview();
    });
    this.el.entryForm.addEventListener('input', () => this.updateEntryPreview());
    this.el.entryCancel.addEventListener('click', () => this.resetEntryForm());

    this.el.recurringForm.addEventListener('submit', (event) => this.onRecurringSubmit(event));
    this.el.recurringForm.addEventListener('change', (event) => {
      if (event.target.name === 'type') this.fillCategorySelect(this.el.recurringCategory, event.target.value);
    });

    this.el.categoryForm.addEventListener('submit', (event) => this.onCategorySubmit(event));

    this.el.entryList.addEventListener('click', (event) => {
      const deleteButton = event.target.closest('[data-delete-entry]');
      const editButton = event.target.closest('[data-edit-entry]');
      if (deleteButton) this.deleteEntry(deleteButton.dataset.deleteEntry);
      if (editButton) this.startEdit(editButton.dataset.editEntry);
    });
    this.el.recurringList.addEventListener('click', (event) => {
      const deleteButton = event.target.closest('[data-delete-recurring]');
      const endButton = event.target.closest('[data-end-recurring]');
      if (deleteButton) this.deleteRecurring(deleteButton.dataset.deleteRecurring);
      if (endButton) this.endRecurring(endButton.dataset.endRecurring);
    });
    this.el.categoryLists.addEventListener('click', (event) => {
      const button = event.target.closest('[data-delete-category]');
      if (button) this.deleteCategory(button.dataset.deleteCategory);
    });
    this.el.upcoming.addEventListener('click', (event) => {
      const button = event.target.closest('[data-month]');
      if (button) this.changeMonth(0, button.dataset.month);
    });

    this.el.demoButton.addEventListener('click', () => this.loadDemoData());
    this.el.resetButton.addEventListener('click', () => this.resetAll());
  }

  showView(view) {
    this.el.tabs.forEach((tab) => tab.setAttribute('aria-selected', String(tab.dataset.view === view)));
    this.el.views.forEach((section) => { section.hidden = section.id !== `view-${view}`; });
    this.el.monthBar.hidden = !['overview', 'entries'].includes(view);
  }

  changeMonth(offset, monthKey = null) {
    this.currentMonth = monthKey ?? addMonths(this.currentMonth, offset);
    const form = this.el.entryForm;
    if (!form.elements.amount.value.trim()) form.elements.date.value = this.defaultDateFor(this.currentMonth);
    this.render();
  }

  hasFinePointer() {
    return window.matchMedia('(pointer: fine)').matches;
  }

  defaultDateFor(monthKey) {
    return monthKey === this.thisMonth ? todayISO() : `${monthKey}-01`;
  }

  readEntryForm() {
    const fields = this.el.entryForm.elements;
    return {
      type: fields.namedItem('type').value,
      amount: parseAmount(fields.amount.value),
      date: fields.date.value,
      categoryId: fields.categoryId.value,
      note: fields.note.value,
    };
  }

  onEntrySubmit(event) {
    event.preventDefault();
    const input = this.readEntryForm();
    const editingId = this.editingId;
    try {
      if (editingId) this.manager.updateTransaction(editingId, input);
      else this.manager.addTransaction(input);
    } catch (error) {
      this.handleError(error, this.el.entryForm);
      return;
    }
    this.currentMonth = monthKeyOf(input.date);
    this.resetEntryForm(input.type);
    let message = input.date > todayISO() ? 'Den planlagte post er gemt.' : 'Posten er gemt.';
    if (editingId) message = 'Posten er opdateret.';
    this.afterChange(message, input.type === 'expense' ? this.currentMonth : null);
    if (this.hasFinePointer()) this.el.entryForm.elements.amount.focus();
  }

  startEdit(id) {
    const transaction = this.manager.getTransaction(id);
    if (!transaction) return;
    this.resetEntryForm(transaction.type);
    this.editingId = id;

    const fields = this.el.entryForm.elements;
    fields.amount.value = (transaction.amount / 100).toFixed(2).replace('.', ',');
    fields.date.value = transaction.date;
    fields.categoryId.value = transaction.categoryId;
    fields.note.value = transaction.note;
    this.el.entryFormTitle.textContent = 'Ret post';
    this.el.entrySubmit.textContent = 'Gem ændringer';
    this.el.entryCancel.hidden = false;
    this.updateEntryPreview();

    this.el.entryForm.closest('.card').scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (this.hasFinePointer()) fields.amount.focus();
  }

  onRecurringSubmit(event) {
    event.preventDefault();
    const fields = this.el.recurringForm.elements;
    const input = {
      type: fields.namedItem('type').value,
      amount: parseAmount(fields.amount.value),
      categoryId: fields.categoryId.value,
      startDate: fields.startDate.value,
      endDate: fields.endDate.value,
      note: fields.note.value,
    };
    try {
      this.manager.addRecurring(input);
    } catch (error) {
      this.handleError(error, this.el.recurringForm);
      return;
    }
    this.resetRecurringForm(input.type);

    let warnMonth = null;
    if (input.type === 'expense') {
      const from = [this.thisMonth, monthKeyOf(input.startDate)].sort()[1];
      const danger = this.manager.getUpcomingWarnings(from, 12).find((s) => s.level === 'danger');
      warnMonth = danger ? danger.monthKey : null;
    }
    this.afterChange('Den faste post er gemt.', warnMonth);
  }

  onCategorySubmit(event) {
    event.preventDefault();
    const fields = this.el.categoryForm.elements;
    const input = {
      name: fields.name.value,
      type: fields.namedItem('type').value,
      color: fields.color.value,
    };
    try {
      this.manager.addCategory(input);
    } catch (error) {
      this.handleError(error, this.el.categoryForm);
      return;
    }
    this.resetCategoryForm(input.type);
    this.afterChange(`Kategorien "${input.name.trim()}" er oprettet.`);
  }

  updateEntryPreview() {
    const preview = this.el.entryPreview;
    const { type, amount, date } = this.readEntryForm();
    if (type !== 'expense' || !Number.isInteger(amount) || amount <= 0 || !isValidISODate(date)) {
      preview.hidden = true;
      return;
    }

    const monthKey = monthKeyOf(date);
    const original = this.editingId ? this.manager.getTransaction(this.editingId) : null;
    const alreadyCounted = original && original.type === 'expense' && monthKeyOf(original.date) === monthKey ? original.amount : 0;
    const summary = this.manager.getMonthSummary(monthKey, amount - alreadyCounted);
    if (summary.level === 'ok') {
      preview.hidden = true;
      return;
    }

    const month = escapeHtml(monthLabel(monthKey));
    if (summary.level === 'noIncome') {
      preview.className = 'alert alert-warning';
      preview.innerHTML = `<strong>Ingen indtægter i ${month}</strong>Appen kan ikke vurdere, om du har råd, før du tilføjer de forventede indtægter, fx løn eller SU som faste poster.`;
    } else if (summary.level === 'danger') {
      preview.className = 'alert alert-danger';
      preview.innerHTML = `<strong>Advarsel: Underskud</strong>Med denne udgift bliver udgifterne i ${month} ${escapeHtml(formatKr(-summary.balance))} større end de forventede indtægter.`;
    } else {
      preview.className = 'alert alert-warning';
      preview.innerHTML = `<strong>Pas på</strong>Med denne udgift bruger du ${Math.round(summary.ratio * 100)} % af de forventede indtægter i ${month}.`;
    }
    preview.hidden = false;
  }

  resetEntryForm(type = 'expense') {
    const form = this.el.entryForm;
    form.reset();
    form.elements.namedItem('type').value = type;
    form.elements.date.value = this.defaultDateFor(this.currentMonth);
    this.fillCategorySelect(this.el.entryCategory, type);
    this.el.entryPreview.hidden = true;
    this.editingId = null;
    this.el.entryFormTitle.textContent = 'Ny post';
    this.el.entrySubmit.textContent = 'Gem post';
    this.el.entryCancel.hidden = true;
    this.showErrors(form, {});
  }

  resetRecurringForm(type = 'expense') {
    const form = this.el.recurringForm;
    form.reset();
    form.elements.namedItem('type').value = type;
    form.elements.startDate.value = todayISO();
    this.fillCategorySelect(this.el.recurringCategory, type);
    this.showErrors(form, {});
  }

  resetCategoryForm(type = 'expense') {
    const form = this.el.categoryForm;
    form.reset();
    form.elements.namedItem('type').value = type;
    const palette = ['#4263eb', '#0ca678', '#f76707', '#ae3ec9', '#1098ad', '#d6336c', '#74b816'];
    form.elements.color.value = palette[this.manager.getCategories().length % palette.length];
    this.showErrors(form, {});
  }

  fillCategorySelect(select, type) {
    const previous = select.value;
    const categories = this.manager.getCategories(type);
    select.innerHTML = '<option value="">Vælg kategori</option>'
      + categories.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('');
    if (categories.some((c) => c.id === previous)) select.value = previous;
  }

  showErrors(form, errors) {
    let firstInvalid = null;
    form.querySelectorAll('[data-error-for]').forEach((element) => {
      const field = element.dataset.errorFor;
      const message = errors[field] ?? '';
      element.textContent = message;

      const input = form.elements.namedItem(field);
      if (input instanceof HTMLElement) {
        input.setAttribute('aria-invalid', message ? 'true' : 'false');
        if (message && !firstInvalid) firstInvalid = input;
      }
    });
    if (firstInvalid) firstInvalid.focus();
  }

  handleError(error, form) {
    if (error instanceof ValidationError) {
      this.showErrors(form, error.errors);
    } else {
      console.error(error);
      this.toast(error.message || 'Der skete en uventet fejl. Prøv igen.', 'error');
    }
  }

  afterChange(message, checkMonth = null) {
    this.render();
    if (this.manager.saveFailed) {
      this.toast('Ændringen er lavet, men kunne ikke gemmes i browseren. Den forsvinder, når siden lukkes.', 'error');
      return;
    }
    if (checkMonth) {
      const summary = this.manager.getMonthSummary(checkMonth);
      if (summary.level === 'danger') {
        this.toast(`${message} Advarsel: underskud på ${formatKr(-summary.balance)} i ${monthLabel(checkMonth)}.`, 'warning');
        return;
      }
      if (summary.level === 'noIncome') {
        this.toast(`${message} Bemærk: der er ingen indtægter i ${monthLabel(checkMonth)}.`, 'warning');
        return;
      }
    }
    this.toast(message);
  }

  deleteEntry(id) {
    const transaction = this.manager.getTransaction(id);
    if (!transaction) return;
    const name = transaction.note || this.manager.getCategory(transaction.categoryId)?.name || 'posten';
    if (!confirm(`Slet "${name}" på ${formatKr(transaction.amount)}?`)) return;
    this.manager.deleteTransaction(id);
    if (this.editingId === id) this.resetEntryForm();
    this.afterChange('Posten er slettet.');
  }

  endRecurring(id) {
    const rule = this.manager.getRecurringRule(id);
    if (!rule) return;
    if (!confirm(`Stop "${rule.note}" fra i dag? Tidligere måneder bevares.`)) return;
    this.manager.endRecurring(id);
    this.afterChange(`"${rule.note}" er stoppet.`);
  }

  deleteRecurring(id) {
    const rule = this.manager.getRecurringRule(id);
    if (!rule) return;
    if (!confirm(`Slet "${rule.note}" helt? Den forsvinder fra alle måneder, også tidligere. Vil du kun stoppe den, så brug "Stop".`)) return;
    this.manager.deleteRecurring(id);
    this.afterChange('Den faste post er slettet.');
  }

  deleteCategory(id) {
    const category = this.manager.getCategory(id);
    if (!category) return;
    const usage = this.manager.countUsage(id);
    const fallback = this.manager.getCategory(FALLBACK_CATEGORY[category.type]).name;
    const extra = usage > 0 ? ` ${usage} post(er) flyttes til "${fallback}".` : '';
    if (!confirm(`Slet kategorien "${category.name}"?${extra}`)) return;
    try {
      this.manager.deleteCategory(id);
    } catch (error) {
      this.handleError(error);
      return;
    }
    this.afterChange('Kategorien er slettet.');
  }

  loadDemoData() {
    const hasData = this.manager.data.transactions.length > 0 || this.manager.data.recurring.length > 0;
    if (hasData && !confirm('Eksempeldata erstatter dine nuværende poster og faste poster. Fortsæt?')) return;
    this.manager.loadDemoData();
    this.currentMonth = this.thisMonth;
    this.afterChange('Eksempeldata er indlæst. Se Oversigt.');
  }

  resetAll() {
    if (!confirm('Slet ALLE poster, faste poster og egne kategorier? Det kan ikke fortrydes.')) return;
    this.manager.resetAll();
    this.afterChange('Alle data er slettet.');
  }

  toast(message, type = 'info') {
    const toast = this.el.toast;
    toast.textContent = message;
    toast.className = `toast toast-${type}`;
    toast.hidden = false;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { toast.hidden = true; }, type === 'info' ? 3500 : 6000);
  }

  render() {
    this.el.monthLabel.textContent = capitalize(monthLabel(this.currentMonth));
    this.fillCategorySelect(this.el.entryCategory, this.el.entryForm.elements.namedItem('type').value);
    this.fillCategorySelect(this.el.recurringCategory, this.el.recurringForm.elements.namedItem('type').value);
    this.renderOverview();
    this.renderEntries();
    this.renderRecurring();
    this.renderCategories();
    this.updateEntryPreview();
  }

  renderOverview() {
    const summary = this.manager.getMonthSummary(this.currentMonth);
    const entryCount = this.manager.getEntriesForMonth(this.currentMonth).length;

    this.el.kpiIncome.textContent = formatKr(summary.income);
    this.el.kpiExpense.textContent = formatKr(summary.expense);
    this.el.kpiBalance.textContent = formatKr(summary.balance);
    this.el.kpiBalance.className = `kpi-value ${summary.balance < 0 ? 'amount-expense' : 'amount-income'}`;
    if (summary.income > 0) {
      this.el.kpiRatio.textContent = `${Math.round(summary.ratio * 100)} % af indtægterne er brugt eller planlagt`;
    } else {
      this.el.kpiRatio.textContent = summary.expense > 0 ? 'Ingen indtægter i denne måned' : 'Ingen poster endnu';
    }

    this.renderAlert(summary, entryCount);
    this.renderMonthChart();
    this.renderCategoryChart(summary);
    this.renderUpcoming();
  }

  renderAlert(summary, entryCount) {
    const month = monthLabel(this.currentMonth);
    let level;
    let title;
    let text;

    if (entryCount === 0) {
      level = 'info';
      title = 'Ingen poster i denne måned';
      text = 'Tilføj indtægter og udgifter under "Poster", eller opret faste poster som SU og husleje.';
    } else if (summary.level === 'noIncome') {
      level = 'warning';
      title = 'Ingen indtægter registreret';
      text = `Der er ${formatKr(summary.expense)} i udgifter i ${month}, men ingen indtægter. Tilføj de forventede indtægter, fx løn eller SU som faste poster, så advarslerne passer.`;
    } else if (summary.level === 'danger') {
      level = 'danger';
      title = 'Advarsel: Udgifterne er større end indtægterne';
      text = `Du mangler ${formatKr(-summary.balance)} i ${month}. Overvej at udskyde eller skære ned på planlagte udgifter.`;
    } else if (summary.level === 'warning') {
      level = 'warning';
      title = 'Pas på: Budgettet er stramt';
      text = `Udgifterne er ${Math.round(summary.ratio * 100)} % af indtægterne. Der er kun ${formatKr(summary.balance)} tilbage.`;
    } else {
      level = 'ok';
      title = 'Budgettet hænger sammen';
      text = `Der er ${formatKr(summary.balance)} tilbage i ${month} efter alle udgifter.`;
    }

    this.el.overviewAlert.className = `alert alert-${level}`;
    this.el.overviewAlert.innerHTML = `<strong>${escapeHtml(title)}</strong>${escapeHtml(text)}`;
  }

  renderMonthChart() {
    const keys = Array.from({ length: 12 }, (_, i) => addMonths(this.currentMonth, i - 5));
    const summaries = keys.map((key) => this.manager.getMonthSummary(key));
    const firstFuture = keys.findIndex((key) => key > this.thisMonth);

    this.monthChart.render({
      labels: keys.map(shortMonthLabel),
      series: [
        { name: 'Indtægter', color: this.colors.income, values: summaries.map((s) => s.income) },
        { name: 'Udgifter', color: this.colors.expense, values: summaries.map((s) => s.expense) },
      ],
      highlightIndex: 5,
      plannedFrom: firstFuture === -1 ? Infinity : firstFuture,
      title: `Søjlediagram over indtægter og udgifter fra ${monthLabel(keys[0])} til ${monthLabel(keys[11])}`,
    });

    const selected = summaries[5];
    this.el.monthChartCaption.textContent = `${capitalize(monthLabel(this.currentMonth))}: indtægter ${formatKr(selected.income)} `
      + `og udgifter ${formatKr(selected.expense)} Tryk på en måned i diagrammet for at vælge den.`;
  }

  renderCategoryChart(summary) {
    const rows = this.manager.getCategoryBreakdown(this.currentMonth, 'expense');
    if (rows.length === 0) {
      this.el.categoryChart.innerHTML = '<p class="empty">Ingen udgifter i denne måned.</p>';
      return;
    }

    const largest = rows[0].amount;
    this.el.categoryChart.innerHTML = `<ul class="list">${rows.map(({ category, amount }) => {
      const shareOfExpenses = Math.round((amount / summary.expense) * 100);
      const shareOfIncome = summary.income > 0 ? `${Math.round((amount / summary.income) * 100)} % af indtægterne` : 'ingen indtægter';
      return `
        <li class="cat-row">
          <div class="cat-row-head">
            <span class="dot" style="background:${escapeHtml(category.color)}"></span>
            <span class="cat-name">${escapeHtml(category.name)}</span>
            <span class="cat-amount">${escapeHtml(formatKr(amount))}</span>
          </div>
          <div class="bar-track" aria-hidden="true">
            <div class="bar-fill" style="width:${((amount / largest) * 100).toFixed(1)}%;background:${escapeHtml(category.color)}"></div>
          </div>
          <p class="cat-meta">${shareOfExpenses} % af udgifterne · ${shareOfIncome}</p>
        </li>`;
    }).join('')}</ul>`;
  }

  renderUpcoming() {
    const warnings = this.manager.getUpcomingWarnings(this.thisMonth, 12);
    if (warnings.length === 0) {
      this.el.upcoming.innerHTML = '<p class="empty">Ingen advarsler de næste 12 måneder.</p>';
      return;
    }
    this.el.upcoming.innerHTML = `<ul class="list">${warnings.map((s) => `
      <li>
        <button class="upcoming-item" type="button" data-month="${s.monthKey}">
          <span class="upcoming-month">${escapeHtml(capitalize(monthLabel(s.monthKey)))}</span>
          ${{ danger: '<span class="badge badge-danger">Underskud</span>', warning: '<span class="badge badge-warning">Stramt</span>', noIncome: '<span class="badge badge-warning">Ingen indtægt</span>' }[s.level]}
          <span class="entry-amount ${s.balance < 0 ? 'amount-expense' : 'amount-income'}">${escapeHtml(formatKr(s.balance))}</span>
        </button>
      </li>`).join('')}</ul>`;
  }

  renderEntries() {
    const entries = this.manager.getEntriesForMonth(this.currentMonth);
    this.el.entryListTitle.textContent = `Poster i ${monthLabel(this.currentMonth)}`;

    if (entries.length === 0) {
      this.el.entryList.innerHTML = '<p class="empty">Ingen poster i denne måned endnu.</p>';
      return;
    }

    this.el.entryList.innerHTML = `<ul class="list">${entries.map((entry) => {
      const category = this.manager.getCategory(entry.categoryId) ?? { name: 'Ukendt', color: '#868e96' };
      const title = entry.note || category.name;
      const sign = entry.type === 'expense' ? '−' : '+';
      const badges = (entry.planned ? '<span class="badge badge-planned">Planlagt</span>' : '')
        + (entry.recurring ? '<span class="badge">Fast</span>' : '');
      const action = entry.recurring
        ? '<span class="icon-placeholder" aria-hidden="true"></span>'
        : `<button class="icon-btn icon-btn-danger" type="button" data-delete-entry="${escapeHtml(entry.id)}" aria-label="Slet ${escapeHtml(title)}">&times;</button>`;
      const main = `<span class="entry-title">${escapeHtml(title)}</span>`
        + `<span class="entry-meta">${escapeHtml(category.name)} · ${escapeHtml(formatDate(entry.date))}${badges}</span>`;
      return `
        <li class="entry">
          <span class="dot" style="background:${escapeHtml(category.color)}"></span>
          ${entry.recurring
            ? `<div class="entry-main">${main}</div>`
            : `<button class="entry-main" type="button" data-edit-entry="${escapeHtml(entry.id)}" aria-label="Ret ${escapeHtml(title)}">${main}</button>`}
          <span class="entry-amount amount-${entry.type}">${sign}${escapeHtml(formatKr(entry.amount))}</span>
          ${action}
        </li>`;
    }).join('')}</ul>`;
  }

  renderRecurring() {
    const rules = this.manager.getRecurring();
    if (rules.length === 0) {
      this.el.recurringList.innerHTML = '<p class="empty">Ingen faste poster endnu. Start fx med SU og husleje.</p>';
      return;
    }

    this.el.recurringList.innerHTML = `<ul class="list">${rules.map((rule) => {
      const category = this.manager.getCategory(rule.categoryId) ?? { name: 'Ukendt', color: '#868e96' };
      const day = Number(rule.startDate.slice(8, 10));
      const active = this.manager.isRecurringActive(rule);
      const period = rule.endDate
        ? `fra ${formatDateLong(rule.startDate)} til ${formatDateLong(rule.endDate)}`
        : `fra ${formatDateLong(rule.startDate)}`;
      const sign = rule.type === 'expense' ? '−' : '+';
      const canStop = active && rule.startDate <= todayISO();
      return `
        <li class="entry">
          <span class="dot" style="background:${escapeHtml(category.color)}"></span>
          <div class="entry-main">
            <span class="entry-title">${escapeHtml(rule.note)}${active ? '' : '<span class="badge">Stoppet</span>'}</span>
            <span class="entry-meta">${escapeHtml(category.name)} · d. ${day} hver måned · ${escapeHtml(period)}</span>
          </div>
          <span class="entry-amount amount-${rule.type}">${sign}${escapeHtml(formatKr(rule.amount))}</span>
          ${canStop ? `<button class="text-btn" type="button" data-end-recurring="${escapeHtml(rule.id)}">Stop</button>` : ''}
          <button class="icon-btn icon-btn-danger" type="button" data-delete-recurring="${escapeHtml(rule.id)}" aria-label="Slet ${escapeHtml(rule.note)}">&times;</button>
        </li>`;
    }).join('')}</ul>`;
  }

  renderCategories() {
    const renderList = (type) => `<ul class="list">${this.manager.getCategories(type).map((category) => {
      const usage = this.manager.countUsage(category.id);
      const action = category.builtIn
        ? '<span class="icon-placeholder" aria-hidden="true"></span>'
        : `<button class="icon-btn icon-btn-danger" type="button" data-delete-category="${escapeHtml(category.id)}" aria-label="Slet kategorien ${escapeHtml(category.name)}">&times;</button>`;
      return `
        <li class="entry">
          <span class="dot" style="background:${escapeHtml(category.color)}"></span>
          <div class="entry-main">
            <span class="entry-title">${escapeHtml(category.name)}</span>
            <span class="entry-meta">${category.builtIn ? 'Indbygget' : 'Egen kategori'} · ${usage} ${usage === 1 ? 'post' : 'poster'}</span>
          </div>
          ${action}
        </li>`;
    }).join('')}</ul>`;

    this.el.incomeCategoryList.innerHTML = renderList('income');
    this.el.expenseCategoryList.innerHTML = renderList('expense');
  }
}
