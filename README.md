# G0743: Isotope Sextant

A 2D atmospheric horror game built with HTML5 Canvas, CSS3, and vanilla JavaScript. No external game engines or paid libraries.

## Phase 1 — Foundation

The first phase establishes the game foundation:

- Polished sci-fi horror title screen with the title **"G0743: ISOTOPE SEXTANT"**
- Dark cyclotron containment chamber with glowing rings, scientific machinery, particle effects, and fog-like lighting
- Functional **Start Game** button
- Responsive Canvas with a stable `requestAnimationFrame` loop
- Modular code structure ready for future mechanics:
  - Sextant alignment
  - Moving shoals
  - Safe sea lanes
  - Dual batteries
  - High-speed dashes
  - Decaying particle trails
  - Two playable levels
- Controls/instructions placeholder area
- Responsive layout for desktop and smaller screens
- Window resize handling and browser error handling

## How to Run

1. Open the project folder in **VS Code**.
2. Install the **Live Server** extension (Ritwick Dey) if not already installed.
3. Right-click `index.html` and select **"Open with Live Server"**.
4. The game opens in your default browser. Click **START GAME** to begin.

## Project Structure

```
Isotope-Sextant-G0743/
├── index.html          # Main HTML entry point
├── css/
│   └── style.css       # Styles and atmospheric visuals
├── js/
│   └── main.js         # Canvas, animation loop, particles, rings
├── README.md           # This file
└── .gitignore          # Git ignore rules
```

## Browser Support

Runs in any modern browser that supports HTML5 Canvas and ES6 JavaScript.

## License

MIT