import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "./globals.css";
export const metadata = {
  title: "RiskForge AI · Assurance console",
  description:
    "Investigate synthetic financial operations, compare agent executions and review release decisions.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
