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
--  - Halaman admin: admin memasukkan kode akses; halaman mengirimnya lewat HTTPS
--    sebagai header `x-admin-code`. Policy SELECT/DELETE hanya lolos bila hash
--    kode itu cocok dengan yang tersimpan di private.cv_admin.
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

-- Kode admin TIDAK disimpan di berkas ini. Database hanya menyimpan hash-nya di
-- skema `private` (tidak bisa dibaca dari web); header x-admin-code membawa kode
-- asli dan di-hash di server. Buat / ganti kode: jalankan bagian di bawah ini.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.cv_admin (
  id        int primary key default 1 check (id = 1),
  code_hash text not null
);
revoke all on private.cv_admin from public, anon, authenticated;

create or replace function public.cv_admin_ok()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from private.cv_admin
    where code_hash = encode(sha256(convert_to(coalesce(
      nullif(current_setting('request.headers', true), '')::json ->> 'x-admin-code', ''), 'UTF8')), 'hex')
  )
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

-- Sesudah pemasangan pertama, buat kode admin dengan skrip ganti kode (disimpan di luar situs).
