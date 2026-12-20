import path from "node:path";
import { expect, test } from "@playwright/test";

const SAMPLE_IMAGE_PATH = path.resolve(
  process.cwd(),
  "public",
  "icons",
  "icon-192.png",
);

test.describe("Faz 11 — Uçtan Uca Kullanıcı Yolculuğu", () => {
  test("Kayıt -> Eşya Ekle -> Ara -> Talep Et -> Mesajlaş -> İade Et -> Puanla", async ({
    browser,
  }) => {
    const uniqueSuffix = Date.now().toString().slice(-6);
    const newNeighborEmail = `komsu.e2e.${uniqueSuffix}@komsu.local`;
    const itemTitle = `E2E Akülü Vidalama ${uniqueSuffix}`;

    // =========================================================================
    // 1. KAYIT & ONBOARDING (Yeni Komşu — Eşya Sahibi)
    // =========================================================================
    const ownerContext = await browser.newContext({ locale: "tr-TR" });
    const ownerPage = await ownerContext.newPage();

    await ownerPage.goto("/kayit");
    await ownerPage.fill("#signup-fullname", "Deniz Yılmaz");
    await ownerPage.fill("#signup-displayname", `Deniz Y. ${uniqueSuffix}`);
    await ownerPage.fill("#signup-email", newNeighborEmail);
    await ownerPage.fill("#signup-password", "KomsuE2e2026!");
    await ownerPage.locator('input[name="kvkkAccepted"]').check();
    await ownerPage.locator('input[name="explicitConsent"]').check();

    await ownerPage
      .getByRole("button", { name: /Mahalle Hesabımı Oluştur/i })
      .click();

    // Yerel modda e-posta doğrulama veya doğrudan onboarding ekranına yönlenir
    await ownerPage.waitForURL(/\/(onboarding|eposta-dogrulama|profil)/, {
      timeout: 15_000,
    });

    if (ownerPage.url().includes("/eposta-dogrulama")) {
      const devVerifyLink = ownerPage.getByRole("link", {
        name: /doğrula|onayla|devam/i,
      });
      if (await devVerifyLink.first().isVisible()) {
        await devVerifyLink.first().click();
        await ownerPage.waitForURL(/\/(onboarding|profil)/, { timeout: 15_000 });
      }
    }

    if (ownerPage.url().includes("/onboarding")) {
      await ownerPage
        .getByRole("button", { name: /2\. Adıma Geç: Mahalle Seçimi/i })
        .click();
      await ownerPage
        .getByRole("button", { name: /Mahalle Profilimi Tamamla/i })
        .click();
      await ownerPage.waitForURL(/\/profil/, { timeout: 15_000 });
    }

    // =========================================================================
    // 2. EŞYA EKLE (3 Adımlı Sihirbaz)
    // =========================================================================
    await ownerPage.goto("/ilan/ekle");
    const uploadResponsePromise = ownerPage.waitForResponse(
      (res) => res.url().includes("/api/items/upload-image") && res.ok(),
      { timeout: 20_000 },
    );
    const aiResponsePromise = ownerPage.waitForResponse(
      (res) => res.url().includes("/api/ai/analyze-item"),
      { timeout: 20_000 },
    );
    await ownerPage
      .locator("#item-photo-file-input")
      .setInputFiles(SAMPLE_IMAGE_PATH);
    await Promise.all([uploadResponsePromise, aiResponsePromise]);

    // AI önerisi yerleşip alanları doldurduktan sonra özel E2E başlığını yaz
    await expect(ownerPage.locator("#item-title")).toBeVisible();
    await ownerPage.fill("#item-title", itemTitle);
    await ownerPage.selectOption("#item-category", "TOOLS");
    await ownerPage.fill(
      "#item-description",
      "Evdeki raf ve mobilya montajı için eksiksiz uç setiyle temiz kullanılmış akülü vidalama. Mahalle komşularımla ücretsiz paylaşıyorum.",
    );

    const step2Btn = ownerPage.getByRole("button", {
      name: /2\. Adıma Geç: Paylaşım Koşulları/i,
    });
    await expect(step2Btn).toBeEnabled({ timeout: 20_000 });
    await step2Btn.click();

    await ownerPage
      .getByRole("button", { name: /3\. Adıma Geç: Yaklaşık Konum/i })
      .click();

    await ownerPage
      .getByRole("button", { name: /Eşyayı Mahallede Yayınla/i })
      .click();

    await ownerPage.waitForURL(/\/ilan\/[0-9a-f-]+/, { timeout: 20_000 });
    await expect(ownerPage.locator("h1")).toContainText(itemTitle);
    const createdItemUrl = ownerPage.url();

    // =========================================================================
    // 3. ARA & 4. TALEP ET (Demo Komşu Ayşe — Ödünç Alan)
    // =========================================================================
    const borrowerContext = await browser.newContext({ locale: "tr-TR" });
    const borrowerPage = await borrowerContext.newPage();

    await borrowerPage.goto("/giris");
    await borrowerPage.fill('input[type="email"]', "ayse@komsu.local");
    await borrowerPage.fill('input[type="password"]', "Komsu2026!");
    await borrowerPage
      .getByRole("button", { name: /Hesabıma Giriş Yap/i })
      .click();
    await borrowerPage.waitForURL(/\/(profil|kesfet|onboarding)/, {
      timeout: 15_000,
    });

    // Keşfet sayfasında yeni eklenen eşyayı ara
    await borrowerPage.goto(`/kesfet?q=${encodeURIComponent(itemTitle)}`);
    const itemLink = borrowerPage.getByRole("link", { name: itemTitle }).first();
    await expect(itemLink).toBeVisible({ timeout: 15_000 });
    await itemLink.click();
    await borrowerPage.waitForURL(createdItemUrl, { timeout: 15_000 });

    // Takvimden ödünç talebi gönder
    await borrowerPage
      .getByRole("button", { name: /Takvimden Ödünç Talebi Gönder/i })
      .click();

    const dialog = borrowerPage.getByRole("dialog");
    await expect(dialog).toBeVisible();

    // Müsait 2 gelecek gün seç
    const availableDays = dialog.locator(
      '[role="grid"] button:not([disabled])',
    );
    await expect(availableDays.first()).toBeVisible();
    const count = await availableDays.count();
    await availableDays.nth(Math.min(1, count - 1)).click();
    await availableDays.nth(Math.min(2, count - 1)).click();

    await dialog
      .locator("textarea")
      .fill("Merhaba komşu, hafta sonu kitaplık kurmak için ödünç alabilir miyim?");

    await dialog
      .getByRole("button", { name: /Ödünç Talebini Gönder/i })
      .click();

    await expect(
      dialog.getByRole("link", { name: /Taleplerimi Gör/i }),
    ).toBeVisible({ timeout: 15_000 });

    // =========================================================================
    // 5. ONAYLA & MESAJLAŞ (Sahip Onaylar, İki Taraf Mesajlaşır)
    // =========================================================================
    await ownerPage.goto("/talepler");
    const ownerRequestCard = ownerPage
      .locator("article, section, div")
      .filter({ hasText: itemTitle })
      .filter({
        has: ownerPage.getByRole("button", {
          name: /Onayla ve Teslim Kodu Üret/i,
        }),
      })
      .first();

    await expect(ownerRequestCard).toBeVisible({ timeout: 15_000 });
    await ownerRequestCard
      .getByRole("button", { name: /Onayla ve Teslim Kodu Üret/i })
      .click();

    const approveDialog = ownerPage.getByRole("dialog");
    await expect(approveDialog).toBeVisible();
    await approveDialog
      .getByRole("button", { name: /Onayla ve Kodu Göster/i })
      .click();

    // 6 haneli teslim kodunu oku
    const handoverCodeEl = ownerPage
      .getByLabel("6 haneli doğrulama kodu")
      .first();
    await expect(handoverCodeEl).toBeVisible({ timeout: 15_000 });
    const handoverCode = (await handoverCodeEl.textContent())?.trim() ?? "";
    expect(handoverCode).toMatch(/^\d{6}$/);

    // Mesajlaşma odasına gir ve mesaj gönder
    const chatHref = await ownerPage
      .locator('a[href^="/mesajlar/"]')
      .first()
      .getAttribute("href");
    expect(chatHref).toBeTruthy();

    await ownerPage.goto(chatHref!);
    const ownerMsg = `Merhaba Ayşe, akşam 19:00'da meydanda buluşalım (${uniqueSuffix})`;
    await ownerPage.locator("textarea").fill(ownerMsg);
    await ownerPage.getByRole("button", { name: /Mesajı gönder/i }).click();
    await expect(ownerPage.getByText(ownerMsg)).toBeVisible({ timeout: 15_000 });

    // Ödünç alan aynı odada mesajı görür ve yanıtlar
    await borrowerPage.goto(chatHref!);
    await expect(borrowerPage.getByText(ownerMsg)).toBeVisible({
      timeout: 15_000,
    });
    const borrowerMsg = `Süper, 19:00'da oradayım teşekkürler (${uniqueSuffix})`;
    await borrowerPage.locator("textarea").fill(borrowerMsg);
    await borrowerPage.getByRole("button", { name: /Mesajı gönder/i }).click();
    await expect(borrowerPage.getByText(borrowerMsg)).toBeVisible({
      timeout: 15_000,
    });

    // =========================================================================
    // 6. TESLİM AL & İADE ET (6 Haneli Tek Kullanımlık Kodlar)
    // =========================================================================
    await borrowerPage.goto("/talepler");
    await borrowerPage
      .getByRole("tab", { name: /Gönderdiğim Talepler/i })
      .click();
    await borrowerPage
      .getByRole("button", { name: /Teslim Aldım \(Kod Gir\)/i })
      .first()
      .click();

    const handoverDialog = borrowerPage.getByRole("dialog");
    await expect(handoverDialog).toBeVisible();
    await handoverDialog.locator("input").first().fill(handoverCode);
    await handoverDialog
      .getByRole("button", { name: /Teslim Almayı Onayla/i })
      .click();

    // İade kodunu oku
    const returnCodeEl = borrowerPage
      .getByLabel("6 haneli doğrulama kodu")
      .first();
    await expect(returnCodeEl).toBeVisible({ timeout: 15_000 });
    const returnCode = (await returnCodeEl.textContent())?.trim() ?? "";
    expect(returnCode).toMatch(/^\d{6}$/);

    // Sahip iade koduyla "İade Aldım" işlemini tamamlar
    await ownerPage.goto("/talepler");
    await ownerPage
      .getByRole("button", { name: /İade Aldım \(Kod Gir\)/i })
      .first()
      .click();

    const returnDialog = ownerPage.getByRole("dialog");
    await expect(returnDialog).toBeVisible();
    await returnDialog.locator("input").first().fill(returnCode);
    await returnDialog
      .getByRole("button", { name: /İadeyi Tamamla/i })
      .click();

    // =========================================================================
    // 7. İADE SONRASI PUANLA (5 Yıldız + Yorum)
    // =========================================================================
    // İade onayından sonra değerlendirme modalı otomatik açılır (veya butondan açılır)
    const reviewDialog = ownerPage.getByRole("dialog");
    await expect(reviewDialog).toBeVisible({ timeout: 15_000 });
    await reviewDialog
      .locator("textarea")
      .fill("Çok nazik ve dakik bir komşu, eşyayı tertemiz teslim etti.");
    await reviewDialog.getByRole("button", { name: /Puanı Gönder/i }).click();

    await expect(
      reviewDialog.getByRole("button", { name: /Harika, Kapat/i }),
    ).toBeVisible({ timeout: 15_000 });

    await ownerContext.close();
    await borrowerContext.close();
  });
});
