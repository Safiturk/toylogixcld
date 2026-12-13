import {readdir,readFile,writeFile} from 'node:fs/promises';
const dir=new URL('../supabase/migrations/',import.meta.url);
const files=(await readdir(dir)).filter(n=>n.endsWith('.sql')).sort();
const sql=['-- GENERATED: npm run db:bundle. NEW EMPTY Supabase projects only.\n'];
for(const name of files)sql.push(`\n-- Migration: ${name}\n${await readFile(new URL(name,dir),'utf8')}`);
await writeFile(new URL('../supabase/install.sql',import.meta.url),sql.join('\n'));
console.log(`Bundled ${files.length} migrations into supabase/install.sql`);
