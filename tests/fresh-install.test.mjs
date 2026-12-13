import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

const root=new URL('../',import.meta.url);
const read=p=>readFile(new URL(p,root),'utf8');

test('empty installation applies every migration and securely bootstraps the first administrator',async()=>{
 const db=new PGlite();
 const admin='11111111-1111-4111-8111-111111111111';
 const customer='22222222-2222-4222-8222-222222222222';
 try{
  // Model only Supabase-managed services; application tables must come from migrations.
  await db.exec(`
   create role anon nologin;
   create role authenticated nologin;
   create role service_role nologin bypassrls;
   create schema auth;
   grant usage on schema auth to anon,authenticated,service_role;
   create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,
    raw_user_meta_data jsonb default '{}',banned_until timestamptz,deleted_at timestamptz);
   create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid; $$;
   create function auth.jwt() returns jsonb language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'); $$;
   create table auth.mfa_factors(id uuid primary key,user_id uuid references auth.users(id),status text,factor_type text);
   create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id),factor_id uuid references auth.mfa_factors(id),aal text,not_after timestamptz);
   create schema storage;
   create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
   create table storage.objects(bucket_id text,name text);
   alter table storage.objects enable row level security;
   grant usage on schema storage to anon,authenticated,service_role;
   grant select,insert,delete on storage.objects to anon,authenticated;
   alter default privileges in schema public grant all on tables to service_role;
   alter default privileges in schema public grant usage,select on sequences to service_role;
  `);
  const files=(await readdir(new URL('supabase/migrations/',root))).filter(x=>x.endsWith('.sql')).sort();
  for(const name of files){
   try{await db.exec(await read(`supabase/migrations/${name}`));}
   catch(error){throw new Error(`Fresh migration failed: ${name}`,{cause:error});}
  }
  assert.equal((await db.query('select count(*)::int n from public.utilizatori')).rows[0].n,0);
  assert.deepEqual((await db.query('select id from storage.buckets order by id')).rows.map(r=>r.id),['order-receipts','product-images']);
  assert.equal((await db.query("select prosecdef from pg_proc where oid='public.record_stock_movement(bigint,public.stock_movement_type,integer,text,text,uuid)'::regprocedure")).rows[0].prosecdef,false);
  await db.exec("insert into storage.objects values('product-images','products/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.png')");
  // An ordinary registration starts pending, never admin.
  await db.query('insert into auth.users(id,email) values($1,$2)',[admin,'maintainer@example.invalid']);
  const bootstrap=(await read('supabase/bootstrap-admin.sql')).replace('00000000-0000-0000-0000-000000000000',admin);
  assert.equal((await db.query('select rol from public.utilizatori')).rows[0].rol,'user');
  await assert.rejects(db.exec(bootstrap),/confirmed Auth user/);
  await db.exec('rollback');
  await db.query('update auth.users set email_confirmed_at=now() where id=$1',[admin]);
  await db.exec(bootstrap);
  assert.equal((await db.query('select rol from public.utilizatori')).rows[0].rol,'admin');
  await assert.rejects(db.exec(bootstrap),/Administrator already exists/);
  await db.exec('rollback');
  await db.exec(await read('supabase/demo-products.sql'));
  await db.exec(await read('supabase/demo-products.sql'));
  assert.equal((await db.query('select count(*)::int n from public.produse')).rows[0].n,2);
  const session='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const factor='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  await db.query("insert into auth.mfa_factors values($1,$2,'verified','totp')",[factor,admin]);
  await db.query("insert into auth.sessions values($1,$2,$3,'aal2',null)",[session,admin,factor]);
  const login=async(user,aal,sid)=>{
   await db.exec('reset role');
   await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)",[user,JSON.stringify({sub:user,aal,session_id:sid})]);
   await db.exec('set role authenticated');
  };
  await login(admin,'aal1',session);
  assert.equal((await db.query('select public.toylogix_is_admin() ok')).rows[0].ok,false);
  assert.equal((await db.query('select * from public.produse')).rows.length,0);
  await login(admin,'aal2',session);
  assert.equal((await db.query('select public.toylogix_is_admin() ok')).rows[0].ok,true);
  assert.equal((await db.query("select * from storage.objects where bucket_id='product-images'")).rows.length,1);
  const product=(await db.query('select id from public.produse order by id limit 1')).rows[0].id;
  await db.query("select public.record_stock_movement($1,'stock_in',10,'Demo opening stock',null,null)",[product]);
  await db.exec('reset role');
  await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[customer,'customer@example.invalid']);
  const customerSession='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  await db.query("insert into auth.sessions values($1,$2,null,'aal1',null)",[customerSession,customer]);
  await login(customer,'aal1',customerSession);
  assert.equal((await db.query('select * from public.produse')).rows.length,0);
  await assert.rejects(db.exec("update public.utilizatori set rol='admin'"),/Cannot change/);
  await login(admin,'aal2',session);
  await db.query("update public.utilizatori set status='approved' where auth_user_id=$1",[customer]);
  await login(customer,'aal1',customerSession);
  assert.equal((await db.query('select * from public.produse')).rows.length,2);
  assert.equal((await db.query("select * from storage.objects where bucket_id='product-images'")).rows.length,0);
  await assert.rejects(db.exec("update public.produse set stoc_actual=999"),/permission denied/);
  await db.exec('reset role; set role anon');
  await assert.rejects(db.exec('select * from public.utilizatori'),/permission denied/);
  assert.equal((await db.query("select * from storage.objects where bucket_id='order-receipts'")).rows.length,0);
 }finally{await db.close();}
});
