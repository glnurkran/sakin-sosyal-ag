/*
  Yarım kalan gönderi: yazı ve seçili hobi bu tarayıcıda, kişiye ayrı saklanır; sunucuya gitmez.
  Fotoğraf saklanmaz (büyük olabilir). Gönderi paylaşılınca ya da yazı boşaltılınca silinir.
*/

const keyFor = (userId) => `sakin-taslak-${userId}`;

/** { content, hobbyId } ya da null */
export function loadDraft(userId) {
  try {
    const draft = JSON.parse(localStorage.getItem(keyFor(userId)));
    return typeof draft?.content === "string" && draft.content.trim() ? draft : null;
  } catch {
    return null;
  }
}

export function saveDraft(userId, { content, hobbyId }) {
  if (!content.trim()) {
    clearDraft(userId);
    return;
  }
  try {
    localStorage.setItem(keyFor(userId), JSON.stringify({ content, hobbyId }));
  } catch {
    /* depolama kapalı ya da dolu: taslak saklanmaz, yazma etkilenmez */
  }
}

export function clearDraft(userId) {
  try {
    localStorage.removeItem(keyFor(userId));
  } catch {
    /* depolama kapalı */
  }
}
