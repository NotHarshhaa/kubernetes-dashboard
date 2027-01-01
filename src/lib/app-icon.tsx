import { ImageResponse } from "next/og";

import { AppLogo } from "@/components/app-logo";

/** Without a background the rounded corners of the logo stay transparent. */
export function createAppIcon(size: number, background = "transparent") {
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: "100%",
        height: "100%",
        background,
      }}
    >
      <AppLogo width={size} height={size} />
    </div>,
    { width: size, height: size },
  );
}
