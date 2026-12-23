-- PromptHub database. Run ONCE in Supabase > SQL Editor (paste everything, press Run).
create table categories(id uuid primary key default gen_random_uuid(),name text not null,description text,created_at timestamptz default now());
create table prompts(id uuid primary key default gen_random_uuid(),category_id uuid not null references categories on delete cascade,title text not null,body text not null,created_at timestamptz default now());
create table ads(id uuid primary key default gen_random_uuid(),slot text unique not null,title text,image_url text,target_url text,enabled boolean not null default false,clicks bigint not null default 0);
create table media(id uuid primary key default gen_random_uuid(),title text not null,kind text not null check(kind in('photo','video')),url text not null,name text,likes int not null default 0,created_at timestamptz default now());
create table media_likes(media_id uuid references media on delete cascade,user_id uuid references auth.users on delete cascade,primary key(media_id,user_id));
create table comments(id uuid primary key default gen_random_uuid(),media_id uuid not null references media on delete cascade,user_id uuid not null default auth.uid() references auth.users on delete cascade,author text not null default split_part(coalesce(auth.jwt()->>'email','visitor'),'@',1),body text not null check(char_length(body) between 1 and 500),created_at timestamptz default now());
create table events(id bigint generated always as identity primary key,type text not null,media_id text,slot text,url text,visitor text not null,member boolean not null default false,country text,created_at timestamptz not null default now());
create index events_created on events(created_at);
create table admin_user(email text primary key);
create unique index only_one_admin on admin_user((true));          -- only ONE admin row can exist
insert into admin_user values('ashequrrahmanashraf@gmail.com');              -- admin Gmail (already set)
create function is_admin() returns boolean language sql stable security definer set search_path=public as
$$select exists(select 1 from admin_user a join auth.users u on lower(u.email)=lower(a.email) where u.id=auth.uid() and u.email_confirmed_at is not null)$$;
create function track_click(p_slot text) returns void language sql security definer set search_path=public as
$$update ads set clicks=clicks+1 where slot=p_slot and enabled$$;
create function track_event(p_type text,p_media text default null,p_visitor text default null,p_member boolean default false,p_slot text default null,p_url text default null)
returns void language plpgsql security definer set search_path=public as $$
declare c text;
begin
 if p_type not in('visit','pv','pview','pcopy','download','view','imp','adclick','link') or p_visitor is null or length(p_visitor)>64 then return; end if;
 if is_admin() then return; end if;
 begin c:=nullif(current_setting('request.headers',true)::json->>'cf-ipcountry',''); exception when others then c:=null; end;
 insert into events(type,media_id,slot,url,visitor,member,country) values(p_type,left(p_media,64),left(p_slot,64),left(p_url,500),p_visitor,auth.uid() is not null,coalesce(c,'Unknown'));
end$$;
create function toggle_like(p_id uuid) returns void language plpgsql security definer set search_path=public as $$
begin
 if auth.uid() is null then return; end if;
 if exists(select 1 from media_likes where media_id=p_id and user_id=auth.uid()) then delete from media_likes where media_id=p_id and user_id=auth.uid();
 else insert into media_likes values(p_id,auth.uid()); end if;
 update media set likes=(select count(*) from media_likes where media_id=p_id) where id=p_id;
end$$;
grant execute on function track_click(text) to anon,authenticated;
grant execute on function track_event(text,text,text,boolean,text,text) to anon,authenticated;
grant execute on function toggle_like(uuid) to authenticated;
alter table categories enable row level security;alter table prompts enable row level security;alter table ads enable row level security;alter table media enable row level security;
alter table media_likes enable row level security;alter table comments enable row level security;alter table events enable row level security;alter table admin_user enable row level security;
create policy cat_read on categories for select to authenticated using(true);
create policy cat_admin on categories for all to authenticated using(is_admin()) with check(is_admin());
create policy pr_read on prompts for select to authenticated using(true);
create policy pr_admin on prompts for all to authenticated using(is_admin()) with check(is_admin());
create policy media_read on media for select to authenticated using(true);
create policy media_admin on media for all to authenticated using(is_admin()) with check(is_admin());
create policy likes_own on media_likes for select to authenticated using(user_id=auth.uid());
create policy com_read on comments for select to authenticated using(true);
create policy com_add on comments for insert to authenticated with check(user_id=auth.uid());
create policy com_admin on comments for delete to authenticated using(is_admin());
create policy ev_admin on events for select to authenticated using(is_admin());
create policy ad_read on ads for select to anon,authenticated using(enabled or is_admin());
create policy ad_admin on ads for all to authenticated using(is_admin()) with check(is_admin());
-- 12 independent ad placements: top + bottom on each of the 6 pages
insert into ads(slot) select p||'_'||s from unnest(array['home','login','register','explore','prompts','media']) p, unnest(array['top','bottom']) s;
-- file storage (ad images and photo/video edits)
insert into storage.buckets(id,name,public) values('ad-images','ad-images',true),('media','media',true) on conflict do nothing;
create policy files_read on storage.objects for select using(bucket_id in('ad-images','media'));
create policy files_admin on storage.objects for all to authenticated using(bucket_id in('ad-images','media') and public.is_admin()) with check(bucket_id in('ad-images','media') and public.is_admin());
