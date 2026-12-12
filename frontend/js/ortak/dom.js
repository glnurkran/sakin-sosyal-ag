/*
  Güvenli eleman oluşturma.
  Kullanıcı metni her zaman metin düğümü olarak eklenir; innerHTML kullanılmaz.
  Böylece gönderiye yazılan <script> gibi ifadeler çalışmaz, düz metin görünür.

  Örnek:
    h("a", { class: "btn", href: "akis.html", onClick: () => {} }, "Akışa dön")
*/

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);

  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "class") el.className = value;
    else if (key === "dataset") Object.assign(el.dataset, value);
    else if (key.startsWith("on") && typeof value === "function") el.addEventListener(key.slice(2).toLowerCase(), value);
    else if (value === true) el.setAttribute(key, "");
    else el.setAttribute(key, String(value));
  }

  append(el, children);
  return el;
}

function append(el, children) {
  for (const child of children.flat(Infinity)) {
    if (child === undefined || child === null || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

/** Bir kabın içini boşaltıp yeni içerik koyar. */
export function replaceChildren(el, ...children) {
  el.replaceChildren();
  append(el, children);
}

/** SVG elemanı (ikonlar için). */
export function svg(tag, attrs = {}, ...children) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
  children.forEach((c) => el.append(c));
  return el;
}
