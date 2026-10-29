# Route Resilience

## Tagline

Satellite-Powered Urban Mobility Intelligence for Resilient Smart Cities

## Overview

Route Resilience is an AI-powered geospatial analytics platform designed to extract road networks from satellite imagery, build graph-based transportation networks, identify critical infrastructure bottlenecks, and simulate disaster scenarios to assess urban resilience.

The platform aligns with ISRO's National Natural Resources Management System (NNRMS) vision and supports Smart Cities, urban planners, transportation authorities, and disaster management agencies.

---

## Problem Statement

Urban mobility and infrastructure resilience are critical challenges for rapidly growing cities and disaster management authorities. Road networks often face vulnerability due to natural disasters, traffic bottlenecks, and unmapped infrastructure or occlusions in satellite imagery. Without intelligent analytics, understanding these critical failure points and maintaining urban mobility becomes difficult and inefficient, disrupting daily life and emergency responses.

---

## Solution

Route Resilience addresses these challenges by offering an end-to-end intelligence suite:

* **Road Extraction using Deep Learning:** Employs advanced segmentation models to extract accurate road networks from high-resolution satellite imagery.
* **Graph-Based Network Construction:** Translates physical roads into mathematical graphs (nodes and edges) for advanced topology analysis.
* **Critical Node Detection:** Identifies the most critical intersections and road segments that act as single points of failure.
* **Betweenness Centrality Analysis:** Calculates centrality metrics to find the most heavily relied-upon routes in a given network.
* **Disaster Impact Simulation:** Simulates infrastructure failures (like floods or earthquakes) and models cascading disruptions.
* **Route Resilience Scoring:** Quantifies network robustness dynamically, providing an overall resilience score for the urban area.

---

## Key Features

### Dashboard Overview
* **KPI Monitoring:** Real-time visibility into overall network health and resilience metrics.
* **Interactive GIS Maps:** Highly detailed and interactive mapping powered by state-of-the-art GIS libraries.
* **Resilience Analytics:** In-depth metrics on network reliability and component criticality.

### Road Extraction
* **Satellite Image Processing:** Ingest and process high-resolution satellite data.
* **Segmentation Models:** State-of-the-art AI models specifically tuned for aerial imagery.
* **IoU and Dice Metrics:** Quantitative evaluation of road extraction accuracy.

### Network Graph Analysis
* **Graph Construction:** Converts geospatial polylines into a unified graph topology.
* **Connected Components:** Identifies isolated network clusters and sub-graphs.
* **Network Statistics:** Comprehensive insights into network degree, density, and shortest paths.

### Criticality Analysis
* **Gatekeeper Node Identification:** Locates key nodes controlling major traffic flows.
* **Risk Heatmaps:** Visually highlights areas of high vulnerability.
* **Centrality Ranking:** Prioritizes infrastructure for maintenance and reinforcement based on usage centrality.

### Disaster Simulation
* **Infrastructure Failure Simulation:** Users can trigger localized failures to observe immediate impact.
* **Dynamic Rerouting:** Automatically recalculates optimal paths after simulated disruptions.
* **Resilience Recalculation:** Updates the city's resilience score post-disaster.

### Reports
* **PDF Export:** Generate professional, formatted analytical reports.
* **GeoJSON Export:** Export spatial data for use in other GIS applications (e.g., QGIS, ArcGIS).
* **Network Statistics Download:** Direct data downloads for external analysis.

---

## System Architecture

```mermaid
graph TD
    A[Satellite Imagery] --> B[Deep Learning Segmentation]
    B --> C[Road Extraction]
    C --> D[Graph-Based Construction]
    D --> E[Critical Node Detection]
    D --> F[Betweenness Centrality]
    E --> G[Disaster Simulation]
    F --> G
    G --> H[Route Resilience Scoring]
    H --> I[Interactive Dashboard]
    I --> J[Reports & Exports]
```

---

## Tech Stack

**Frontend:**
* Next.js
* React
* TypeScript
* Tailwind CSS
* Framer Motion

**GIS:**
* Leaflet / Mapbox

**Analytics:**
* NetworkX
* Graph Algorithms

**Visualization:**
* Recharts
* React Flow

**Deployment:**
* Vercel

---


---

## Innovation

Route Resilience stands out by bridging the gap between raw satellite imagery and actionable disaster-preparedness intelligence. While traditional mapping systems show *what* is there, Route Resilience reveals *how* it functions under stress. By actively simulating disaster scenarios and integrating complex graph topology metrics natively into a real-time responsive dashboard, it provides unprecedented strategic foresight for urban resilience planning.


## Future Scope

* **Real-time traffic integration:** Overlaying live traffic feeds to dynamically adjust node weights.
* **ISRO Bhuvan integration:** Direct data pipelines from India's Bhuvan geoportal.
* **Multi-city scaling:** Cloud-native architecture to support nationwide urban analysis concurrently.
* **AI-powered predictive resilience:** Machine learning models forecasting infrastructural degradation before failures occur.

---

## Team

* **Route Resilience Hackathon Team** - Developers, AI Architects & Innovators

---

## Installation

Ensure you have Node.js (v18+) and Python (v3.9+) installed on your machine.

1. **Clone the repository:**
   ```bash
   git clone https://github.com/HackIndiaXYZ/ai-agents-hackathon-2026-kryptonite.git
   cd ai-agents-hackathon-2026-kryptonite
   ```

2. **Frontend Setup:**
   ```bash
   cd frontend
   npm install
   ```

3. **Backend Setup:**
   ```bash
   cd ../backend
   python -m venv .venv
   source .venv/bin/activate  # On Windows: .venv\Scripts\activate
   pip install -r requirements.txt
   ```

---

## Run Locally

Start the backend:
```bash
cd backend
python server.py
```

Start the frontend:
```bash
cd frontend
npm run dev
```

---

## Build

To create a production build for the frontend:
```bash
cd frontend
npm run build
```

---

## License

MIT License

---

## Acknowledgements

* **ISRO**
* **NNRMS**
* **Smart Cities Mission**
* **HackIndia 2026**
