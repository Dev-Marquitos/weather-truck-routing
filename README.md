# Weather-Aware Truck Routing

A React + Django app that compares three truck routes and recommends the safest one for the weather, the load weight and the travel time.

**Live app:** https://weather-truck-routing-taupe.vercel.app

![The app comparing three routes from Cheyenne to Salt Lake City](docs/screenshot.jpg)

## What it does

1. You choose the origin, the destination, the departure time and the load weight.
2. It finds **three different routes** and puts a checkpoint every **10, 25 or 50 miles**.
3. It reads the forecast of each checkpoint **for the time when the truck arrives there**.
4. It applies the risk table and the load rules to each checkpoint.
5. It recommends one route, in the order of the assignment: fewest Severe miles, fewest High miles, lowest average risk, shortest time. It also explains the reason and how much time the safer road costs.
6. The map shows the routes, the checkpoints with their ETA and risk, and a **heat map of the corridor** with a slider from 0 to 48 hours.

## Run it

You need Python 3.10+ and Node 22+. There are no API keys and no database.

```bash
# The API, on http://127.0.0.1:8000
cd backend
python -m venv .venv
source .venv/bin/activate    # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
python manage.py runserver
```

```bash
# The web app, on http://localhost:5173 (in a second terminal)
cd frontend
npm install
npm run dev
```

To run the tests, use `pytest` in `backend` and `npm test` in `frontend`. They do not need the network.

## How it works

```mermaid
flowchart LR
  A[Trip] --> B["Three routes<br/>(OSRM)"]
  B --> C["Checkpoints<br/>with ETA"]
  C --> D["Forecast at each ETA<br/>(Open-Meteo)"]
  D --> E["Risk table<br/>and load rules"]
  E --> F[Recommendation]
  D --> G[Heat map]
```

| Step | Where to read it |
| --- | --- |
| Find three routes | [`alternatives.py`](backend/trips/services/alternatives.py), [`osrm.py`](backend/trips/services/osrm.py) |
| Place the checkpoints | [`checkpoints.py`](backend/trips/services/checkpoints.py) |
| Read the forecast at the ETA | [`weather.py`](backend/trips/services/weather.py) |
| Risk table and load rules | [`risk.py`](backend/trips/services/risk.py) |
| Choose and explain | [`recommend.py`](backend/trips/services/recommend.py) |
| Join everything | [`planner.py`](backend/trips/services/planner.py) |
| Paint the heat map | [`heatmap.ts`](frontend/src/lib/heatmap.ts), [`mixer.ts`](frontend/src/lib/mixer.ts) |

**Three routes.** OSRM returns only one or two routes for most trips. When one is missing, the API looks for a road to the left and to the right of the trip, and asks for a route through it. Then it keeps the options that really use different roads.

**Weather at the arrival time.** OSRM gives the driving time of every piece of road, so each checkpoint has its own ETA. The wind is interpolated between two hours. Rain and snow come as the total of one hour, so the app takes the hour that contains the ETA.

**A smooth heat map.** The browser receives the risk of every place for the 49 hours in one answer (about 20 KB for Chicago → Denver), so the slider never waits for the network. The slow work, to find which forecasts are near each pixel, happens once per trip. After that, each frame only mixes numbers and paints a canvas. It runs at 75 fps, the limit of my monitor, on a GeForce GT 710.

## Decisions

The assignment leaves some cases open. This is what I chose:

| Case | Decision |
| --- | --- |
| A value is in two columns, like 0.25 in/h of rain | It takes the higher risk. |
| Exactly 1.00 in/h of rain or 3.0 in/h of snow | Severe, because No Travel is for *more than* that. |
| Wind or gusts | The table says wind, so the wind decides. The gusts appear when you point at a checkpoint. |
| Risk of a checkpoint | The worst of wind, rain and snow. |
| Miles of a checkpoint | The road around it, half way to the next ones. All together they are the length of the route. |
| Average risk | From 0 (Low) to 4 (No Travel), weighted by miles. |
| No Travel miles | They count before the Severe miles. If every route has some, the app says "Do not leave at this time". |
| A small difference in the average | The order is strict, so it can win over a faster route. The app shows the extra time and marks the fastest route, so the driver can decide. |
| Time zones | The departure is in the local time of the origin, and each ETA in the local time of its checkpoint. |

## Limits

- The free OSRM servers have only a car profile. They do not know low bridges or weight limits, and a real truck is slower. The ETAs do not include stops or rest hours.
- The free servers accept one route request per second, so the first search of a trip takes some seconds: 5 for Chicago → Denver and 12 from coast to coast. Then the routes stay in memory, and another departure time or load takes about one second.
- Very long trips with many checkpoints share some forecasts between close places, to stay under the free limit of Open-Meteo.
- The forecast reaches 14 days, and a trip can have from 2 to 3,000 miles.

With more time, I would use a routing engine with truck profiles, add the rest hours to the ETA, and suggest the best departure time.

## Deploy

[`vercel.json`](vercel.json) describes one Vercel project with two services on the same domain: the static React app, and the Django API under `/api`. Import the repository in Vercel and deploy. It does not need environment variables. This is how the [live app](https://weather-truck-routing-taupe.vercel.app) runs.

## Credits

Routes: [OSRM](https://project-osrm.org) and [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors. Weather: [Open-Meteo](https://open-meteo.com) (CC BY 4.0). Map: [OpenFreeMap](https://openfreemap.org) and [OpenMapTiles](https://openmaptiles.org). Cities: [GeoNames](https://www.geonames.org) (CC BY 4.0). Addresses: [US Census Geocoder](https://geocoding.geo.census.gov).

I built this project with the help of Claude Code.
