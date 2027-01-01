// Cola de descargas: baja los capítulos de a uno y vive fuera de las pantallas, así que sigue aunque se cambie de
// pantalla y todas muestran lo mismo. Sin React Native, para poder probarla con node.

const idOf = (seriesSlug, chapterSlug) => `${seriesSlug}/${chapterSlug}`;

// download(series, chapter, onProgress(done, total)): si onProgress lanza, tiene que detenerse y borrar lo bajado.
// onSaved(): terminó un capítulo.
// keep([{ series, chapter }]): lo que falta, cada vez que cambia, para retomarlo con restore() al volver a abrir la app.
export function createDownloadQueue(download, onSaved, keep) {
  // { id, series, chapter, status: 'queued' | 'downloading' | 'failed', done, total }. Nunca se modifican: se reemplazan.
  let items = [];
  let running = false;
  const listeners = new Set();

  const set = (next) => {
    items = next;
    listeners.forEach((notify) => notify());
  };
  const patch = (id, change) => set(items.map((i) => (i.id === id ? { ...i, ...change } : i)));
  const setAndKeep = (next) => {
    set(next);
    try {
      keep(items.map(({ series, chapter }) => ({ series, chapter })));
    } catch {
      // Sin espacio, por ejemplo: la cola sigue, aunque no se pueda retomar después.
    }
  };

  // Lo que ya estaba en la cola conserva su lugar; lo que había fallado se vuelve a intentar.
  const enqueue = (entries) => {
    if (!entries.length) return;
    const pending = new Set(items.filter((i) => i.status !== 'failed').map((i) => i.id));
    const added = entries
      .map(({ series, chapter }) => ({ id: idOf(series.slug, chapter.slug), series, chapter, status: 'queued', done: 0, total: 0 }))
      .filter((i) => !pending.has(i.id));
    const ids = new Set(added.map((i) => i.id));
    setAndKeep([...items.filter((i) => !ids.has(i.id)), ...added]);
    run();
  };

  async function run() {
    if (running) return;
    running = true;
    let item;
    while ((item = items.find((i) => i.status === 'queued'))) {
      const { id, series, chapter } = item;
      // Deja de estarlo al cancelarse, aunque se haya vuelto a pedir enseguida: ese pedido es otro, y espera su turno.
      const active = () => items.find((i) => i.id === id)?.status === 'downloading';
      patch(id, { status: 'downloading' });
      try {
        await download(series, chapter, (done, total) => {
          if (!active()) throw new Error('cancelled');
          patch(id, { done, total });
        });
        setAndKeep(items.filter((i) => i.id !== id));
        onSaved();
      } catch {
        if (active()) patch(id, { status: 'failed' }); // sigue con el resto
      }
    }
    running = false;
  }

  return {
    subscribe(notify) {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    getItems: () => items,
    find: (seriesSlug, chapterSlug) => items.find((i) => i.id === idOf(seriesSlug, chapterSlug)),
    add: (series, chapters) => enqueue(chapters.map((chapter) => ({ series, chapter }))),
    restore: enqueue,
    cancel: (id) => setAndKeep(items.filter((i) => i.id !== id)),
    cancelSeries: (seriesSlug) => setAndKeep(items.filter((i) => i.series.slug !== seriesSlug)),
    cancelAll: () => setAndKeep([]),
    retryFailed() {
      set(items.map((i) => (i.status === 'failed' ? { ...i, status: 'queued', done: 0, total: 0 } : i)));
      run();
    },
  };
}

export const downloadPercent = ({ done, total }) => (total ? Math.round((done / total) * 100) : 0);

// Lo que se puede descargar de una vez. `from`: el número por el que va la lectura (-1 si ya leyó todo).
// `skip`: los slugs ya descargados o en la cola.
export function downloadOptions({ chapters, readSlugs, from, skip }) {
  const read = new Set(readSlugs);
  const missing = chapters.filter((ch) => !skip.has(ch.slug));
  const unread = missing.filter((ch) => !read.has(ch.slug));
  const upcoming = new Set(from < 0 ? [] : chapters.slice(from));
  const next = unread.filter((ch) => upcoming.has(ch));
  return [
    ...[1, 5, 10, 25]
      .filter((n) => next.length >= n)
      .map((n) => ({ key: `next${n}`, label: n === 1 ? 'Siguiente número' : `Siguientes ${n}`, chapters: next.slice(0, n) })),
    { key: 'unread', label: `No leídos (${unread.length})`, chapters: unread },
    { key: 'all', label: `Todos (${missing.length})`, chapters: missing },
  ].filter((o) => o.chapters.length > 0);
}
