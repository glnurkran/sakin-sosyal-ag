/*
  Nasıl kullanılır ekranı: nasil-kullanilir.html
  Ana sayfadaki karttan ve profildeki "⋯" menüsünden açılır. Maddeler ortak/help.js'te.
*/

import { getMe } from "../api.js";
import { replaceChildren } from "../ortak/dom.js";
import { renderHeader } from "../ortak/header.js";
import { HELP_ITEMS, helpList } from "../ortak/help.js";
import { goToLogin } from "../ortak/return-to.js";

renderHeader(null);
replaceChildren(document.getElementById("help-root"), helpList(HELP_ITEMS));
getMe().catch((err) => { if (err.status === 401) goToLogin(); });
