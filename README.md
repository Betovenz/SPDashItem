# SPDashItem

Local web dashboard and channel manager for Shopee Affiliate conversion reports.

## Features

- **Conversion Dashboard:** Visualizes Shopee Affiliate item performance and conversion metrics.
- **Channel Management:** Dedicated interface (`channels.html`, `dashboard.html`) for organizing affiliate channels and tracking links.
- **MongoDB Backend:** Express server backed by MongoDB for storing and querying report data.

## Tech Stack

- **Runtime:** Node.js (ES Modules)
- **Framework:** Express
- **Database:** MongoDB
- **Frontend:** HTML, CSS, Vanilla JavaScript

## Getting Started

1. Install dependencies:

```bash
npm install
```

2. Configure environment variables in `.env` (see `render.yaml` or `server/index.js` for required keys such as `MONGODB_URI` and `PORT`).

3. Start the server:

```bash
npm start
```
