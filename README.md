# Todo Lists

Simple todo list app. Data persists in the browser via `localStorage`.

## Run

Open `index.html` in a browser.

## Deploy

Hosted on Cloudflare Pages at https://todo-app-4cn.pages.dev/

Redeploy with:

```bash
mkdir -p dist
cp index.html style.css app.js favicon.svg dist/
wrangler pages deploy dist --project-name todo-app
```

## Features

- Add, complete, edit (double-click), delete tasks
- Multiple lists: create, switch, rename (double-click tab), delete
- Drag the three-line handle to reorder
- Filter: all / active / done
- Clear completed
- Delete all
- Persists across refresh
- Syncs across open tabs
