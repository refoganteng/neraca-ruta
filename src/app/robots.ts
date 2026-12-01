import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/login", "/privacy", "/terms", "/icons/", "/og-image.png"],
        disallow: [
          "/api/",
          "/auth/",
          "/menunggu-persetujuan",
          "/onboarding",
          "/transaksi",
          "/terjadwal",
          "/wadah",
          "/tabungan",
          "/budget",
          "/laporan",
          "/reminder",
          "/pengaturan",
          "/manajemen-user",
          "/cepat",
        ],
      },
    ],
    sitemap: "https://neruta.my.id/sitemap.xml",
    host: "https://neruta.my.id",
  };
}
