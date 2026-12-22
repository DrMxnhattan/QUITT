import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";
import { createGunzip } from "node:zlib";

const NAME = /^[a-z_]+$/;

/** Puts back the lines of a copy. The database needs its tables, and they must be empty. Returns how many rows it wrote. */
export async function restore(query, lines) {
  const { rows: [found] } = await query("select count(*)::int as n from users", []);
  if (found.n > 0) throw new Error("Esta base de datos ya tiene usuarios. Restaura la copia en una vacía.");
  let written = 0;
  for await (const line of lines) {
    if (!line) continue;
    const cut = line.indexOf("\t");
    const table = line.slice(0, cut);
    const row = line.slice(cut + 1);
    // Only the columns that the copy has. Those added later take their default value.
    const columns = Object.keys(JSON.parse(row));
    if (![table, ...columns].every((name) => NAME.test(name))) throw new Error("La copia no tiene el formato esperado.");
    const list = columns.map((name) => `"${name}"`).join(", ");
    await query(`insert into "${table}" (${list}) select ${list} from jsonb_populate_record(null::"${table}", $1::jsonb)`, [row]);
    written++;
  }
  return written;
}

/** The lines of a copy, from a file or from the newest one in the bucket. */
async function* open(source) {
  let stream;
  if (source === "ultima") {
    const { AwsClient } = await import("aws4fetch");
    const { BACKUP_BUCKET: name, BACKUP_ENDPOINT, BACKUP_REGION: region = "auto", BACKUP_ACCESS_KEY_ID: accessKeyId, BACKUP_SECRET_ACCESS_KEY: secretAccessKey } = process.env;
    const { protocol, host } = new URL(BACKUP_ENDPOINT);
    const url = process.env.BACKUP_PATH_STYLE === "1" ? `${protocol}//${host}/${name}` : `${protocol}//${name}.${host}`;
    const client = new AwsClient({ accessKeyId, secretAccessKey, region, service: "s3" });
    const list = await (await client.fetch(`${url}/?list-type=2&prefix=quitt-`)).text();
    // The names carry the date, so the last one in order is the newest.
    const key = [...list.matchAll(/<Key>([^<]+)<\/Key>/g)].map((match) => match[1]).sort().at(-1);
    if (!key) throw new Error("No hay copias guardadas.");
    console.log("Copia: " + key);
    const response = await client.fetch(`${url}/${key}`);
    if (!response.ok) throw new Error(`No se pudo leer la copia (${response.status}).`);
    stream = Readable.fromWeb(response.body);
  } else stream = createReadStream(source);
  // Created right where its lines are read: it loses those that arrive before somebody asks for them.
  yield* createInterface({ input: stream.pipe(createGunzip()), crlfDelay: Infinity });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [source] = process.argv.slice(2);
  if (!process.env.DATABASE_URL || !source) {
    console.error("Uso: DATABASE_URL=… npm run db:restore -- ultima    (o la ruta de un archivo)");
    process.exit(1);
  }
  const { Client } = await import("pg");
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query("begin");
    const written = await restore((text, values) => client.query(text, values), open(source));
    await client.query("commit");
    console.log(`Listo: ${written} filas restauradas.`);
  } catch (error) {
    await client.query("rollback");
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}
