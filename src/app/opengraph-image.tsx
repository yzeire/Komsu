import {
  OG_IMAGE_CONTENT_TYPE,
  OG_IMAGE_SIZE,
  renderOgCard,
} from "@/lib/seo/og-image";
import { SITE_DEFAULT_TITLE } from "@/lib/seo/site-metadata";

export const alt = SITE_DEFAULT_TITLE;
export const size = OG_IMAGE_SIZE;
export const contentType = OG_IMAGE_CONTENT_TYPE;

export default async function OpenGraphImage() {
  return renderOgCard({
    eyebrow: "Yapay zekâ destekli komşuluk",
    title: "Mahallendeki eşyaları paylaş, dayanışmayı büyüt",
    subtitle:
      "Kullanılmayan eşyaları komşularınla güvenle ödünç ver, ihtiyacını yakınında bul.",
  });
}
