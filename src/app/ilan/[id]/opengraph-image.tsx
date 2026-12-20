import { getPublicItemDetailById } from "@/lib/items/item-service";
import { ITEM_CATEGORY_LABELS } from "@/lib/constants/status-badges";
import {
  OG_IMAGE_CONTENT_TYPE,
  OG_IMAGE_SIZE,
  renderOgCard,
} from "@/lib/seo/og-image";
import { uuidSchema } from "@/lib/validations";

export const alt = "KOMŞU paylaşım ilanı";
export const size = OG_IMAGE_SIZE;
export const contentType = OG_IMAGE_CONTENT_TYPE;

interface ItemOgImageProps {
  params: Promise<{ id: string }>;
}

/**
 * İlan bazlı dinamik paylaşım kartı. Yalnızca herkese açık alanlar
 * (başlık, kategori, bulanık mahalle etiketi) kullanılır; PII veya
 * koordinat asla görsele basılmaz. Görüntüleyen oturumu dikkate alınmaz,
 * dolayısıyla duraklatılmış ilanlar genel karta düşer.
 */
export default async function ItemOpenGraphImage({ params }: ItemOgImageProps) {
  const { id } = await params;
  const item = uuidSchema.safeParse(id).success
    ? await getPublicItemDetailById(id, null)
    : null;

  if (!item) {
    return renderOgCard({
      eyebrow: "Komşu paylaşım ilanı",
      title: "Mahallendeki eşyaları keşfet",
      subtitle: "Bu ilan artık yayında değil; yakınındaki diğer ilanlara göz at.",
    });
  }

  return renderOgCard({
    eyebrow: ITEM_CATEGORY_LABELS[item.category] ?? "Komşu paylaşım ilanı",
    title: item.title,
    subtitle: item.description,
    footnote: `${item.neighborhoodLabel} • En fazla ${item.maxBorrowDays} gün`,
  });
}
