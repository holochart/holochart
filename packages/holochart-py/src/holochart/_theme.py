"""The default theme preference for new Python charts."""

_preference = "default"


def theme_preference(theme: str | None = None) -> str:
    if theme is None:
        return _preference
    if not isinstance(theme, str) or not theme.strip():
        raise ValueError("theme must be auto, default, light, dark, or a template name")
    return theme.strip()


def set_theme(theme: str = "default") -> None:
    """Set the default for new charts. Explicit per-chart themes take precedence.

    Use "auto" to follow the host even for Plotly figures, or "default" to follow for
    figures without a template and keep a Plotly figure's own look.
    """
    global _preference
    _preference = theme_preference(theme)
