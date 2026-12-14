import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createDrupalRenderer, createHttpTransport, createPreviewFrame, library } from '@drupal/openui/renderer';
import { parseComposition, flatten, updateProp } from '@drupal/openui/library';
import { addReplay, exampleFor, matches, maxReplays, readReplays } from './gallery.mjs';

const browser = window.__DRUPAL_BROWSER_PREVIEW__;
const PlaygroundContext = React.createContext(null);

function Playground() {
  const renderer = useRef(null), replayGeneration = useRef(0);
  const [state, setState] = useState({ boot: null, tree: [], program: '', error: '', busy: false, streaming: false });
  const [html, setHtml] = useState('');
  const [replaying, setReplaying] = useState(false);
  const { boot, tree, error, streaming } = state;
  const setError = (error) => setState((previous) => ({ ...previous, error: error.message || String(error) }));

  useEffect(() => {
    if (!browser?.boot || !browser?.endpoint || !browser?.token) {
      setState((previous) => ({ ...previous, error: 'The playground configuration is missing. Reload this page from Drupal.' }));
      return;
    }
    const instance = createDrupalRenderer({
      transport: createHttpTransport({ endpoint: browser.endpoint, token: browser.token }),
      onState: setState,
      onPreview: setHtml,
    });
    renderer.current = instance;
    Promise.resolve(instance.boot(browser.boot)).catch((error) => {
      if (renderer.current === instance) setState((previous) => ({ ...previous, error: error.message || String(error) }));
    });
    return () => {
      replayGeneration.current++;
      renderer.current = null;
      instance.dispose();
    };
  }, []);

  const edit = (nextTree) => {
    try { renderer.current?.edit(nextTree); } catch (error) { setError(error); }
  };
  const loadSource = (source) => renderer.current.update(source, { streaming: false, theme: boot.theme });
  const replay = async (source) => {
    const instance = renderer.current;
    if (!instance || !boot || streaming || replaying) return;
    const generation = ++replayGeneration.current;
    const characters = Array.from(source);
    const step = Math.max(24, Math.ceil(characters.length / 48));
    setReplaying(true);
    try {
      for (let count = step; count < characters.length; count += step) {
        if (generation !== replayGeneration.current) return;
        await instance.update(characters.slice(0, count).join(''), { streaming: true, theme: boot.theme });
        await new Promise((resolve) => setTimeout(resolve, 120));
      }
      if (generation === replayGeneration.current) await instance.update(characters.join(''), { streaming: false, theme: boot.theme });
    } catch (error) {
      if (generation === replayGeneration.current) setError(error);
    } finally {
      if (generation === replayGeneration.current) setReplaying(false);
    }
  };

  return <PlaygroundContext.Provider value={{ ...state, html, replaying, replay, loadSource, edit }}>
    {!boot
      ? <div className="waiting"><strong>OpenUI for Drupal</strong><p role="status">{error || 'Preparing the component playground…'}</p></div>
      : <Editor tree={tree} />}
  </PlaygroundContext.Provider>;
}

function Gallery({ onChoose, hasTree, disabled, visible }) {
  const { boot } = React.useContext(PlaygroundContext);
  const [limit, setLimit] = useState(20);
  const [query, setQuery] = useState('');
  const [provider, setProvider] = useState('');
  if (!visible) return null;
  const entries = Object.values(boot.catalog);
  const providers = [...new Set(entries.map(entry => entry.provider).filter(Boolean))].sort();
  const results = entries.filter(entry => matches(entry, query, provider));
  const examples = flatten(boot.tree || []);

  return <section className="gallery" aria-label="Installed Drupal components">
    <input type="search" aria-label="Search installed components" placeholder="Search components, props or slots" value={query} onChange={event => { setQuery(event.target.value); setLimit(20); }} />
    {providers.length > 1 && <select aria-label="Provider" value={provider} onChange={event => { setProvider(event.target.value); setLimit(20); }}>
      <option value="">All providers</option>
      {providers.map(name => <option key={name}>{name}</option>)}
    </select>}
    <div className="panel-title">Installed components <span>{results.length}</span></div>
    {!results.length && <p>{entries.length ? 'Try another search or provider.' : 'Enable a module or theme with Single Directory Components to get started.'}</p>}
    {results.slice(0, limit).map(entry => {
      const props = Object.entries(entry.props?.properties || {});
      const slots = Object.keys(entry.slots || {});
      const example = entry.supported && exampleFor(entry, examples);
      const missing = (entry.props?.required || []).filter(key => !Object.hasOwn(example.props || {}, key));
      return <article key={entry.id}>
        <h3>{entry.name || entry.id}</h3>
        <code>{entry.id}</code>
        {entry.description && <p>{entry.description}</p>}
        <details>
          <summary>{props.length} {props.length === 1 ? 'prop' : 'props'} · {slots.length} {slots.length === 1 ? 'slot' : 'slots'}</summary>
          {props.map(([name, field]) => <div key={name}><b>{name}</b> {String(field.type || 'JSON')}{entry.props.required?.includes(name) ? ' · required' : ''}</div>)}
          {slots.map(name => <div key={name}><b>{name}</b> slot</div>)}
        </details>
        {!entry.supported ? <p>Unavailable · {entry.reason}</p> : <>
          {missing.length > 0 && <p>Supply {missing.join(', ')} in the inspector or source.</p>}
          <div className="actions">
            <button disabled={disabled} onClick={() => onChoose(example, false)}>{missing.length ? 'Configure' : 'Preview'}</button>
            {hasTree && <button disabled={disabled} onClick={() => onChoose(example, true)}>+ Append</button>}
          </div>
        </>}
      </article>;
    })}
    {results.length > limit && <button onClick={() => setLimit(limit + 20)}>Show more components</button>}
  </section>;
}

function Inspector({ tree, selected, select, disabled }) {
  const { boot, edit } = React.useContext(PlaygroundContext);
  const rows = flatten(tree);
  const row = rows.find(entry => JSON.stringify(entry.path) === selected) ||
    rows.find(entry => entry.node.component === boot.initial_component) || rows[0];
  const schema = row && boot.catalog[row.node.component];
  const change = (name, value) => edit(updateProp(tree, row.path, name, value));
  return <>
    <div className="panel-title">Composition <span>{rows.length}</span></div>
    <nav aria-label="Composition components">{rows.map(({ node, path, depth }) =>
      <button key={JSON.stringify(path)} className="component-row" aria-pressed={JSON.stringify(path) === JSON.stringify(row?.path)}
        style={{ paddingLeft: 12 + depth * 14 }} onClick={() => select(JSON.stringify(path))}>
        <span className="component-dot" />{boot.catalog[node.component]?.name || node.component}
      </button>)}</nav>
    {row && <fieldset className="properties" disabled={disabled}>
      <h2>{schema?.name || row.node.component}</h2>
      <code>{row.node.component}</code>
      {Object.entries(schema?.props?.properties || {}).map(([name, field]) => {
        const value = row.node.props[name];
        const title = (field.title || name) + (schema.props.required?.includes(name) ? ' *' : '');
        if (field.enum) return <label className="field" key={name}>{title}
          <select value={value === undefined ? '' : String(value)} onChange={event => change(name, event.target.value === '' ? undefined : field.enum.find(item => String(item) === event.target.value))}>
            <option value="">Default</option>
            {field.enum.map(item => <option key={String(item)} value={String(item)}>{field['meta:enum']?.[item] || String(item)}</option>)}
          </select>
        </label>;
        if (field.type === 'boolean') return <label className="check" key={name}>
          <input type="checkbox" checked={Boolean(value)} onChange={event => change(name, event.target.checked)} />{title}
        </label>;
        if (['number', 'integer'].includes(field.type)) return <label className="field" key={name}>{title}
          <input type="number" value={value ?? ''} onChange={event => change(name, event.target.value === '' ? undefined : Number(event.target.value))} />
        </label>;
        if (field.type === 'string') return <label className="field" key={name}>{title}
          <textarea rows={name.includes('text') || name.includes('note') ? 3 : 1} value={value ?? ''} onChange={event => change(name, event.target.value)} />
        </label>;
        return <div className="field" key={name}><span>{title}</span><small>Set this structured prop in OpenUI source.</small></div>;
      })}
      {schema?.props?.required?.length > 0 && <p>* Required prop</p>}
    </fieldset>}
  </>;
}

function Dialog({ title, close, children }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  return <dialog ref={dialog} onCancel={close} aria-label={title}>
    <header><h2>{title}</h2><button aria-label="Close dialog" onClick={close}>×</button></header>
    {children}
  </dialog>;
}

function Source({ initial, close, apply }) {
  const [source, setSource] = useState(initial);
  const [error, setError] = useState('');
  return <Dialog title="OpenUI composition" close={close}>
    <p>Use installed Drupal components, JSON props and named slots.</p>
    <textarea className="source" aria-label="OpenUI source" spellCheck={false} value={source} onChange={event => setSource(event.target.value)} />
    {error && <p className="error" role="alert">{error}</p>}
    <button className="primary" onClick={() => {
      try {
        parseComposition(source, library);
        apply(source);
        close();
      } catch (error) { setError(error.message); }
    }}>Preview composition</button>
  </Dialog>;
}

function Replays({ close, canSave, play, apply }) {
  const { boot, program } = React.useContext(PlaygroundContext);
  const key = JSON.stringify(['openui.replays.v1', browser.endpoint, browser.account, boot.theme]);
  const [items, setItems] = useState([]);
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => {
    try { setItems(readReplays(sessionStorage.getItem(key))); }
    catch { setMessage('Saved replays could not be read in this tab.'); }
  }, [key]);
  function save(list, feedback) {
    try {
      sessionStorage.setItem(key, JSON.stringify(list));
      setItems(list);
      setMessage(feedback);
      setName('');
    } catch { setMessage('Browser storage is full or unavailable. Changes were not saved.'); }
  }
  function open(source, callback) {
    try {
      parseComposition(source, library);
      callback(source);
      close();
    } catch (error) { setMessage(error.message); }
  }
  return <Dialog title="Saved replays" close={close}>
    <p>Keep up to {maxReplays} programs for this theme in this tab. Source includes prop values. Avoid sensitive data.</p>
    <form className="actions" onSubmit={event => {
      event.preventDefault();
      if (canSave && name.trim()) save(addReplay(items, name, program), 'Replay saved.');
    }}>
      <input placeholder="Name this composition" aria-label="Replay name" value={name} onChange={event => setName(event.target.value)} maxLength={64} />
      <button className="primary" disabled={!canSave || !name.trim()}>Save replay</button>
    </form>
    {!canSave && <p>Preview a valid composition to save it.</p>}
    {message && <p role="status">{message}</p>}
    {items.map(({ name, source }, index) => <div key={index} className="record">
      <strong>{name}</strong>
      <div className="actions">
        <button onClick={() => open(source, apply)}>Load</button>
        <button onClick={() => open(source, play)}>Replay</button>
        <button onClick={() => save(items.filter((_, n) => n !== index), 'Replay deleted.')}>Delete</button>
      </div>
    </div>)}
    {items.length === maxReplays && <p>The next new program replaces the oldest replay.</p>}
  </Dialog>;
}

function Preview({ html, inert }) {
  const iframe = useRef(null);
  const preview = useRef(null);
  useEffect(() => {
    const frame = createPreviewFrame(iframe.current);
    preview.current = frame;
    return () => frame.dispose();
  }, []);
  useEffect(() => {
    preview.current.render(html);
  }, [html]);
  return <iframe ref={iframe} title="Drupal component composition" sandbox="allow-scripts" inert={inert} />;
}

function Editor({ tree }) {
  const { boot, program, error, issue, edit, html, busy, streaming, replay, replaying, loadSource } = React.useContext(PlaygroundContext);
  const [selected, setSelected] = useState('');
  const [width, setWidth] = useState('desktop');
  const [modal, setModal] = useState('');
  const [gallery, setGallery] = useState(!tree.length);
  const locked = streaming || replaying;
  const ready = Boolean(!locked && !busy && !error && tree.length);
  const close = () => setModal('');
  const inspect = (index = 0) => {
    setSelected(JSON.stringify([index]));
    setGallery(false);
  };
  const apply = source => { inspect(); loadSource(source); };
  const play = source => { inspect(); replay(source); };
  const choose = (node, append) => {
    inspect(append ? tree.length : 0);
    edit(append ? [...tree, node] : [node]);
  };
  return <div className="composer">
    <header className="top">
      <div className="brand">
        <svg viewBox="0 0 32 36" aria-hidden="true"><path d="M16 0C14 9 2 12 2 22a14 14 0 0 0 28 0C30 12 18 9 16 0Z" fill="#0878db"/><path d="M9 22a7 7 0 0 0 14 0c0-5-6-8-7-10-1 2-7 5-7 10Z" fill="white"/></svg>
        <div><strong>OpenUI for Drupal</strong><span>Component playground</span></div>
      </div>
      <div className="actions">
        <button disabled={locked} onClick={() => setModal('saved')}>Saved replays</button>
        <button disabled={locked} onClick={() => setModal('source')}>OpenUI source</button>
        <button className="primary" disabled={!ready} onClick={() => play(program)}>▷ Replay stream</button>
      </div>
    </header>
    <div className="workspace">
      <aside className="inspector">
        <div className="segmented">
          <button aria-pressed={!gallery} onClick={() => setGallery(false)}>Inspector</button>
          <button aria-pressed={gallery} onClick={() => setGallery(true)}>Gallery</button>
        </div>
        {boot.tree?.length > 0 && <button className="restore" disabled={locked} onClick={() => {
          inspect();
          edit(boot.tree);
        }}>↺ Restore example</button>}
        <Gallery visible={gallery} disabled={locked} hasTree={tree.length > 0} onChoose={choose} />
        {!gallery && <Inspector tree={tree} selected={selected} select={setSelected} disabled={locked} />}
      </aside>
      <section className="preview-pane" aria-label="Drupal-rendered preview">
        <div className="preview-toolbar">
          <span role="status" className={'status ' + (error ? 'invalid' : '')}>
            <i />{error ? 'Preview needs attention' : locked ? 'Replaying OpenUI source…' : busy ? 'Rendering in Drupal…' : tree.length ? 'Rendered by Drupal' : 'Waiting for components'}
          </span>
          <div className="segmented">
            <button aria-pressed={width === 'desktop'} onClick={() => setWidth('desktop')}>Desktop</button>
            <button aria-pressed={width === 'mobile'} onClick={() => setWidth('mobile')}>Mobile</button>
          </div>
        </div>
        {error && <div className="error" role="alert">{error}
          {issue?.hint && issue.hint !== error && <small>{issue.hint}</small>}
          {html && <small>Your last successful preview remains visible.</small>}
        </div>}
        <div className={'preview-stage ' + width} aria-busy={locked || busy}>
          {html && (tree.length || error)
            ? <Preview html={html} inert={locked || busy} />
            : <p>{tree.length ? 'Preparing your Drupal components…' : 'Select a component from the gallery or enter OpenUI source.'}</p>}
        </div>
        <footer><span>Theme · {boot.theme}</span><span>Preview only · no content changes</span></footer>
      </section>
    </div>
    {modal === 'source' && <Source initial={program} close={close} apply={apply} />}
    {modal === 'saved' && <Replays close={close} canSave={ready} play={play} apply={apply} />}
  </div>;
}
createRoot(document.getElementById('app')).render(<Playground />);
