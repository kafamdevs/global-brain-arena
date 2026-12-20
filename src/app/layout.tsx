import type { Metadata } from "next";
import "./globals.css";
import { FirebaseProvider } from "@/components/FirebaseProvider";

export const metadata: Metadata = {
  title: "NationIQ — Global Brain Arena",
  description:
    "Challenge strangers worldwide in 4-format Brain Duels (Trivia, Logic IQ, Geo-Pin, Closest Guess) and represent your country on the live world map.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">
        <FirebaseProvider>{children}</FirebaseProvider>
      </body>
    </html>
  );
}
