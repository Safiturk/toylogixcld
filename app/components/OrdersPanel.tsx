"use client";
import {useCallback,useEffect,useRef,useState,type ReactNode} from 'react';
import Link from 'next/link';
import {supabase} from '@/lib/supabase';
import {orderStatuses,type Order,type OrderStatus} from '@/lib/orders';
import {money,companyDetails,lineTotals,type CartLine} from '@/lib/order-request';
import OrderStatusBadge,{OrderProgress} from './OrderStatusBadge';
import OrderNotifications from './OrderNotifications';
import OrderReceipt from './OrderReceipt';
import OrderStageIcon from './OrderStageIcon';
import {authPost} from '@/lib/auth-client';
import base from '@/app/store/cart.module.css';
import adminStyle from './admin-orders.module.css';
import shared from './orders.module.css';
type OrderEvent={id:number;status:OrderStatus;created_at:string;actor:string};
type MailHealth={configured:boolean;missing:string[];pending:number|null};
const adminStages = [
 ['pending_review','Comenzi noi','Verifica si aproba cererea'],
 ['awaiting_payment','Asteapta plata','Transfer in asteptare'],
 ['payment_under_review','De verificat','Verifica plata in banca'],
 ['payment_confirmed','Plata incasata','Plata confirmata de tine'],
] as const;
const adminGuidance:Record<OrderStatus,string> = {
 pending_review:'Verifica produsele si disponibilitatea, apoi aproba comanda.',
 awaiting_payment:'Comanda este aprobata. Verifica incasarea in contul bancar inainte de a confirma plata.',
 payment_under_review:'Dovada a fost incarcata. Verifica incasarea in banca; documentul nu confirma automat plata.',
 payment_confirmed:'Plata a fost confirmata. Nu mai este necesara verificarea platii.',
 cancelled:'Comanda este anulata si se afla in arhiva.',
 rejected:'Comanda a fost respinsa si se afla in arhiva.',
};
function OrderDetailGroup({admin,title,children}:{admin:boolean;title:string;children:ReactNode}) {
 return admin?<details className={shared.detailGroup}><summary>{title}</summary><div>{children}</div></details>:<><h3>{title}</h3>{children}</>;
}
export default function OrdersPanel({admin=false,initialOrderId=null,initialStatus='all'}:{admin?:boolean;initialOrderId?:string|null;initialStatus?:string}) {
 const s=admin?{...base,...adminStyle}:base;
 const ui=admin?{...shared,...adminStyle}:shared;
 const [orders,setOrders]=useState<Order[]>([]),[selected,setSelected]=useState<Order|null>(null);
 const [lines,setLines]=useState<CartLine[]>([]),[events,setEvents]=useState<OrderEvent[]>([]);
 const [message,setMessage]=useState(''),[loadError,setLoadError]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true);
 const [page,setPage]=useState(0),[count,setCount]=useState(0),[filter,setFilter]=useState(initialStatus in orderStatuses||['open','history','archive'].includes(initialStatus)?initialStatus:'all'),[search,setSearch]=useState('');
 const [mailHealth,setMailHealth]=useState<MailHealth|null>(null),[emailState,setEmailState]=useState<{sent_at:string|null;pending_updates:number}|null>(null);
 const [selectedId,setSelectedId]=useState<string|null>(initialOrderId);
 const alive=useRef(false),requestVersion=useRef(0);
 const selectOrder=(id:string|null)=>{setSelectedId(id);setLines([]);setEvents([]);setSelected(null);const url=new URL(window.location.href);if(id)url.searchParams.set('order',id);else url.searchParams.delete('order');window.history.replaceState(null,'',url);};
 const refresh=useCallback(async()=>{
  const version=++requestVersion.current;
  try {
   let query=supabase.from('b2b_orders').select('*',{count:'exact'}).order('created_at',{ascending:false}).order('id',{ascending:false});
   if(filter==='open')query=query.in('status',['pending_review','awaiting_payment','payment_under_review']);
   else if(filter==='archive')query=query.in('status',['cancelled','rejected']);
   else if(filter==='history')query=query.in('status',['payment_confirmed','cancelled','rejected']);
   else if(filter in orderStatuses)query=query.eq('status',filter);
   if(search.trim())query=query.ilike('code',`%${search.trim().replace(/[\\%_]/g,'\\$&')}%`);
   const result=await query.range(page*20,page*20+19);
   if(result.error)throw result.error;
   if(!alive.current||version!==requestVersion.current)return;
   setOrders(result.data as Order[]);setCount(result.count??0);setLoadError('');setLoading(false);
   if(selectedId){
    const [order,rows,history,mail]=await Promise.all([
     supabase.from('b2b_orders').select('*').eq('id',selectedId).single(),
     supabase.from('b2b_order_lines').select('product,boxes').eq('order_id',selectedId),
     supabase.from('b2b_order_events').select('id,status,created_at,actor').eq('order_id',selectedId).order('created_at',{ascending:true}).order('id',{ascending:true}),
     supabase.rpc('order_email_state',{p_id:selectedId}),
    ]);
    if(!alive.current||version!==requestVersion.current)return;
    if(order.error||rows.error||history.error)throw order.error||rows.error||history.error;
    setSelected(order.data as Order);setLines(rows.data as CartLine[]);setEvents(history.data as OrderEvent[]);setEmailState(mail.error?null:mail.data);
   }
  }catch{if(alive.current&&version===requestVersion.current){setLoadError('Comenzile nu pot fi incarcate. Incearca din nou.');setLoading(false);}}
 },[filter,page,search,selectedId]);
 useEffect(()=>{alive.current=true;void Promise.resolve().then(refresh);const update=()=>{if(document.visibilityState==='visible')void refresh();};const timer=setInterval(update,15000);window.addEventListener('focus',update);window.addEventListener('toylogix-orders',update);return()=>{alive.current=false;clearInterval(timer);window.removeEventListener('focus',update);window.removeEventListener('toylogix-orders',update);};},[refresh]);
 useEffect(()=>{if(!admin)return;let active=true;void authPost('/api/orders/notifications',{action:'health'},true).then(result=>{if(active)setMailHealth(result);}).catch(()=>{if(active)setMailHealth({configured:false,missing:['configuratia serverului'],pending:null});});return()=>{active=false;};},[admin]);
 async function transition(status:OrderStatus){
  if(!selected||busy)return;setBusy(true);setMessage('');
  try{const {data,error}=await supabase.rpc('transition_b2b_order',{p_id:selected.id,p_status:status});if(error)throw error;setSelected(data as Order);setMessage('Starea comenzii a fost actualizata.');await refresh();window.dispatchEvent(new Event('toylogix-orders'));if(mailHealth?.configured)void authPost('/api/orders/notifications',{action:'retry',orderId:selected.id},true).catch(()=>{});}
  catch{setMessage('Actiunea nu a fost confirmata. Verifica stocul, starea comenzii si drepturile de administrator.');}finally{setBusy(false);}
 }
 async function upload(file:File){
  if(!selected||busy)return;setBusy(true);setMessage('');
  try{const {data}=await supabase.auth.getSession();if(!data.session)throw new Error('Autentificarea este necesara.');const form=new FormData();form.set('orderId',selected.id);form.set('file',file);const response=await fetch('/api/orders/receipt',{method:'POST',headers:{Authorization:`Bearer ${data.session.access_token}`},body:form});const result=await response.json();if(!response.ok)throw new Error(result.error);setSelected(result.order);setMessage('Dovada a fost incarcata. Plata va fi verificata de toylogixcld.');await refresh();window.dispatchEvent(new Event('toylogix-orders'));}
  catch(error){setMessage(error instanceof Error?error.message:'Incarcarea nu a reusit.');}finally{setBusy(false);}
 }
 async function download(){if(!selected||busy)return;setBusy(true);try{const {data}=await supabase.auth.getSession();if(!data.session)throw new Error('Autentificarea este necesara.');const response=await fetch('/api/orders/pdf',{method:'POST',headers:{Authorization:`Bearer ${data.session.access_token}`,'Content-Type':'application/json'},body:JSON.stringify({orderId:selected.id})});if(!response.ok)throw new Error('PDF-ul nu poate fi descarcat.');const url=URL.createObjectURL(await response.blob());const a=document.createElement('a');a.href=url;a.download=`${selected.code}.pdf`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(error){setMessage(error instanceof Error?error.message:'PDF indisponibil.');}finally{setBusy(false);}}
 async function retryMail(){if(!selected||busy)return;setBusy(true);try{await authPost('/api/orders/notifications',{action:'retry',orderId:selected.id},true);setMessage('Notificarile prin e-mail au fost trimise.');await refresh();}catch(error){setMessage(error instanceof Error?error.message:'E-mailurile nu au fost trimise.');}finally{setBusy(false);}}
 return <main className={s.page}><div className={s.container}>
  <div className={s.heading}><div><p className={admin?adminStyle.eyebrow:s.muted}>TOYLOGIXCLD <span aria-hidden="true">/</span> COMENZI B2B</p><h1>{admin?'Comenzi si plati':'Comenzile mele'}</h1><p className={ui.live}>Stare actualizata automat la fiecare 15 secunde</p></div><OrderNotifications admin={admin}/><Link href={admin?'/admin':'/store'}>← Inapoi</Link></div>
  {message&&<p role="status" className={s.notice}>{message}</p>}{loadError&&<p role="alert" className={s.notice}>{loadError}</p>}
  <nav className={ui.stageNav} aria-label="Etapele comenzilor" hidden={!admin}>
   {[['all','Toate comenzile','Privire de ansamblu'],...adminStages,['archive','Arhiva','Anulate si respinse']].map(([value,label,description])=><button type="button" key={value} aria-label={label} aria-pressed={filter===value} onClick={()=>{setFilter(value);if(value==='all')setSearch('');setPage(0);selectOrder(null);}}><span className={adminStyle.stageIcon}><OrderStageIcon stage={value}/></span><span className={adminStyle.stageLabel}><strong>{label}</strong><small>{description}</small></span><span className={adminStyle.stageIndicator} aria-hidden="true"/></button>)}
  </nav>
  {selectedId&&!selected&&!loadError&&<section className={s.panel}><p role="status">Se incarca detaliile comenzii…</p></section>}
  {selected&&<section className={s.panel} aria-label="Detaliile comenzii">
   <div className={s.heading}><div><>{admin&&<p className={adminStyle.orderReference}>{selected.code}</p>}<h2>{admin?(selected.company.account.nume_firma||selected.customer_email):`Cerere inregistrata · ${selected.code}`}</h2></><p className={s.muted}>{new Date(selected.created_at).toLocaleString('ro-RO')}</p></div><button className={s.secondary} onClick={()=>selectOrder(null)}>Inchide detaliile</button></div>
   {admin?<div className={ui.nextAction}><OrderStatusBadge status={selected.status}/><p>{adminGuidance[selected.status]}</p></div>:<OrderProgress status={selected.status}/>}
   <div className={s.totals}><span>{selected.status==='payment_confirmed'?'Total net · plata confirmata':'Total net de plata'}</span><strong>{money(selected.total_cents)}</strong></div>
   {!admin&&<OrderReceipt key={`${selected.id}:${selected.receipt_url}`} path={selected.receipt_url}/>}
   {admin&&<div className={s.actions}>
    {selected.status==='pending_review'&&<button className={s.primary} disabled={busy} onClick={()=>transition('awaiting_payment')}>Aproba comanda</button>}
    {['awaiting_payment','payment_under_review'].includes(selected.status)&&<button className={s.primary} disabled={busy} onClick={()=>transition('payment_confirmed')}>Am incasat plata</button>}
    {['pending_review','awaiting_payment','payment_under_review'].includes(selected.status)&&<details className={ui.otherActions}><summary>Alte actiuni</summary><div className={s.actions}><button className={s.secondary} disabled={busy} onClick={()=>transition('rejected')}>{selected.status==='pending_review'?'Respinge cererea':'Respinge plata'}</button><button className={s.secondary} disabled={busy} onClick={()=>transition('cancelled')}>Anuleaza comanda</button></div></details>}
   </div>}
   {admin&&<OrderDetailGroup key={selected.id+'receipt'} admin title={selected.receipt_url?'Vezi dovada platii · document incarcat':'Dovada platii · nu a fost incarcata'}><OrderReceipt key={selected.receipt_url} path={selected.receipt_url}/></OrderDetailGroup>}
   <OrderDetailGroup key={selected.id+'bank'} admin={admin} title="Plata prin transfer bancar"><dl className={s.company}><div><dt>IBAN</dt><dd><strong>{selected.bank_iban}</strong></dd></div><div><dt>Beneficiar</dt><dd>{selected.bank_beneficiary}</dd></div><div><dt>Banca</dt><dd>{selected.bank_name||'—'}</dd></div><div><dt>Referinta obligatorie</dt><dd><strong>{selected.code}</strong></dd></div></dl><p className={s.muted}>Scrie codul {selected.code} in detaliile transferului. Dovada platii este optionala.</p></OrderDetailGroup>
   <OrderDetailGroup key={selected.id+'company'} admin={admin} title="Datele companiei"><dl className={s.company}>{companyDetails(selected.company.account,selected.company.billing).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></OrderDetailGroup>
   <h3>Produse comandate</h3>{lines.map(line=><div className={ui.row} key={line.product.id}><strong className={ui.rowMain}>{line.product.nume_produs}</strong><span>{line.boxes} cutii · {lineTotals(line).quantity} buc.</span><span>{money(lineTotals(line).cents)}</span></div>)}
   <div className={s.actions}><button className={s.secondary} disabled={busy} onClick={download}>Descarca rezumatul PDF</button></div>
   {!admin&&['pending_review','awaiting_payment','payment_under_review'].includes(selected.status)&&<label className={s.notice}>Dovada platii (optional · PDF, PNG, JPG · maximum 5 MB)<input type="file" accept="application/pdf,image/png,image/jpeg" disabled={busy} onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void upload(file);}}/></label>}
   <OrderDetailGroup key={selected.id+'history'} admin={admin} title="Istoricul comenzii"><ol className={ui.history}>{events.map(event=><li key={event.id}><OrderStatusBadge status={event.status}/><time dateTime={event.created_at}>{new Date(event.created_at).toLocaleString('ro-RO')}</time></li>)}</ol></OrderDetailGroup>
   {emailState&&<OrderDetailGroup key={selected.id+'email'} admin={admin} title="Notificari prin e-mail"><div className={s.notice}><strong>{emailState.sent_at?'Confirmarea prin e-mail a fost trimisa.':'Confirmarea prin e-mail este in asteptare.'}</strong><p>Urmareste starea comenzii aici, indiferent de livrarea e-mailului.</p>{admin&&mailHealth?.configured&&<button className={s.secondary} disabled={busy} onClick={retryMail}>Retrimite notificarile in asteptare</button>}</div></OrderDetailGroup>}
  </section>}
  <section className={s.panel} aria-label="Lista comenzilor"><div className={s.heading}><h2>{admin?(adminStages.find(([value])=>value===filter)?.[1]||(filter==='archive'?'Arhiva':'Toate comenzile')):'Istoricul comenzilor mele'}</h2><span className={admin?adminStyle.resultCount:undefined}>{count} comenzi</span></div><div className={ui.toolbar}><input aria-label="Cauta codul comenzii" placeholder="Cauta codul comenzii…" value={search} onChange={e=>{setSearch(e.target.value);setPage(0);}}/><select aria-label="Filtreaza comenzile" value={filter} onChange={e=>{setFilter(e.target.value);setPage(0);}}>{admin&&<option value="archive">Arhiva · anulate si respinse</option>}<option value="all">Toate comenzile</option><option value="open">In desfasurare</option><option value="history">Finalizate / anulate</option>{Object.entries(orderStatuses).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select><button className={s.secondary} disabled={busy} onClick={()=>void refresh()}>Reincarca</button></div>
   {admin&&orders.length>0&&<div className={adminStyle.tableHead} aria-hidden="true"><span>Comanda / Companie</span><span>Starea platii</span><span>Total net</span><span>Data</span><span/></div>}
   {loading?<p>Se incarca…</p>:orders.length===0?<p>Nu exista comenzi pentru filtrul ales.</p>:orders.map(order=><article className={admin?adminStyle.orderRow:ui.row} key={order.id}>{admin?<div className={adminStyle.companyCell}><span className={adminStyle.avatar} aria-hidden="true">{(order.company.account.nume_firma||order.customer_email).trim().split(/\s+/).slice(0,2).map(word=>word[0]).join('').toUpperCase()}</span><div className={ui.rowMain}><strong>{order.company.account.nume_firma||order.customer_email}</strong><button className={s.secondary} onClick={()=>selectOrder(order.id)}>{order.code}</button>{order.receipt_url&&<small className={ui.receiptIndicator}>Dovada de plata incarcata</small>}</div></div>:<div className={ui.rowMain}><button className={s.secondary} onClick={()=>selectOrder(order.id)}>{order.code}</button><small>{new Date(order.created_at).toLocaleString('ro-RO')}</small>{order.receipt_url&&<small className={ui.receiptIndicator}>Dovada de plata incarcata</small>}</div>}<div className={ui.listStatus}><OrderStatusBadge status={order.status}/></div><strong>{money(order.total_cents)}</strong><span>{new Date(order.created_at).toLocaleDateString('ro-RO')}</span>{admin&&<button className={adminStyle.openOrder} aria-label={`Deschide comanda ${order.code}`} onClick={()=>selectOrder(order.id)}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg></button>}</article>)}
   <nav className={s.actions}><button className={s.secondary} disabled={page===0} onClick={()=>setPage(p=>p-1)}>Inapoi</button><span>Pagina {page+1} / {Math.max(1,Math.ceil(count/20))}</span><button className={s.secondary} disabled={(page+1)*20>=count} onClick={()=>setPage(p=>p+1)}>Inainte</button></nav>
  </section>
 {admin&&mailHealth&&!mailHealth.configured&&<details className={ui.detailGroup}><summary>Notificari prin e-mail · configurare necesara</summary><p>Comenzile sunt salvate. E-mailurile raman in asteptare pana la configurarea trimiterii.</p></details>}
 </div></main>;
}
