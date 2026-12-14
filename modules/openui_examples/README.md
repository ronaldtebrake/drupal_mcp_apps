# OpenUI component examples

This optional module supplies three ordinary Drupal SDCs: a panel with a named
slot, plain text, and a metric with a local highlight button. It creates no
entities and imports no content. Values are labelled illustrative data.

To inspect and edit the examples in Drupal:

```sh
vendor/bin/drush en openui_examples openui_playground -y
```

Grant **Use the OpenUI renderer** to your authenticated account and open
`/admin/content/openui/playground`. The default composition uses this module's
original Twig, CSS and JavaScript. **Replay example stream** feeds recorded
OpenUI source through the native renderer; it does not call an LLM. The metric's
Highlight button demonstrates the component's own JavaScript.

A sample composition is:

```text
root = Page([
  DrupalComponent("openui_examples:panel", {"title":"Workshop overview","tone":"accent"}, {"content":[
    DrupalComponent("openui_examples:text", {"text":"Illustrative workshop data."}, {}),
    DrupalComponent("openui_examples:metric", {"label":"Participants","value":"24","note":"Example data"}, {})
  ]})
])
```

For live generation, use the [CLI example](../../examples/openui-cli/README.md)
or enable the optional MCP adapter and use a host that forwards partial tool
inputs. A suitable prompt is:

> Use the openui_examples component catalog to compose a panel titled Workshop
> overview, with a text introduction and two metrics: Participants 24 and
> Sessions 8. Label the values as example data.

MCP hosts must preload the app and forward the growing `program` argument
through `ui/notifications/tool-input-partial` to show live streaming. Hosts
that send only the final result render the completed composition.
