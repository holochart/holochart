import streamlit as st
from figure import FIGURE, clicked, selected
from holochart.streamlit import st_holochart

event = st_holochart(FIGURE, height=400, key="chart") or {}
st.text(clicked(event.get("click_data")))
st.text(selected(event.get("selected_points")))
