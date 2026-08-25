# Rup_dev

**Rup_dev** is a browser-based digital logic circuit simulator for building, exploring, and exporting combinational, sequential, and transistor-level circuits.

It provides a visual canvas editor, live signal propagation, editable component properties, pre-built examples, and a four-state logic model with `0`, `1`, `X` (undefined/conflict), and `Z` (high impedance).

## Highlights

- Drag-and-drop circuit editor with snap-to-grid placement
- Wire components, tie input pins, create junctions, pan, zoom, and fit the circuit to view
- Real-time simulation with Run, Pause, and single-step clock controls
- Signal visualization for HIGH, LOW, undefined, and high-impedance states
- Combinational components: AND, OR, NOT, NAND, NOR, XOR, XNOR, buffers, adders, subtractors, encoders, decoders, multiplexers, and demultiplexers
- Sequential components: SR, D, JK, and T flip-flops, latches, registers, shift registers, counters, and RAM/ROM components
- Transistor-level components: NPN, PNP, NMOS, PMOS, resistors, pull devices, and TTL/CMOS circuits
- Built-in truth tables and Boolean expressions for supported combinational components
- Undo and redo history, component duplication, rotation, and property editing
- Save and load circuits as JSON
- Export circuits as PNG or SVG
- No frameworks, package manager, or build step required

## Quick Start

### Option 1: Open locally

Open [`landing.html`](landing.html) in a modern browser and select **Launch Simulator**.

You can also open [`index.html`](index.html) directly to start in the simulator.

### Option 2: Run a local web server

Serving the files locally is useful when testing browser security behavior or sharing the project on a local network.

```bash
python -m http.server 8000
```

Then open [http://localhost:8000/landing.html](http://localhost:8000/landing.html).

## Using the Simulator

1. Drag a component from the **Components** panel onto the canvas, or select a component and click the canvas.
2. Drag an output pin to an input pin to create a wire.
3. Click an **Input** or **Clock** component to change its value.
4. Select **Run** to advance clocks continuously, or **Step** to advance them once.
5. Select a component to inspect its live values and available properties.
6. Use the toolbar to load examples, save or load JSON, export an image, and manage history.

### Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+Z` | Undo |
| `Ctrl+Y` | Redo |
| `Ctrl+S` | Save circuit as JSON |
| `Ctrl+O` | Load circuit JSON |
| `Ctrl+C` | Copy selection |
| `Ctrl+V` | Paste selection |
| `Delete` | Delete selection |
| `R` | Rotate selection |
| `Space` + drag | Pan the canvas |
| Mouse wheel | Zoom |

## Project Structure

```text
Rup_dev/
|-- landing.html       # Project introduction and entry screen
|-- index.html         # Simulator interface
+-- css/
|   `-- style.css      # Application and landing-page styles
`-- js/
    |-- defs.js        # Component definitions and logic functions
    |-- engine.js      # Net solving and simulation engine
    |-- render.js      # Canvas rendering
    |-- editor.js      # Selection, placement, wiring, pan, and zoom
    |-- history.js     # Undo/redo state history
    |-- export.js      # JSON save/load and PNG/SVG export
    |-- examples.js    # Built-in example circuits
    |-- landing.js     # Landing-page animation and navigation
    `-- main.js        # Application startup and UI controls
```

## Simulation Model

The simulator evaluates connected pins as shared nets. Digital components propagate logic values through the net graph, while sequential components retain state and update on clock edges. Transistor and TTL components use a three-state net solver with strong and weak driver resolution.

Logic levels are displayed as:

- **Green**: HIGH (`1`)
- **Gray**: LOW (`0`)
- **Orange**: undefined or conflicting (`X`)
- **Floating**: high impedance (`Z`)

## Contributing

1. Fork the repository.
2. Create a feature branch.
3. Make focused changes and test them by opening the simulator in a modern browser.
4. Submit a pull request describing the behavior changed and how it was tested.

Because the project is intentionally dependency-free, keep new functionality compatible with the existing plain HTML, CSS, and JavaScript structure unless there is a strong reason to introduce a dependency.

## Authors

- Rupesh Adhikari
- Krischal Pathak

Developed by [Pixnpatch](https://www.instagram.com/pixnpatch_/).