# LoanVest — Home Loan vs Investment Analyzer

A web application that helps Indian homeowners decide whether to **prepay their home loan** or **invest surplus funds in mutual funds**.

## Features

- **Login system** with local authentication (default: admin / admin123)
- **Dashboard** with 5 stat cards and recent calculations grid
- **User Management** — add, edit, delete users with roles
- **4-Tab Calculator** — Inputs → Results → Charts → Scenarios
- **India-specific tax rules** — Sec 80C, Sec 24b, LTCG at 12.5%
- **Collapsible sidebar** navigation
- **Persistent storage** via localStorage

## Quick Start

```bash
npm install
npm run dev
```

Open http://localhost:5173

## Deploy to Vercel

```bash
npm i -g vercel
vercel
```

## Deploy to Netlify

```bash
npm run build
# Upload the `dist` folder to Netlify
```

Or connect your GitHub repo for auto-deploy.

## Tech Stack

- React 18 + Vite
- Recharts (charts)
- Lucide React (icons)
- LocalStorage (persistence)
