import { useHealth } from './hooks/useHealth';
import { LibrariesPage } from './pages/LibrariesPage';
import { useState } from 'react';
import type { Library } from './types/api';
import { LibraryPage } from './pages/LibraryPage';

export default function App() {
  const health = useHealth();
  const [library, setLibrary] = useState<Library | null>(null);
  return <main className="shell">
    <header><strong>ShotCheck<span className="brand-dot">.</span></strong><span className={`connection ${health.status}`} data-testid="health">{health.status === 'online' ? 'Local engine connected' : health.status === 'connecting' ? 'Connecting…' : 'Local engine offline'}</span></header>
    {health.status === 'offline' && <p role="alert" className="error">Cannot connect to the local engine. Restart ShotCheck, or start the backend if you are developing.</p>}
    {health.model?.model_status === 'loading' && <p role="status" className="progress-panel">Preparing the local search model… First use downloads about 600 MB of model weights. Your photos stay on this Mac.</p>}
    {health.model?.model_error && <p className="error" role="alert">{health.model.model_error}</p>}
    {library ? <LibraryPage key={library.id} initial={library} onBack={() => setLibrary(null)} /> : <LibrariesPage onOpen={setLibrary} />}
  </main>;
}
