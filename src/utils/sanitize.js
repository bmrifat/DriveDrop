/**
 * Sanitizes an uploader name for safe use as a Drive folder name.
 * Strips / \ . : * ? " < > | and control characters, collapses whitespace to _,
 * limits to 60 chars, and falls back to "Unknown" if empty.
 * @param {string} name
 * @returns {string}
 */
function sanitize(name) {
  const cleaned = String(name || '')
    .replace(/[/\\.:*?"<>|\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);

  return cleaned || 'Unknown';
}

module.exports = sanitize;
