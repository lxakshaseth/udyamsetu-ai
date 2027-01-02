// Run only against an empty, disposable cluster created for this check.
const { Client } = require('pg');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

async function main() {
  const directory = process.env.AI08_TEST_CLUSTER;
  const port = Number(process.env.AI08_TEST_PORT);
  if (!directory || !Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Missing isolated cluster configuration');
  const client = new Client({ host:'127.0.0.1', port, user:'audit_user', database:'postgres', connectionTimeoutMillis:5000 });
  await client.connect();
  try {
    const actual = (await client.query('SHOW data_directory')).rows[0].data_directory;
    if (path.resolve(actual).toLowerCase() !== path.resolve(directory).toLowerCase()) throw Error('Unexpected PostgreSQL data directory');
    if ((await client.query("SELECT 1 FROM pg_namespace WHERE nspname='app'")).rowCount) throw Error('Cluster is not empty');
    await client.query('CREATE SCHEMA app; CREATE TABLE app.sources (id uuid PRIMARY KEY); CREATE TABLE app.passages (id uuid PRIMARY KEY, source_id uuid NOT NULL REFERENCES app.sources(id)); CREATE TABLE app.evaluations (id uuid PRIMARY KEY)');
    await client.query(readFileSync(path.join(__dirname, '../prisma/migrations/20261227000900_scheme_retrieval/migration.sql'), 'utf8'));
    await client.query(readFileSync(path.join(__dirname, 'install-pgvector-index-function.sql'), 'utf8'));
    const ids=Array.from({length:8},(_,i)=>`00000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`);
    await client.query('BEGIN');
    await client.query('INSERT INTO app.schemes (id,code,name) VALUES ($1,$2,$3)',[ids[0],'synthetic','Synthetic']);
    await client.query("INSERT INTO app.scheme_versions (id,scheme_id,version,published,active,effective_from) VALUES ($1,$2,'v1',true,true,now())",[ids[1],ids[0]]);
    await client.query('INSERT INTO app.sources(id) VALUES ($1),($2)',[ids[2],ids[3]]);
    await client.query('INSERT INTO app.passages(id,source_id) VALUES ($1,$2),($3,$4)',[ids[4],ids[2],ids[5],ids[3]]);
    await client.query('INSERT INTO app.scheme_version_sources VALUES ($1,$2)',[ids[1],ids[2]]);
    await client.query("INSERT INTO app.scheme_embedding_indexes(id,scheme_version_id,model_version,dimensions) VALUES ($1,$2,'v1',2)",[ids[6],ids[1]]);
    async function rejected(sql,params) { await client.query('SAVEPOINT invalid'); await assert.rejects(client.query(sql,params)); await client.query('ROLLBACK TO SAVEPOINT invalid'); }
    await rejected('INSERT INTO app.scheme_embeddings VALUES ($1,$2,$3)',[ids[6],ids[5],[1,0]]);
    await rejected('INSERT INTO app.scheme_embeddings VALUES ($1,$2,$3)',[ids[6],ids[4],[1]]);
    await rejected('INSERT INTO app.scheme_embeddings VALUES ($1,$2,$3)',[ids[6],ids[4],[0,0]]);
    await client.query('INSERT INTO app.scheme_embeddings VALUES ($1,$2,$3)',[ids[6],ids[4],[1,0]]);
    await client.query("UPDATE app.scheme_embedding_indexes SET state='READY' WHERE id=$1",[ids[6]]);
    await rejected('DELETE FROM app.scheme_embeddings WHERE index_id=$1',[ids[6]]);
    await rejected('UPDATE app.scheme_embedding_indexes SET dimensions=3 WHERE id=$1',[ids[6]]);
    const vectorInstalled = (await client.query("SELECT 1 FROM pg_extension WHERE extname='vector'")).rowCount > 0;
    if (!vectorInstalled) await rejected('SELECT app.create_scheme_hnsw_index($1)',[ids[6]]);
    await client.query('ROLLBACK');
    console.log('Migration, synthetic vector/source guards and pgvector setup function passed on disposable PostgreSQL');
    console.log(vectorInstalled ? 'pgvector detected; HNSW creation not exercised' : 'pgvector unavailable; missing-extension guard passed');
  } finally { await client.end(); }
}
main().catch(error=>{ console.error('Migration verification failed:',error.message); process.exitCode=1; });
