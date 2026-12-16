'use strict';

class BudgetStorage {
  constructor(key) {
    this.key = key;
    this.wasCorrupt = false;
  }

  load() {
    let raw = null;
    try {
      raw = localStorage.getItem(this.key);
      if (raw === null) return null;

      const data = JSON.parse(raw);
      const isValid = data
        && Array.isArray(data.categories)
        && Array.isArray(data.transactions)
        && Array.isArray(data.recurring);
      if (!isValid) throw new Error('Data har et ukendt format');
      return data;
    } catch (error) {
      console.error('Kunne ikke læse gemte data:', error);
      if (raw !== null) {
        this.wasCorrupt = true;
        this.backup(raw);
      }
      return null;
    }
  }

  save(data) {
    try {
      localStorage.setItem(this.key, JSON.stringify(data));
      return true;
    } catch (error) {
      console.error('Kunne ikke gemme data:', error);
      return false;
    }
  }

  backup(raw) {
    try {
      localStorage.setItem(`${this.key}-backup`, raw);
    } catch (error) {
      console.error('Kunne ikke lave backup:', error);
    }
  }
}
