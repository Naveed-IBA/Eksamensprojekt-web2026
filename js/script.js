'use strict';

document.addEventListener('DOMContentLoaded', () => {
  const storage = new BudgetStorage('ezmoney-v1');
  const manager = new BudgetManager(storage);
  new App(manager);
});
