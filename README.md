# Calculus for Kids

A small website that teaches calculus to kids. It runs on your own computer.

## First time only

Install Python from <https://www.python.org/downloads/>. On Windows, if the installer shows an **Add python.exe to PATH** box, check it.

## Start the website

1. Open this folder on your computer.
2. Right-click an empty space in the folder and choose **Open in Terminal**. A window for typing commands opens.
3. Type this and press **Enter**:

   ```
   python main.py
   ```

The website opens in your browser. If it doesn't, go to <http://127.0.0.1:8000>.

Keep the terminal window open while you use the website. Close it when you're done.

## If it doesn't start

- **"Python was not found" or "python is not recognized"**: type `py main.py` instead. If that fails too, install Python again using the step above.
- **"Could not use port 8000"**: the website may already be running, so try <http://127.0.0.1:8000> in your browser. If it isn't there, type `python main.py --port 8001`.
