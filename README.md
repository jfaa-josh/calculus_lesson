# Calculus for Kids

A small website that teaches calculus to kids. It runs on your own computer, and each tab on the page is a lesson. The three lessons are blank for now.

## What you need

- Python 3 (built and tested with Python 3.13)
- A web browser

There are no other packages to install.

## Load the website

1. Open a terminal in this folder. In VS Code, open the folder and choose **Terminal > New Terminal**.
2. Run:

   ```
   python src/server.py
   ```

3. The website opens in your browser. If it doesn't, go to <http://127.0.0.1:8000>.

Keep the terminal open while you use the website. To stop it, press **Ctrl+C** in the terminal.

Only the computer running the website can open it. Other devices can't reach it.

## Use the lessons

Click a tab to open that lesson. You can also select a tab and use the left and right arrow keys to move between lessons.

## Change the lessons

The lessons are in `frontend/index.html`. Add your content below the lesson's heading, save the file, and refresh the browser. You don't need to restart the website.

To add a lesson, copy an existing tab button and its matching `<section>`, then give both copies the next number. For Lesson 4:

```html
<button role="tab" id="tab-4" aria-controls="lesson-4" aria-selected="false" tabindex="-1">Lesson 4</button>
```

```html
<section role="tabpanel" id="lesson-4" aria-labelledby="tab-4" hidden>
  <h2>Lesson 4</h2>
</section>
```

## Fix common problems

**"Could not use port 8000"**: the website may already be running in another terminal, or another program is using that port. Stop the other copy, or choose a different port:

```
python src/server.py --port 8001
```

**"python" is not recognized**: on Windows, try `py src/server.py`. If that fails too, install Python from <https://www.python.org/downloads/>.

## What's in this folder

| Path | What it does |
|---|---|
| `src/server.py` | Runs the website |
| `frontend/index.html` | The page, tabs and lessons |
| `frontend/style.css` | Colors and layout |
| `frontend/app.js` | Switches between tabs |
