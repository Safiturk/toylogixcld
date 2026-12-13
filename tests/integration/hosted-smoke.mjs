// Explicit opt-in only: creates synthetic data in a NEW staging project.
// Reads .env.local via node --env-file; never run against an existing deployment.
import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {randomBytes,randomUUID,createHmac} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';

const ref=process.env.HOSTED_TEST_PROJECT_REF;
assert.equal(process.env.RUN_HOSTED_SMOKE,'1','Set RUN_HOSTED_SMOKE=1 deliberately');
assert.ok(ref&&/^[a-z]{20}$/.test(ref),'Explicit staging project ref required');
const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
assert.equal(url,`https://${ref}.supabase.co`,'Project mismatch: refusing all mutations');
const origin=process.env.AUTH_SITE_URL;
assert.equal(origin,'http://localhost:3001','Test only the separate local app');
const auth={persistSession:false,autoRefreshToken:false,detectSessionInUrl:false};
const client=()=>createClient(url,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,{auth});
const service=createClient(url,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth});
const run=randomUUID().slice(0,8),password=randomBytes(30).toString('base64url')+'!aA9';
const checks=[],accounts=[],sessions=[];
const ok=(result,label)=>{if(result.error)throw new Error(`${label}: ${result.error.message}`);return result.data;};
const pass=label=>{checks.push(label);console.log('PASS:',label);};
const api=async(path,body,token,contentType='application/json')=>fetch(origin+path,{method:'POST',headers:{Origin:origin,...(contentType?{'Content-Type':contentType}:{}),...(token?{Authorization:`Bearer ${token}`}:{})},body:contentType?JSON.stringify(body):body});
const token=async c=>(await c.auth.getSession()).data.session.access_token;
const totp=secret=>{
 const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let bits='';
 for(const char of secret.replace(/=+$/,''))bits+=alphabet.indexOf(char).toString(2).padStart(5,'0');
 const bytes=Buffer.from(bits.match(/.{8}/g).map(x=>parseInt(x,2)));
 const time=Buffer.alloc(8);time.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
 const digest=createHmac('sha1',bytes).update(time).digest(),offset=digest.at(-1)&15;
 return ((digest.readUInt32BE(offset)&0x7fffffff)%1000000).toString().padStart(6,'0');
};
let success=false,admin,customer,stranger,product,order;
try{
 const listed=ok(await service.auth.admin.listUsers({page:1,perPage:1000}),'Inspect new project');
 const products=ok(await service.from('produse').select('id,cod_bara'),'Inspect inventory');
 if(listed.users.length||products.length){
  assert.equal(process.env.HOSTED_TEST_ALLOW_SYNTHETIC_HISTORY,'1','Refusing existing data without explicit synthetic-history opt-in');
  assert.ok(listed.users.every(u=>/^cld-(customer|admin|stranger)-[a-f0-9]{8}@example.com$/.test(u.email)),'Existing non-test user; aborting');
  const profiles=ok(await service.from('utilizatori').select('rol,status,is_active'),'Inspect retained profiles');
  assert.ok(profiles.every(p=>p.rol==='user'&&p.status==='rejected'&&p.is_active===false),'Existing active profile; aborting');
  assert.ok(products.every(p=>/^CLD-SMOKE-[a-f0-9]{8}$/.test(p.cod_bara)),'Existing non-test inventory; aborting');
 }
 pass('Staging identity and empty-project guard');

 // GenerateLink creates a confirmation token without sending any email.
 const email=`cld-customer-${run}@example.com`;
 const generated=ok(await service.auth.admin.generateLink({type:'signup',email,password,options:{data:{nume_complet:'Synthetic customer',telefon:'0712345678',nume_firma:'Synthetic Demo'}}}),'Generate synthetic confirmation');
 customer={id:generated.user.id,email,client:client()};accounts.push(customer);
 let login=await customer.client.auth.signInWithPassword({email,password});
 assert.equal(login.error?.code,'email_not_confirmed');
 ok(await customer.client.auth.verifyOtp({token_hash:generated.properties.hashed_token,type:'signup'}),'Verify email token');
 sessions.push(customer.client);
 const pending=ok(await service.from('utilizatori').select('rol,status').eq('auth_user_id',customer.id).single(),'Read pending profile');
 assert.deepEqual(pending,{rol:'user',status:'pending'});
 let response=await api('/api/auth/login',{email,password});assert.equal(response.status,403);
 pass('Real Auth confirmation token, pending profile and application approval gate');

 const adminEmail=`cld-admin-${run}@example.com`;
 const created=ok(await service.auth.admin.createUser({email:adminEmail,password,email_confirm:true,user_metadata:{nume_complet:'Synthetic administrator',telefon:'0712345678'}}),'Create staging admin');
 admin={id:created.user.id,email:adminEmail,client:client()};accounts.push(admin);
 ok(await service.from('utilizatori').update({rol:'admin',status:'approved'}).eq('auth_user_id',admin.id).select('id').single(),'Bootstrap synthetic admin');
 response=await api('/api/auth/login',{email:adminEmail,password});assert.equal(response.status,200);
 const adminLogin=await response.json();assert.equal(adminLogin.destination,'/account/security');
 ok(await admin.client.auth.setSession(adminLogin.session),'Set admin session');sessions.push(admin.client);
 assert.equal(ok(await admin.client.rpc('toylogix_is_admin'),'AAL1 admin check'),false);
 const factor=ok(await admin.client.auth.mfa.enroll({factorType:'totp',friendlyName:'Synthetic smoke test'}),'Enroll real TOTP');
 ok(await admin.client.auth.mfa.challengeAndVerify({factorId:factor.id,code:totp(factor.totp.secret)}),'Verify real TOTP');
 assert.equal(ok(await admin.client.rpc('toylogix_is_admin'),'AAL2 admin check'),true);
 pass('Application admin login, real TOTP enrollment and AAL1/AAL2 database enforcement');

 ok(await admin.client.from('utilizatori').update({status:'approved'}).eq('auth_user_id',customer.id),'Approve customer');
 response=await api('/api/auth/login',{email,password});assert.equal(response.status,200);
 const customerLogin=await response.json();ok(await customer.client.auth.setSession(customerLogin.session),'Set customer session');
 const s=ok(await service.auth.admin.createUser({email:`cld-stranger-${run}@example.com`,password,email_confirm:true}),'Create isolation account');
 stranger={id:s.user.id,email:s.user.email,client:client()};accounts.push(stranger);
 ok(await service.from('utilizatori').update({status:'approved'}).eq('auth_user_id',stranger.id),'Approve isolation account');
 ok(await stranger.client.auth.signInWithPassword({email:stranger.email,password}),'Sign in isolation account');sessions.push(stranger.client);
 const escalation=await customer.client.from('utilizatori').update({rol:'admin'}).eq('auth_user_id',customer.id);
 assert.ok(escalation.error,'Customer self-promotion must fail');
 pass('Customer approval, application login and self-promotion rejection');

 product=ok(await admin.client.from('produse').insert({cod_bara:`CLD-SMOKE-${run}`,nume_produs:'Synthetic smoke-test blocks',categorie:'Demo',brand:'Synthetic',varsta_recomandata:'3+',material:'Lemn',pret_retail:20,pret_engros:10,bucati_per_cutie:2,stoc_critic:2,imagini:[]}).select('*').single(),'Create inventory product');
 ok(await admin.client.rpc('record_stock_movement',{p_product_id:product.id,p_movement_type:'stock_in',p_quantity:12,p_reason:'Synthetic smoke-test opening stock'}),'Opening stock');
 assert.ok((await customer.client.from('produse').update({stoc_actual:999}).eq('id',product.id)).error);
 const image=`products/${randomUUID()}.png`;
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6hcQAAAAASUVORK5CYII=','base64');
 ok(await admin.client.storage.from('product-images').upload(image,png,{contentType:'image/png'}),'Real Storage image upload');
 const publicImage=admin.client.storage.from('product-images').getPublicUrl(image).data.publicUrl;
 assert.equal((await fetch(publicImage)).status,200);
 assert.deepEqual(ok(await customer.client.storage.from('product-images').list('products'),'Customer image listing'),[]);
 assert.ok((await customer.client.storage.from('product-images').upload(`products/${randomUUID()}.png`,png,{contentType:'image/png'})).error);
 pass('Auditable stock movement, direct-stock-write rejection and real image Storage permissions');

 ok(await customer.client.rpc('save_my_account',{details:{nume_complet:'Synthetic customer',telefon:'0712345678',nume_firma:'Synthetic Demo',legal_name:'Synthetic Demo',tax_number:'DEMO-ONLY',address_line1:'Synthetic address',city:'Demo',country:'RO'}}),'Save billing');
 const payload={key:randomUUID(),lines:[{product_id:product.id,boxes:2,price:10,pack:2}]};
 response=await api('/api/orders',payload,await token(customer.client));assert.equal(response.status,409,'Unconfigured bank details must block ordering');
 ok(await service.from('b2b_payment_settings').update({iban:'DEMO-NOT-PAYABLE',beneficiary:'Synthetic test only',bank:'No bank - test record'}).eq('id',true),'Set synthetic payment configuration');
 response=await api('/api/orders',payload,await token(customer.client));assert.equal(response.status,200);
 order=(await response.json()).order;assert.equal(Number(order.total_cents),4000);
 response=await api('/api/orders',payload,await token(customer.client));assert.equal(response.status,200);assert.equal((await response.json()).order.id,order.id);
 const foreign=ok(await stranger.client.from('b2b_orders').select('id').eq('id',order.id),'Check foreign order');assert.equal(foreign.length,0);
 assert.ok((await customer.client.rpc('transition_b2b_order',{p_id:order.id,p_status:'payment_confirmed'})).error);
 pass('Order API, unconfigured-bank guard, price totals, idempotency and cross-customer isolation');

 response=await api('/api/orders/pdf',{orderId:order.id},await token(customer.client));assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/application\/pdf/);
 const pdf=Buffer.from(await response.arrayBuffer());assert.equal(pdf.subarray(0,4).toString(),'%PDF');
 response=await api('/api/orders/pdf',{orderId:order.id},await token(stranger.client));assert.equal(response.status,404);
 ok(await admin.client.rpc('transition_b2b_order',{p_id:order.id,p_status:'awaiting_payment'}),'Approve order');
 let form=new FormData();form.set('orderId',order.id);form.set('file',new Blob(['not a PDF'],{type:'application/pdf'}),'fake.pdf');
 response=await api('/api/orders/receipt',form,await token(customer.client),null);assert.equal(response.status,400);
 form=new FormData();form.set('orderId',order.id);form.set('file',new Blob([pdf],{type:'application/pdf'}),'synthetic-receipt.pdf');
 response=await api('/api/orders/receipt',form,await token(customer.client),null);assert.equal(response.status,200);
 const receipt=(await response.json()).order.receipt_url;
 ok(await customer.client.storage.from('order-receipts').download(receipt),'Own private receipt download');
 assert.ok((await stranger.client.storage.from('order-receipts').download(receipt)).error);
 assert.notEqual((await fetch(`${url}/storage/v1/object/public/order-receipts/${receipt}`)).status,200);
 pass('PDF generation, invalid upload rejection and private receipt ownership over real Storage HTTP');

 ok(await admin.client.rpc('transition_b2b_order',{p_id:order.id,p_status:'payment_confirmed'}),'Confirm synthetic order');
 ok(await admin.client.rpc('transition_b2b_order',{p_id:order.id,p_status:'payment_confirmed'}),'Retry confirmation');
 assert.equal(ok(await admin.client.from('produse').select('stoc_actual').eq('id',product.id).single(),'Read stock').stoc_actual,10);
 pass('Payment-status transaction and retry deduct stock exactly once');

 response=await fetch(origin+'/api/orders',{method:'POST',headers:{Origin:'https://example.invalid','Content-Type':'application/json',Authorization:`Bearer ${await token(customer.client)}`},body:JSON.stringify(payload)});assert.equal(response.status,403);
 ok(await admin.client.from('utilizatori').update({is_active:false}).eq('auth_user_id',customer.id),'Revoke customer');
 assert.equal(ok(await customer.client.rpc('toylogix_is_approved'),'Check stale token revocation'),false);
 pass('Cross-origin request rejection and immediate access revocation with an unchanged JWT');

 // Keep synthetic history for auditability; disable accounts and leave first-admin bootstrap available.
 success=true;
}finally{
 for(const account of accounts){
  const result=await service.from('utilizatori').update({is_active:false,status:'rejected',rol:'user'}).eq('auth_user_id',account.id);
  if(result.error)console.error('Cleanup profile disable failed for synthetic account');
 }
 await service.from('b2b_payment_settings').update({iban:'',beneficiary:'',bank:''}).eq('id',true);
 for(const c of sessions)await c.auth.signOut({scope:'global'}).catch(()=>{});
 await mkdir('tmp',{recursive:true});
 await writeFile('tmp/hosted-smoke-results.json',JSON.stringify({project_ref:ref,success,checks,synthetic_accounts:accounts.map(a=>a.id),synthetic_product_id:product?.id,synthetic_order_id:order?.id,cleanup:'Synthetic accounts demoted, rejected and disabled; payment settings cleared; history retained.'},null,2));
 console.log(success?'COMPLETE: hosted smoke tests passed; synthetic accounts disabled.':'INCOMPLETE: results saved; synthetic accounts disabled.');
}
