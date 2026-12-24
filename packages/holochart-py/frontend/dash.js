/**
 * The Dash component (holochart.dash.Holochart): a classic script, as Dash loads component
 * libraries, that defines `window.holochart.Holochart` with React from the page. The chart is
 * the notebook view from widget.js, imported once on first use from the same folder, and driven
 * through createModel. Props follow dcc.Graph (`figure`, `config`, `clickData`, `hoverData`,
 * `selectedData`, `relayoutData`), plus `selectedPoints` and `axisRanges`.
 */
(function () {
  'use strict';
  const React = window.React;
  // Dash serves this file as …/holochart/static/dash(.v<fingerprint>).js; widget.js is beside it.
  const here = document.currentScript ? document.currentScript.src : '';
  const moduleUrl = here.replace(/[^/]*$/, 'widget.js');
  let loading;
  const load = () =>
    (loading =
      loading ||
      import(moduleUrl).catch((error) => {
        loading = undefined; // The next chart tries again.
        throw error;
      }));

  const EVENT_PROPS = {
    click_data: 'clickData',
    hover_data: 'hoverData',
    selected_data: 'selectedData',
    relayout_data: 'relayoutData',
    axis_ranges: 'axisRanges',
  };

  /** The model's values for a set of props. */
  const modelValues = (props) => ({
    figure: props.figure || {},
    config: props.config || {},
    theme: props.theme ?? 'default',
    height: props.height ?? null,
    hover_events: props.hoverEvents !== false,
  });

  function Holochart(props) {
    const el = React.useRef(null);
    const model = React.useRef(null);
    // Callbacks can change props while widget.js is still loading: always read the latest.
    const latest = React.useRef(props);
    latest.current = props;

    React.useEffect(() => {
      let dispose;
      let cancelled = false;
      load().then(
        (module) => {
          if (cancelled || !el.current) return;
          const { createModel, indicesJSON } = module;
          model.current = createModel(
            { ...modelValues(latest.current), width: null },
            {
              onSave(keys, m) {
                const update = {};
                for (const key of keys) {
                  if (key in EVENT_PROPS) update[EVENT_PROPS[key]] = m.get(key);
                  if (key === '_selected_indices') {
                    update.selectedPoints = indicesJSON(m.get(key));
                  }
                }
                const { setProps } = latest.current;
                if (setProps && Object.keys(update).length > 0) setProps(update);
              },
            },
          );
          dispose = module.default.render({ model: model.current, el: el.current });
        },
        (error) => {
          if (!cancelled && el.current) {
            el.current.setAttribute('role', 'alert');
            el.current.textContent = `Holochart: ${error instanceof Error ? error.message : error}`;
          }
        },
      );
      return () => {
        cancelled = true;
        if (dispose) dispose();
        model.current = null;
      };
    }, []);

    for (const [prop, key] of [
      ['figure', 'figure'],
      ['config', 'config'],
      ['theme', 'theme'],
      ['height', 'height'],
      ['hoverEvents', 'hover_events'],
    ]) {
      React.useEffect(() => {
        if (model.current) model.current.update({ [key]: modelValues(props)[key] });
      }, [props[prop]]);
    }

    return React.createElement('div', {
      id: props.id,
      ref: el,
      className: props.className,
      style: props.style,
    });
  }

  window.holochart = Object.assign(window.holochart || {}, { Holochart });
})();
