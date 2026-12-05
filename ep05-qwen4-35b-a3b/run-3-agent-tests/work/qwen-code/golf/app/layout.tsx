import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Backyard Mini Golf",
  description:
    "A 3D mini golf game: three backyard holes with a ramp, a windmill, and a pond hazard.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}