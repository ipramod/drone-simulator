import type { Metadata, Viewport } from "next";
import "./style.css";
import "./hangar.css";
import "./hud.css";

export const metadata: Metadata = {
  title: "Drone Simulator",
  description:
    "Fly a quadcopter in Metro, Alpine Valley or the Indoor Room. Practise takeoff, landing and navigation from your browser.",
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#1a242c",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
