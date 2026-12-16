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
  const load = () => (loading = loading || import(moduleUrl));

  const EVENT_PROPS = {
    click_data: 'clickData',
    hover_data: 'hoverData',
    selected_data: 'selectedData',
    relayout_data: 'relayoutData',
    axis_ranges: 'axisRanges',
  };

  function Holochart(props) {
    const el = React.useRef(null);
    const model = React.useRef(null);
    const setProps = React.useRef(props.setProps);
    setProps.current = props.setProps;

    React.useEffect(() => {
      let dispose;
      let cancelled = false;
      load().then((module) => {
        if (cancelled || !el.current) return;
        const { createModel, indicesJSON } = module;
        model.current = createModel(
          {
            figure: props.figure || {},
            config: props.config || {},
            theme: props.theme ?? 'default',
            width: null,
            height: props.height == null ? null : props.height,
            hover_events: props.hoverEvents !== false,
          },
          {
            onSave(keys, m) {
              const update = {};
              for (const key of keys) {
                if (key in EVENT_PROPS) update[EVENT_PROPS[key]] = m.get(key);
                if (key === '_selected_indices') {
                  update.selectedPoints = indicesJSON(m.get(key));
                }
              }
              if (setProps.current && Object.keys(update).length > 0) setProps.current(update);
            },
          },
        );
        dispose = module.default.render({ model: model.current, el: el.current });
      });
      return () => {
        cancelled = true;
        if (dispose) dispose();
        model.current = null;
      };
    }, []);

    React.useEffect(() => {
      if (model.current) model.current.update({ figure: props.figure || {} });
    }, [props.figure]);
    React.useEffect(() => {
      if (model.current) model.current.update({ config: props.config || {} });
    }, [props.config]);
    React.useEffect(() => {
      if (model.current) model.current.update({ theme: props.theme ?? 'default' });
    }, [props.theme]);
    React.useEffect(() => {
      if (model.current) model.current.update({ hover_events: props.hoverEvents !== false });
    }, [props.hoverEvents]);

    return React.createElement('div', {
      id: props.id,
      ref: el,
      className: props.className,
      style: props.style,
    });
  }

  window.holochart = Object.assign(window.holochart || {}, { Holochart });
})();
