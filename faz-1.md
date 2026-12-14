# Faz 1: Proje Kurulumu, GitHub Altyapısı ve Geliştirme Ortamı

> **Amaç:** KOMŞU projesinin versiyon kontrol, kod kalitesi, CI/CD ve temel Next.js iskeletini kurmak.
> **Bağlam Notu:** Yalnızca bu fazın görevlerine odaklanın; diğer faz dosyalarını bağlama yüklemeyin.

## Yapılacaklar (TODO)
- [ ] GitHub repository oluşturulması, `main` ve `develop` branch koruma kurallarının ayarlanması
- [ ] Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`) ve PR şablonunun (`.github/pull_request_template.md`) eklenmesi
- [ ] Next.js `15.1.x` (App Router) + React `19.0.x` + TypeScript `5.7.x` (`strict: true`) + Tailwind CSS `4.0.x` projesinin başlatılması
- [ ] ESLint `9.x`, Prettier `3.4.x` ve Husky `9.1.x` pre-commit hook'larının yapılandırılması
- [ ] Ortam değişkenleri şablonunun (`.env.example`) ve `.gitignore` dosyasının hazırlanması
- [ ] GitHub Actions CI pipeline'ının (`lint`, `typecheck`, `build`) kurulması

## 4 Temel İlke Kontrolü
- [ ] **Güvenlik:** `.env` dosyalarının git'e girmediği ve gizli anahtarların `NEXT_PUBLIC_` öneki almadığı doğrulandı
- [ ] **Performans ve Hız:** Next.js App Router varsayılan olarak Server Components mimarisiyle yapılandırıldı
- [ ] **Kullanıcı Deneyimi (UX):** Türkçe dil (`lang="tr"`) ve temel sayfa başlığı/meta yapısı tanımlandı
- [ ] **Front-End Tasarım Kalitesi:** Tailwind CSS `4.0.x` ve temel font ailesi (`next/font`) sıfır kayma (CLS) ile yüklendi

## Tamamlanma Kriteri (Definition of Done)
- [ ] `npm run lint`, `npm run typecheck` ve `npm run build` hatasız geçiyor ve `feat/faz-1-setup` dalı PR ile `main`'e birleştirildi.
