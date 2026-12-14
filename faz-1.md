# Faz 1: Proje Kurulumu, GitHub Altyapısı ve Geliştirme Ortamı

> **Amaç:** KOMŞU projesinin versiyon kontrol, kod kalitesi, CI/CD ve temel Next.js iskeletini kurmak.
> **Bağlam Notu:** Yalnızca bu fazın görevlerine odaklanın; diğer faz dosyalarını bağlama yüklemeyin.

## Yapılacaklar (TODO)
- [x] GitHub repository (`yzeire/Komsu`) bağlantısının yapılması, `main` ve `develop` dallarının yapılandırılması
- [x] Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`) ve PR şablonunun (`.github/pull_request_template.md`) eklenmesi
- [x] Next.js `15.1.x` (App Router) + React `19.0.x` + TypeScript `5.7.x` (`strict: true`) + Tailwind CSS `4.0.x` projesinin başlatılması
- [x] ESLint `9.x`, Prettier `3.4.x` ve Husky `9.1.x` pre-commit hook'larının yapılandırılması
- [x] Ortam değişkenleri şablonunun (`.env.example`) ve `.gitignore` dosyasının hazırlanması
- [x] GitHub Actions CI pipeline'ının (`lint`, `typecheck`, `build`) kurulması

## 4 Temel İlke Kontrolü
- [x] **Güvenlik:** `.env` dosyalarının git'e girmediği ve gizli anahtarların `NEXT_PUBLIC_` öneki almadığı doğrulandı
- [x] **Performans ve Hız:** Next.js App Router varsayılan olarak Server Components mimarisiyle yapılandırıldı
- [x] **Kullanıcı Deneyimi (UX):** Türkçe dil (`lang="tr"`) ve temel sayfa başlığı/meta yapısı tanımlandı
- [x] **Front-End Tasarım Kalitesi:** Tailwind CSS `4.0.x` ve temel font ailesi (`next/font`) sıfır kayma (CLS) ile yüklendi

## Tamamlanma Kriteri (Definition of Done)
- [x] `npm run lint`, `npm run typecheck` ve `npm run build` hatasız geçiyor ve `feat/faz-1-setup` dalı PR ile `main`'e birleştirildi.
