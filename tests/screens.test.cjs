// React Native Web ile ağ ve oturum gerektirmeyen ilk çizim kontrolleri.
const React = require("react");
const rn = require("react-native-web");
const { renderToStaticMarkup } = require("react-dom/server");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const test = require("node:test");
const assert = require("node:assert/strict");

const deps = {
  "react-native": rn,
  "react-native-safe-area-context": {
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  },
  "expo-router": { router: { canGoBack: () => false } },
  "expo-image": { Image: rn.Image },
  "expo-linear-gradient": { LinearGradient: rn.View },
  "@expo/vector-icons": { Ionicons: () => null },
  "@react-native-async-storage/async-storage": { getItem: () => null, setItem: async () => {} },
  "@/lib/auth-store": { useAuth: (fn) => fn({ session: null }) },
  "@/lib/auth": { useAuth: (fn) => fn({ session: null }) },
  "@/lib/supabase": {},
  "@/lib/social": { useSocial: (fn) => fn({ following: {} }) },
  "@/lib/notifications": { useUnreadCount: () => 0 },
  "@/components/image-picker-sheet": { ImagePickerSheet: () => null },
  "@/components/avatar": { Avatar: () => null },
  "@/lib/nav": {},
  "@/lib/alerts": {},
  "@/lib/export": {},
  "@/lib/news": { useNewsPolling: () => {} },
  "@/lib/sync": {},
  "@/lib/share-card": {},
  "@/components/logo": { Logo: () => null },
};
const cache = new Map();
function source(file) {
  let p = file + ".tsx";
  if (!fs.existsSync(p)) p = file + ".ts";
  if (cache.has(p)) return cache.get(p);
  const out = {};
  cache.set(p, out);
  const js = ts.transpileModule(fs.readFileSync(p, "utf8"), {
    fileName: p,
    compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
    },
  }).outputText;
  const resolve = (k) =>
    deps[k] ??
    (k.startsWith("@/")
      ? source(path.resolve("src", k.slice(2)))
      : k.startsWith(".")
        ? source(path.resolve(path.dirname(p), k))
        : require(k));
  new Function("exports", "require", js)(out, resolve);
  return out;
}
for (const [name, caption] of [
  ["auth", "Şifremi unuttum"],
  ["tonight", "Nasıl hissediyorsun?"],
  ["wrapped", "Yıllık film hedefi"],
  ["settings", "İzleme tercihleri"],
  ["profile", "Watchary Wrapped"],
]) {
  test(name + " ekranı açılır", () => {
    const Screen = source(path.resolve("src/app", name)).default;
    const html = renderToStaticMarkup(React.createElement(Screen));
    assert.ok(html.includes(caption));
  });
}
