/**
 * Simple validation helper
 */

function validate(body, rules) {
  const errors = {};

  for (const [field, ruleStr] of Object.entries(rules)) {
    const fieldRules = ruleStr.split('|');
    const value = body[field];

    for (const rule of fieldRules) {
      if (rule === 'required') {
        if (value === undefined || value === null || value === '') {
          errors[field] = errors[field] || [];
          errors[field].push(`${field} wajib diisi.`);
        }
      }

      if (rule === 'email') {
        if (value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
          errors[field] = errors[field] || [];
          errors[field].push(`${field} harus berupa email yang valid.`);
        }
      }

      if (rule === 'numeric') {
        if (value !== undefined && value !== null && value !== '' && isNaN(Number(value))) {
          errors[field] = errors[field] || [];
          errors[field].push(`${field} harus berupa angka.`);
        }
      }

      if (rule === 'string') {
        if (value !== undefined && value !== null && typeof value !== 'string') {
          errors[field] = errors[field] || [];
          errors[field].push(`${field} harus berupa teks.`);
        }
      }

      if (rule === 'date') {
        if (value && isNaN(Date.parse(value))) {
          errors[field] = errors[field] || [];
          errors[field].push(`${field} harus berupa tanggal yang valid.`);
        }
      }

      const minMatch = rule.match(/^min:(\d+)$/);
      if (minMatch) {
        const min = parseInt(minMatch[1]);
        if (typeof value === 'string' && value.length < min) {
          errors[field] = errors[field] || [];
          errors[field].push(`${field} minimal ${min} karakter.`);
        }
      }

      const maxMatch = rule.match(/^max:(\d+)$/);
      if (maxMatch) {
        const max = parseInt(maxMatch[1]);
        if (typeof value === 'string' && value.length > max) {
          errors[field] = errors[field] || [];
          errors[field].push(`${field} maksimal ${max} karakter.`);
        }
      }

      if (rule === 'confirmed') {
        const confirmField = `${field}_confirmation`;
        if (value && body[confirmField] !== value) {
          errors[field] = errors[field] || [];
          errors[field].push(`Konfirmasi ${field} tidak cocok.`);
        }
      }

      if (rule.startsWith('after_or_equal:')) {
        const otherField = rule.split(':')[1];
        if (value && body[otherField] && new Date(value) < new Date(body[otherField])) {
          errors[field] = errors[field] || [];
          errors[field].push(`${field} harus setelah atau sama dengan ${otherField}.`);
        }
      }
    }
  }

  const hasErrors = Object.keys(errors).length > 0;
  return { valid: !hasErrors, errors };
}

module.exports = { validate };
