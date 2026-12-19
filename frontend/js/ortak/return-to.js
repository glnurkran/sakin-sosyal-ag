/*
  Giriş gereken bir sayfa oturumsuz açılırsa (ör. paylaşılan gönderi bağlantısı) giriş ekranına gidilir,
  girişten ya da kayıttan sonra o sayfaya dönülür: index.html?donus=gonderi.html%3Fid%3D42
*/

/** Dönülecek sayfa; yalnızca uygulamanın kendi sayfaları kabul edilir, başka her şey null. */
export function readTarget(search) {
  const target = new URLSearchParams(search).get("donus") ?? "";
  // "sayfa.html", "sayfa.html?..." ya da "sayfa.html#..."; böylece başka bir siteye yönlendirilemez
  return /^[a-z-]+\.html(?:[?#]|$)/.test(target) && !target.startsWith("index.html") ? target : null;
}

export function goToLogin() {
  const page = location.pathname.split("/").pop();
  const target = `${page}${location.search}${location.hash}`;
  // Akış zaten varsayılan; adres sade kalsın
  location.href = target === "akis.html" || !page ? "index.html" : `index.html?donus=${encodeURIComponent(target)}`;
}
