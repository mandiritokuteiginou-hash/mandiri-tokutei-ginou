-- ============================================================================
-- MIGRASI CV GENERATOR — TABEL cv_submissions + BUCKET cv-documents
-- Proyek Supabase: mtgi-lms (ref wqasnzrshrxgrfeaxtom) — proyek yang sama
-- dengan LMS/PWA. Increment 1 CV Generator MTGI (keputusan user 12 Des 2026).
--
-- CARA JALAN: tempel SELURUH berkas ini di Supabase Dashboard → SQL Editor →
-- Run. Idempoten: aman dijalankan ulang. Tabel lama TIDAK disentuh.
--
-- Model akses:
--  - Form publik (anon key): INSERT saja ke cv_submissions + INSERT objek ke
--    bucket cv-documents. Anon TIDAK bisa membaca/menghapus apa pun.
--  - Halaman admin: admin memasukkan kode akses; halaman mengirim SHA-256
--    kode itu sebagai header `x-admin-code`. Policy SELECT/DELETE hanya lolos
--    bila hash header cocok dengan konstanta di fungsi cv_admin_ok().
--    service_role key TIDAK PERNAH masuk kode frontend.
-- ============================================================================

begin;

create extension if not exists pgcrypto;

create table if not exists public.cv_submissions (
  id          uuid primary key default gen_random_uuid(),
  receipt_no  text not null unique,
  nama        text not null,
  wa          text,
  email       text,
  cabang      text not null check (cabang in ('jepang', 'indonesia')),
  payload     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create index if not exists cv_submissions_created_idx
  on public.cv_submissions (created_at desc);

alter table public.cv_submissions enable row level security;

-- Fungsi pemeriksa kode admin (hash SHA-256 dari kode akses admin CV).
-- Ganti konstanta hash ini bila kode akses diganti.
create or replace function public.cv_admin_ok()
returns boolean
language sql
stable
as $$
  select coalesce(
    (current_setting('request.headers', true)::json ->> 'x-admin-code'),
    ''
  ) = 'f5858ca3d1934eb024249c1d09a4a938d967f6225a0699a639c0efd3a629b412'
$$;

drop policy if exists cv_submissions_public_insert on public.cv_submissions;
drop policy if exists cv_submissions_admin_select on public.cv_submissions;
drop policy if exists cv_submissions_admin_delete on public.cv_submissions;

create policy cv_submissions_public_insert on public.cv_submissions
  for insert to anon
  with check (true);

create policy cv_submissions_admin_select on public.cv_submissions
  for select to anon
  using (public.cv_admin_ok());

create policy cv_submissions_admin_delete on public.cv_submissions
  for delete to anon
  using (public.cv_admin_ok());

grant insert, select, delete on table public.cv_submissions to anon;
revoke update on table public.cv_submissions from anon;

-- ---- Storage: bucket dokumen kandidat (privat) ----
insert into storage.buckets (id, name, public)
values ('cv-documents', 'cv-documents', false)
on conflict (id) do nothing;

drop policy if exists cv_documents_public_insert on storage.objects;
drop policy if exists cv_documents_admin_select on storage.objects;
drop policy if exists cv_documents_admin_delete on storage.objects;

create policy cv_documents_public_insert on storage.objects
  for insert to anon
  with check (bucket_id = 'cv-documents');

create policy cv_documents_admin_select on storage.objects
  for select to anon
  using (bucket_id = 'cv-documents' and public.cv_admin_ok());

create policy cv_documents_admin_delete on storage.objects
  for delete to anon
  using (bucket_id = 'cv-documents' and public.cv_admin_ok());

commit;
