import { createAppIcon } from "@/lib/app-icon";

export const dynamic = "force-static";
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  // iOS rounds the corners itself and shows transparency as black.
  return createAppIcon(size.width, "#bef264");
}
