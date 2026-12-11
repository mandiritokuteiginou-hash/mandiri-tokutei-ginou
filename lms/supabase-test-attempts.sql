-- ============================================================================
-- MIGRASI PWA-F1-05 — TABEL APLIKASI test_attempts — LMS MTGI (A9, 11 Des 2026)
-- Proyek Supabase: mtgi-lms (ref wqasnzrshrxgrfeaxtom)
--
-- Tujuan (Blueprint MVP Aplikasi MTGI 10 Des 2026, Fase 1 — disetujui user
-- 10 Des 2026 17.23 JST): satu-satunya tabel aplikasi baru Fase 1. Menyimpan
-- hasil Tes Level mode login (PWA-F1-07): pengguna masuk mengerjakan Tes
-- Level, hasil penuhnya tersimpan di sini dan tampil di Profil sebagai hasil
-- terakhir. Mode tamu (PWA-F1-06) TIDAK menulis ke tabel ini.
--
-- Isi:
-- 1. Tabel public.test_attempts:
--    - id          uuid pk (gen_random_uuid)
--    - user_name   text — nama terdaftar otoritatif pola R-5
--                  (public.my_registered_name()); BUKAN email, bukan nama bebas.
--    - jenis       text — jenis tes (Fase 1: 'tes-level').
--    - skor        integer — jumlah jawaban benar.
--    - jumlah_soal integer — jumlah soal dikerjakan (paket Tes Level: 15).
--    - pita        text — pita hasil (FONDASI / N5 / N4 / N3 sesuai paket A6).
--    - rincian     jsonb ringkas TANPA data pribadi berlebih — WAJIB memuat
--                  kunci b1, b2, b3 (benar per bagian soal 1-5 / 6-10 / 11-15)
--                  dan profil_tidak_merata ("a" / "b" / null, Amendemen A6
--                  paket pasang F1-06); boleh memuat minat_ssw. Ditegakkan
--                  oleh CHECK constraint di bawah.
--    - created_at  timestamptz — waktu pengerjaan.
-- 2. RLS aktif + policy baca/tulis HANYA baris milik pemanggil:
--    user_name wajib sama dengan nama terdaftar pemilik token
--    (public.my_registered_name(), SECURITY DEFINER dari migrasi
--    LOGIN-EMAIL-TERDAFTAR) atau email JWT pemanggil (cadangan pola R-5).
--    Anon tidak punya akses apa pun (teruji REST anon = 401).
--    Sensei TIDAK mendapat akses baru dari tabel ini di Fase 1
--    (tidak ada policy tambahan; RPC sensei_students tidak menyentuhnya).
-- 3. Tabel lama (progress, leaderboard, registered_emails) TIDAK disentuh.
-- Migrasi idempoten: aman dijalankan ulang.
-- ============================================================================

begin;

create extension if not exists pgcrypto;

create table if not exists public.test_attempts (
  id          uuid primary key default gen_random_uuid(),
  user_name   text not null,
  jenis       text not null default 'tes-level',
  skor        integer not null,
  jumlah_soal integer not null,
  pita        text not null,
  rincian     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  constraint test_attempts_rincian_kunci check (
    rincian ? 'b1' and rincian ? 'b2' and rincian ? 'b3'
    and jsonb_typeof(rincian -> 'b1') = 'number'
    and jsonb_typeof(rincian -> 'b2') = 'number'
    and jsonb_typeof(rincian -> 'b3') = 'number'
    and (
      (rincian -> 'profil_tidak_merata') is null
      or (rincian ->> 'profil_tidak_merata') in ('a', 'b')
    )
  ),
  constraint test_attempts_skor_wajar check (
    skor >= 0 and jumlah_soal > 0 and skor <= jumlah_soal
  )
);

create index if not exists test_attempts_user_created_idx
  on public.test_attempts (user_name, created_at desc);

alter table public.test_attempts enable row level security;

drop policy if exists test_attempts_own_select on public.test_attempts;
drop policy if exists test_attempts_own_insert on public.test_attempts;

create policy test_attempts_own_select on public.test_attempts
  for select to authenticated
  using (
    user_name = coalesce(public.my_registered_name(), lower(coalesce(auth.jwt() ->> 'email', '')))
  );

create policy test_attempts_own_insert on public.test_attempts
  for insert to authenticated
  with check (
    user_name = coalesce(public.my_registered_name(), lower(coalesce(auth.jwt() ->> 'email', '')))
  );

grant select, insert on table public.test_attempts to authenticated;
revoke all on table public.test_attempts from anon;

commit;
