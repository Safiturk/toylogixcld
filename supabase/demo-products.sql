-- Optional synthetic inventory for a NEW installation, after all migrations.
-- No customers, credentials, bank accounts or production records are included.
begin;
insert into public.produse(cod_bara,nume_produs,categorie,brand,varsta_recomandata,material,
 pret_retail,pret_engros,bucati_per_cutie,stoc_actual,stoc_critic,imagini,descriere)
values
 ('CLD-DEMO-001','Demo building blocks','Constructii','Demo','3+','Plastic',30,20,6,0,2,'{}','Synthetic demonstration product'),
 ('CLD-DEMO-002','Demo wooden puzzle','Puzzle','Demo','5+','Lemn',25,15,4,0,2,'{}','Synthetic demonstration product')
on conflict(cod_bara) do nothing;
commit;
-- Add opening stock through the administrator UI (records an auditable movement).
