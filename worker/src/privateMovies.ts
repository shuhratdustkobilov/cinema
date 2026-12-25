const noStore = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: noStore });

async function hash(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
}

export async function issueMovieGrant(db: D1Database, owner: string, session: string) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS manual_movie_access (
    session TEXT PRIMARY KEY, owner TEXT NOT NULL, grant_hash TEXT NOT NULL, expires INTEGER NOT NULL
  )`).run();
  const token = crypto.randomUUID();
  const now = Date.now();
  await db.batch([
    db.prepare("DELETE FROM manual_movie_access WHERE expires <= ?").bind(now),
    db.prepare("INSERT OR REPLACE INTO manual_movie_access VALUES (?,?,?,?)")
      .bind(session, owner, await hash(token), now + 7200000)
  ]);
  return token;
}

function directLink(raw: string) {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && /(^|\.)filedn\.eu$/.test(url.hostname) &&
      !url.username && !url.password && !url.port && url.pathname.length > 1;
  } catch { return false; }
}

async function imageType(file: File) {
  if (!file.size || file.size > 5 * 1024 * 1024) return null;
  const b = new Uint8Array(await file.slice(0,12).arrayBuffer());
  const header = String.fromCharCode(...b);
  if (header.startsWith("\x89PNG\r\n\x1a\n")) return "image/png";
  if (header.startsWith("\xff\xd8\xff")) return "image/jpeg";
  if (header.startsWith("RIFF") && header.endsWith("WEBP")) return "image/webp";
  return null;
}

export async function privateMovies(request: Request, db: D1Database, bucket: R2Bucket | undefined,
  owner: string, session: string) {
  const token = request.headers.get("X-Movie-Grant");
  if (!token || token.length !== 36) return reply({},403);
  const digest = await hash(token);
  const access = await db.prepare("SELECT owner FROM manual_movie_access WHERE session=? AND owner=? AND grant_hash=? AND expires>?")
    .bind(session,owner,digest,Date.now()).first();
  if (!access) return reply({},403);
  if (request.method === "DELETE") {
    await db.prepare("DELETE FROM manual_movie_access WHERE session=? AND grant_hash=?").bind(session,digest).run();
    return reply({locked:true});
  }
  if (!bucket) return reply({error:"Artwork storage unavailable"},503);
  await db.prepare(`CREATE TABLE IF NOT EXISTS manual_movies (
    id INTEGER PRIMARY KEY AUTOINCREMENT, owner TEXT NOT NULL, metadata TEXT NOT NULL
  )`).run();
  const params = new URL(request.url).searchParams;
  if (request.method === "GET") {
    const image = params.get("image");
    if (image !== null) {
      if (!/^[a-f0-9-]{36}\/(poster|backdrop|logo)$/.test(image)) return reply({},400);
      const object = await bucket.get("private-movies/"+owner+"/"+image);
      if (!object) return reply({},404);
      return new Response(object.body, {headers:{...noStore,"Content-Type":object.httpMetadata?.contentType || "application/octet-stream"}});
    }
    const rows = await db.prepare("SELECT id,metadata FROM manual_movies WHERE owner=? ORDER BY id DESC")
      .bind(owner).all<{id:number;metadata:string}>();
    return reply({movies:rows.results.map(row => ({...JSON.parse(row.metadata), id:row.id}))});
  }
  if (request.method !== "POST") return reply({},405);
  const size = Number(request.headers.get("Content-Length"));
  if (!size || size > 16 * 1024 * 1024) return reply({},413);
  const data = await request.formData().catch(() => null);
  if (!data) return reply({},400);
  const field = (name: string) => String(data.get(name) || "").trim();
  const title = field("title"), year = field("year"), video = field("video"), subtitles = field("subtitles");
  const overview = field("overview"), cast = field("cast"), genres = field("genres");
  if (!title || title.length > 180 || !/^\d{4}$/.test(year) || overview.length > 5000 ||
      cast.length > 1000 || genres.length > 300 || video.length > 2048 || subtitles.length > 2048 ||
      !directLink(video) || (subtitles && (!directLink(subtitles) || !/\.(vtt|srt)$/i.test(new URL(subtitles).pathname))))
    return reply({error:"Check movie information and pCloud links"},400);

  const directory = crypto.randomUUID();
  const files: {key:string;file:File;type:string}[] = [];
  for (const name of ["poster","backdrop","logo"]) {
    const file = data.get(name) as File | string | null;
    if (name !== "poster" && (!file || (typeof file !== "string" && !file.size))) continue;
    if (!(file instanceof File)) return reply({},400);
    const type = await imageType(file);
    if (!type) return reply({error:"Use JPG, PNG or WebP up to 5 MB each"},400);
    files.push({key:directory+"/"+name,file,type});
  }
  const metadata = {title,year,overview,cast,genres,video,subtitles,rating:"18+",images:files.map(f=>f.key)};
  const written: string[] = [];
  try {
    for (const {key,file,type} of files) {
      const path = "private-movies/"+owner+"/"+key;
      await bucket.put(path,file.stream(),{httpMetadata:{contentType:type}});
      written.push(path);
    }
    const row = await db.prepare("INSERT INTO manual_movies(owner,metadata) VALUES (?,?) RETURNING id")
      .bind(owner,JSON.stringify(metadata)).first<{id:number}>();
    return reply({...metadata,id:row!.id},201);
  } catch {
    if (written.length) await bucket.delete(written).catch(()=>{});
    return reply({error:"Could not save movie"},503);
  }
}
