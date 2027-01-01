"use client";

export default function ErrorPage() {
  return (
    <main className="page failed">
      <h1>No pudimos cargar los entrenos</h1>
      <p>Los datos siguen guardados. Probá de nuevo en un momento.</p>
      <button className="primary" onClick={() => window.location.reload()}>
        Reintentar
      </button>
    </main>
  );
}
