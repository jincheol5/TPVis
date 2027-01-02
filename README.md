
<h1 align="center">TPVis</h1>

<p align="center">
  <strong>
    A Temporal Graph & Path Visualization System for Dynamic Network Analysis
  </strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Version-2.0-blue">
  <img src="https://img.shields.io/badge/Python-3776AB?logo=python&logoColor=white">
  <img src="https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white">
  <img src="https://img.shields.io/badge/MongoDB-47A248?logo=mongodb&logoColor=white">
  <img src="https://img.shields.io/badge/D3.js-F9A03C?logo=d3&logoColor=white">
  <img src="https://img.shields.io/badge/License-Apache--2.0-yellow">
</p>


## 1. Overview
<p align="center">
  <img src="./assets/overview.png" width="1000" alt="overview">
</p>

TPVis is an interactive visualization system designed to support the analysis of temporal graphs and temporal paths in dynamic networks. It enables users to explore how network structures evolve over time and how information propagates through time-ordered interactions between nodes.

TPVis provides two temporal graph visualization methods (`Animation`, and `Timeline`) and three temporal path visualization methods (`Sequence`, `Tree`, and `Sequence`). It supports both Foremost Path and Shortest Path analysis, allowing users to investigate information diffusion from different temporal and structural perspectives.

Through interactive features such as time range selection, temporal aggregation, path filtering, and backward exploration, TPVis facilitates an intuitive understanding of complex temporal relationships and information diffusion patterns in dynamic networks.



## 2. Visualization Methods
### 2-1. Temporal Graph Visualization 
#### Animation
<p align="center">
  <img src="./assets/animation.png" width="1000" alt="animation">
</p>


#### Timeline
<p align="center">
  <img src="./assets/timeline.png" width="1000" alt="timeline">
</p>

### 2-2. Temporal Path Visualization
#### Sequence
<p align="center">
  <img src="./assets/sequence.png" width="1000" alt="sequence">
</p>

#### Tree
<p align="center">
  <img src="./assets/tree.png" width="1000" alt="tree">
</p>

#### Static
<p align="center">
  <img src="./assets/static.png" width="1000" alt="static">
</p>

## 3. Getting Started
Step 1. Download:
```bash
git clone https://github.com/jincheol5/TPVis.git
```

Step 2. Start the UI & API Server:
```bash
uvicorn api.main:app --reload
```
> UI: `http://127.0.0.1:8000/`
>
> API Document: `http://127.0.0.1:8000/docs`


Step 3. Connect DB (MongoDB)

Step 4. Upload Dataset & Visualize  


## 4. Paper Publication
Jincheol Oh, Haifa Gaza, Eunsol Gang, Jaewook Byun, "TPVis: A Temporal Path Visualization System for Intuitive Understanding of Information Diffusion Inside Temporal Networks." IEEE Access (2025) [Paper](https://doi.org/10.1109/ACCESS.2025.3586044).
