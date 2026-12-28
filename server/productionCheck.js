// Settings that are only a warning on a developer's machine but unsafe on a public address.
const PUBLIC_DEFAULTS = ['Admin@1234'];

function productionProblems(env = process.env) {
  if (env.NODE_ENV !== 'production') return [];
  const problems = [];
  if (Buffer.byteLength(env.AUTH_SECRET || '') < 32) problems.push('AUTH_SECRET must be a random value of at least 32 characters');
  if (!env.ADMIN_PASSWORD || PUBLIC_DEFAULTS.includes(env.ADMIN_PASSWORD)) problems.push('ADMIN_PASSWORD must be set to a private value');
  return problems;
}

module.exports = { productionProblems };
