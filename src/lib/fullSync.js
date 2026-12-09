// Повна синхронізація після покупки пакета: скидаємо кеш прав і перезавантажуємо додаток,
// щоб меню, розділи й функції відповідали базі. Журнали тренувань і їжі лежать окремо і не чіпаються.
export function fullSync() {
  try { localStorage.removeItem('feat:v1'); } catch { /* ignore */ }
  setTimeout(() => window.location.reload(), 400);
}
