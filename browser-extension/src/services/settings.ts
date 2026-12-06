import { DEFAULT_DESKTOP_COLS } from "../shared/layout";
import type { AtlasSettings } from "../shared/types";
import { createPublicClient } from "./authSession";

export async function loadSettings(): Promise<AtlasSettings> {
  const client = await createPublicClient();
  const settings = await client.get<AtlasSettings>("/api/settings", { auth: false });

  const desktopCols =
    typeof settings?.desktopCols === "number" && settings.desktopCols > 0
      ? settings.desktopCols
      : DEFAULT_DESKTOP_COLS;

  return { ...settings, desktopCols };
}
