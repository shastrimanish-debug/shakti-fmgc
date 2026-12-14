alter table companies add column if not exists country_code text not null default 'IN';
alter table companies add column if not exists currency text not null default 'INR';
