import type { Metadata, Viewport } from "next";
import "@fontsource/mali/400.css";
import "@fontsource/mali/600.css";
import "@fontsource/itim/400.css";
import "@fontsource/shantell-sans/400.css";
import "@fontsource/kalam/400.css";
import "@fontsource/patrick-hand/400.css";
import "@fontsource/caveat/600.css";
import "@fontsource/dancing-script/600.css";
import "@fontsource/great-vibes/400.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "星夜纸坊 · 3D 立体贺卡",
  description: "制作并寄出一张有温度、可翻开、带火漆与烫金光影的 3D 立体贺卡",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="bg-[#fbfaf9] text-stone-900 antialiased selection:bg-amber-200/60">
        {children}
      </body>
    </html>
  );
}
