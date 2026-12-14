/**
 * Converts a title into a URL/folder-safe slug.
 * @param {string} text
 * @returns {string}
 */
function slugify(text) {
  const slug = String(text || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

  return slug || 'collection';
}

module.exports = slugify;
