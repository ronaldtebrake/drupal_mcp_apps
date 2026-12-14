"use client";

import { useEffect, useRef, useState } from 'react';
import { createDrupalRenderer, createHttpTransport } from '@drupal/openui/renderer';
import { consumeSource, responseChunks } from '@/lib/consume-stream.mjs';
import { recordedChunks } from '@/lib/recorded-source.mjs';

export default function RendererDemo({ liveEnabled = false }) {
  const [prompt, setPrompt] = useState('Create a team snapshot with open items, work ready for review, and a short introduction.');
  const [html, setHtml] = useState(''), [source, setSource] = useState('');
  const [state, setState] = useState({ streaming: false, busy: false, error: '', tree: [] });
  const [message, setMessage] = useState(''), [mode, setMode] = useState('');
  const [active, setActive] = useState(false);
  const current = useRef(null);
  useEffect(() => () => { current.current?.abort.abort(); current.current?.renderer.dispose(); }, []);

  async function run(nextMode) {
    current.current?.abort.abort();
    current.current?.renderer.dispose();
    const abort = new AbortController(), run = { abort, renderer: null };
    current.current = run;
    run.renderer = createDrupalRenderer({
      transport: createHttpTransport({ endpoint: '/api/drupal' }),
      onState: (next) => { if (current.current === run) setState(next); },
      onPreview: (nextHtml) => { if (current.current === run) setHtml(nextHtml); },
    });
    setMode(nextMode); setMessage(''); setSource(''); setActive(true);
    try {
      const chunks = nextMode === 'recorded' ? recordedChunks({ signal: abort.signal }) :
        responseChunks(await fetch('/api/chat', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt }), signal: abort.signal,
        }));
      await consumeSource(chunks, run.renderer, { signal: abort.signal, onSource: setSource });
    } catch (error) {
      if (!abort.signal.aborted && current.current === run) {
        abort.abort();
        run.renderer.cancel();
        setMessage(error instanceof Error ? error.message : 'Generation failed.');
      }
    } finally { if (current.current === run) setActive(false); }
  }

  function stop() {
    current.current?.abort.abort(); current.current?.renderer.cancel();
    setActive(false); setMessage('Stopped. The last successful preview remains visible.');
  }

  const working = active || state.busy;
  return <main>
    <header className="masthead"><a href="/" aria-label="OpenUI for Drupal home"><span className="mark">◈</span> OpenUI <span className="cross">×</span> Drupal</a><span className="pill">CLI renderer example</span></header>
    <section className="intro"><p className="eyebrow">YOUR COMPONENTS. NATIVE DRUPAL.</p><h1>Ask for an interface.<br /><span>Watch Drupal build it.</span></h1><p>OpenUI describes the composition. Drupal renders the original templates, styles and behavior as the source arrives.</p></section>
    <section className="workspace">
      <div className="composer"><label htmlFor="prompt">What would you like to see?</label><textarea id="prompt" value={prompt} maxLength={4000} onChange={(event) => setPrompt(event.target.value)} disabled={working} /><div className="actions"><button className="primary" disabled={!liveEnabled || working || !prompt.trim()} onClick={() => run('live')}>Generate live <span>↗</span></button><button disabled={working} onClick={() => run('recorded')}>Play recorded stream</button>{working && <button className="stop" onClick={stop}>Stop</button>}</div><p className="hint">{liveEnabled ? 'Live generation uses the server-configured model and your installed component catalog.' : 'Live generation is off. Configure the server’s model key to enable it.'} The recorded stream uses illustrative data and the same Drupal rendering path.</p></div>
      <div className="preview-header"><div><span className={working ? 'dot active' : 'dot'} /><strong>{state.streaming || active ? 'Receiving source' : state.busy ? 'Rendering in Drupal' : html ? 'Rendered in Drupal' : 'Native preview'}</strong></div><span>{mode === 'recorded' ? 'RECORDED SOURCE · NO MODEL CALL' : mode === 'live' ? 'LIVE GENERATION' : 'PREVIEW ONLY'}</span></div>
      {(message || state.error) && <p className="notice" role="alert">{message || state.error}</p>}
      <div className="preview" aria-busy={working}>{html ? <iframe title="Native Drupal component preview" sandbox="allow-scripts" srcDoc={html} inert={working} /> : <div className="empty"><span>◈</span><h2>Your Drupal components appear here</h2><p>Play the recorded stream to try the renderer.<br />Enable OpenUI Examples in your local Drupal site first.</p></div>}</div>
      <footer className="preview-footer"><span>No content is saved or changed.</span><span>{state.tree?.length || 0} root components</span></footer>
    </section>
    <details className="source"><summary>Inspect the OpenUI source <span>{new TextEncoder().encode(source).length.toLocaleString()} bytes</span></summary><pre aria-label="Accumulated OpenUI source">{source || 'Source will appear when a stream starts.'}</pre></details>
    <footer className="footnote">Created with the official OpenUI CLI · Native rendering through the standalone Drupal module</footer>
  </main>;
}
