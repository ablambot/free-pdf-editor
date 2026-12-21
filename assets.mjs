import { cpSync, existsSync, mkdirSync } from "node:fs";
import { copyFont } from "./align-font.mjs";
for (const dir of ["wasm", "standard_fonts", "cmaps", "iccs"]) {
  const path = "node_modules/pdfjs-dist/" + dir;
  if (existsSync(path))
    cpSync(path, "public/pdfjs/" + dir, { recursive: true });
}
mkdirSync("public/fonts", { recursive: true });
const root = "node_modules/@expo-google-fonts/noto-sans/";
for (const variant of [
  "400Regular",
  "400Regular_Italic",
  "700Bold",
  "700Bold_Italic",
])
  copyFont(
    root + variant + "/NotoSans_" + variant + ".ttf",
    "public/fonts/" + variant + ".ttf",
  );
cpSync(root + "LICENSE_FONT", "public/fonts/LICENSE_FONT");
for (const [folder, family] of [
  ["cousine", "Cousine"],
  ["noto-serif", "NotoSerif"],
]) {
  const dir = "node_modules/@expo-google-fonts/" + folder + "/";
  for (const variant of [
    "400Regular",
    "400Regular_Italic",
    "700Bold",
    "700Bold_Italic",
  ])
    copyFont(
      dir + variant + "/" + family + "_" + variant + ".ttf",
      "public/fonts/" + family + variant + ".ttf",
    );
  cpSync(dir + "LICENSE_FONT", "public/fonts/" + family + "-LICENSE");
}
