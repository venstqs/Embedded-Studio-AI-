<div align="center">
  <img src="public/favicon.svg" width="72" height="72" alt="XavierLabs logo">
  <h1>XavierLabs IDE</h1>
  <p>An electronics lab in your browser. Build a circuit on a breadboard, write Arduino code and watch it run.</p>
  <p><a href="https://venstqs.github.io/Embedded-Studio-AI-/"><strong>Open the lab</strong></a></p>
</div>

![An Arduino and a breadboard with a lit rainbow LED strip, in the XavierLabs IDE 3D view](public/og.png)

## What you can do

- **Build** on a breadboard with an Arduino Uno or an ESP32 and 25 parts, from LEDs and resistors to a 555 timer, a servo, an LCD and a NeoPixel strip.
- **Code** in Arduino C++ with autocomplete and live error checks. The pin check tells you when the code and the wiring disagree.
- **Run** it. The simulator works out real voltages and currents, so an LED glows by its current and the circuit warns you before a part would burn out.
- **Measure** with a multimeter, an oscilloscope, voltage probes and a logic analyzer.
- **Debug** with breakpoints and stepping, and see the call stack and every variable and pin while the sketch runs.
- **See it three ways:** on the breadboard, as a schematic, and as a 3D model of the build.
- **Learn** from 18 starter circuits, 7 challenges, a fault-hunting game and a 3D explorer for every part. Calculators cover LED resistors, voltage dividers, the 555 timer and Ohm's law.
- **Share and export** share links, lesson links, project files, PNG and SVG drawings, a SPICE netlist, a parts list and a PCB layout as Gerber files.

Everything runs in the browser. There is no account and no server: your projects are saved in your browser.

## Parts

| Group | Parts |
|---|---|
| Boards | Arduino Uno, ESP32 DevKit, breadboard, 9 V battery |
| Basics | LED, resistor, capacitor, diode, NPN transistor |
| Chips | 555 timer, custom chip |
| Inputs | Push button, slide switch, potentiometer |
| Outputs | RGB LED, NeoPixel strip, 7-segment display, piezo buzzer, DC motor, servo motor, LCD 16×2, relay module |
| Sensors | Light sensor, distance sensor, DHT11 |
| Instruments | Multimeter, oscilloscope |

## Tutor (optional)

The Tutor tab answers questions about your circuit and your code. It uses your own Google Gemini or Groq API key, which stays in your browser.

## Run it locally

```bash
git clone https://github.com/venstqs/Embedded-Studio-AI-.git
cd Embedded-Studio-AI-
npm install
npm run dev
```

Then open http://localhost:5173/Embedded-Studio-AI-/.

`npm run build` type-checks and builds the site into `dist/`. Pushing to `main` deploys it to GitHub Pages through `.github/workflows/deploy.yml`.

## Built with

React 19, TypeScript, Vite, Tailwind CSS and three.js.

---

Made by Adrian Xavier Moral · [XavierLabs](https://github.com/venstqs)
