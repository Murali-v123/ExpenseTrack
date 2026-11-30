/**
 * Atlas Safety Guard for Administrative Scripts
 * Prevents accidental execution against MongoDB Atlas unless --i-know-this-is-production is passed.
 */
function assertSafeDatabase(scriptName = 'Script') {
  const mongoURI = process.env.MONGODB_URI || '';
  const isAtlas = mongoURI.includes('mongodb.net');
  const hasOverride = process.argv.includes('--i-know-this-is-production');

  if (isAtlas && !hasOverride) {
    console.error('================================================================');
    console.error(` [FATAL] Production database safety violation in ${scriptName}!`);
    console.error(' MONGODB_URI points to a remote MongoDB Atlas cluster (mongodb.net).');
    console.error(' Running administrative scripts against Atlas requires explicit confirmation.');
    console.error(' If you intentionally want to run this against production, pass:');
    console.error('   --i-know-this-is-production');
    console.error('================================================================');
    const isTestEnv = process.env.NODE_ENV === 'test' || process.env.JEST_WORKER_ID !== undefined;
    if (isTestEnv) {
      throw new Error(`Production database safety violation in ${scriptName}`);
    }
    process.exit(1);
  }
}

module.exports = { assertSafeDatabase };
