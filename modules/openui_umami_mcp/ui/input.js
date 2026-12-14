import { mcpUi } from '@drupal/openui/mcp';

/** One official MCP Apps tool invocation owns this iframe's source lifecycle. */
export function bindUmamiInput(app, ui) {
  let claimed = false, terminal = false, fullInput = false;
  let source = '', question, applied;
  const fail = (error) => { terminal = true; ui.failInput(error); };
  const validateQuestion = (value) => {
    if (value !== undefined && (typeof value !== 'string' || new TextEncoder().encode(value).byteLength > 4000)) {
      throw new Error('Use a question of at most 4000 UTF-8 bytes.');
    }
  };
  const accept = (args, streaming) => {
    if (typeof args?.program !== 'string') return;
    validateQuestion(args.question);
    if (!streaming && !args.program.trim()) throw new Error('Provide a non-empty OpenUI program.');
    if (new TextEncoder().encode(args.program).byteLength > 65536) throw new Error('OpenUI source exceeded 65536 bytes.');
    if (!claimed) {
      claimed = true;
      ui.beginInput({ question: args.question, inspect: streaming });
    }
    source = args.program;
    if (typeof args.question === 'string' && args.question !== question) {
      question = args.question;
      ui.setInputQuestion(question);
    }
    if (applied?.source === source && applied.streaming === streaming) return;
    applied = { source, streaming };
    // Auto-open only when the first partial claims this invocation. Subsequent
    // snapshots must respect a user who closed the inspector while streaming.
    void Promise.resolve(ui.input(source, { streaming })).catch(fail);
  };
  const input = (args, streaming = false) => {
    if (terminal || (streaming && fullInput)) return;
    try {
      // The question can arrive before the first program string.
      validateQuestion(args?.question);
      if (typeof args?.program !== 'string') return;
      if (!streaming) fullInput = true;
      accept(args, streaming);
    } catch (error) { fail(error); }
  };
  const result = (value) => {
    if (terminal) return;
    try {
      if (value?.isError) mcpUi(value);
      const metadata = value?._meta?.ui;
      validateQuestion(metadata?.question);
      if (typeof metadata?.agent_program === 'string') {
        accept({ program: metadata.agent_program, question: metadata.question }, false);
      } else if (claimed) {
        // Some hosts only forward the final tool result. Hosts that also
        // deliver input must not replace it with the opening tool's defaults.
        accept({ program: source, question: metadata?.question }, false);
      } else ui.boot(mcpUi(value));
    } catch (error) { fail(error); }
    terminal = true;
  };
  const cancel = () => {
    terminal = true;
    ui.cancel();
  };
  app.ontoolinputpartial = (params) => input(params?.arguments, true);
  app.ontoolinput = (params) => input(params?.arguments, false);
  app.ontoolresult = result;
  app.ontoolcancelled = cancel;
  return { input, result, cancel };
}
