// GitHub Pages, bilinmeyen her adres için 404.html sunar. Bu betik o sayfayı uygulamanın
// index.html'inden üretir ve başına küçük bir yönlendirme ekler:
//   /depo/app/...  -> uygulama açılır (sayfa yenilense de çalışır)
//   /depo/başka    -> tanıtım sitesine (/depo/) yönlendirilir
import { readFileSync, writeFileSync } from "node:fs";

const html = readFileSync("dist/app/index.html", "utf8");
const redirect =
  "<script>(function(){var p=location.pathname.split('/');" +
  "if(p[2]!=='app'){location.replace('/'+p[1]+'/');}})();</script>";

if (!html.includes("<head>")) throw new Error("dist/app/index.html içinde <head> yok");
writeFileSync("dist/404.html", html.replace("<head>", "<head>" + redirect));
console.log("dist/404.html hazır");
