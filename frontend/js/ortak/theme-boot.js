/*
  Tema yükleyici — her sayfanın <head> kısmında, CSS'ten önce ve "module" OLMADAN yüklenir.
  Sayfa çizilmeden temayı ayarlar; böylece karanlık modda açılışta beyaz bir an parlamaz.
  Kayıtlı tercih yoksa cihazın ayarı (aydınlık/karanlık) kullanılır.
*/
(function () {
  var theme = null;
  try {
    theme = localStorage.getItem("sakin-tema");
  } catch (e) {
    /* localStorage kapalıysa cihaz ayarına bakılır */
  }
  if (theme !== "light" && theme !== "dark") {
    theme = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  document.documentElement.setAttribute("data-theme", theme);
})();
