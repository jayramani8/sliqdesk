/**
 * Recursively strips keys starting with '$' or containing '.' to mitigate NoSQL injection.
 */
const sanitizeObject = (value) => {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeObject(item));
  }

  if (value instanceof Date) {
    return value;
  }

  const clean = {};
  for (const [key, val] of Object.entries(value)) {
    if (key.startsWith('$') || key.includes('.') || key === '__proto__' || key === 'constructor') {
      continue;
    }
    clean[key] = sanitizeObject(val);
  }
  return clean;
};

module.exports = {
  sanitizeObject,
};
