<div align="center">
  <img src="public/favicon.svg" width="72" height="72" alt="XavierLabs logo">
  <h1>XavierLabs IDE</h1>
  <p>An electronics lab in your browser. Build a circuit on a breadboard, write Arduino code and watch it run.</p>
  <p><a href="https://venstqs.github.io/Embedded-Studio-AI-/"><strong>Open the lab</strong></a></p>
</div>

[![A weather station being wired, coded and run in the lab, then the oscilloscope, the debugger, the 3D view and the PCB export](docs/showcase.webp)](https://venstqs.github.io/Embedded-Studio-AI-/)

## Why I made it

I kept getting bottlenecked by Tinkercad, so I started building my own. Tinkercad is what inspired this, and it's still a great place to start. This one also has an ESP32 and a 3D view of your circuit while it runs.

It's free, and you don't need an account.

## What you can do

- **Build** on a breadboard with an Arduino Uno or an ESP32 and 25 parts, from LEDs and resistors to a 555 timer, a servo, an LCD and a NeoPixel strip.
- **Code** in Arduino C++ with autocomplete and live error checks. The pin check tells you when the code and the wiring disagree.
- **Run** it. The simulator works out real voltages and currents, so an LED glows by its current and the circuit warns you before a part would burn out.
- **Measure** with a multimeter, an oscilloscope, voltage probes and a logic analyzer.
- **Debug** with breakpoints and stepping, and see the call stack and every variable and pin while the sketch runs.
- **See it three ways:** on the breadboard, as a schematic, and as a 3D model of the build.
- **Learn** from 18 starter circuits, 7 challenges, a fault-hunting game and a 3D explorer for every part. Calculators cover LED resistors, voltage dividers, the 555 timer and Ohm's law.
- **Share and export** share links, lesson links, project files, PNG and SVG drawings, a SPICE netlist, a parts list and a PCB layout as Gerber files.

| Measure | Debug | See it in 3D |
|---|---|---|
| ![An oscilloscope on the breadboard showing a PWM signal](docs/measure.jpg) | ![The code paused on a breakpoint](docs/debug.jpg) | ![The rainbow strip circuit running in 3D](docs/3d.jpg) |

Everything runs in the browser, with nothing to install. Projects save in your browser, and an optional account syncs them across computers.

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

## Accounts and cloud save (optional)

With an account, projects save to the cloud and open on any computer. Without one, they save to the browser. Accounts run on [Supabase](https://supabase.com) (free tier) and stay switched off until you connect a project:

1. Create a Supabase project.
2. In the SQL Editor, run [`supabase/schema.sql`](supabase/schema.sql). It creates the `projects` table and the rules that keep each person's projects private.
3. In Authentication, then URL Configuration, set the Site URL to `https://venstqs.github.io/Embedded-Studio-AI-/` and add `http://localhost:5173/Embedded-Studio-AI-/` to the redirect URLs.
4. Copy the project URL and the anon (public) key from Project Settings, then API, into [`src/cloud.config.ts`](src/cloud.config.ts). The anon key is meant to be public.
5. For "Continue with Google", turn on the Google provider in Authentication, then Providers. Email sign-up works without it.

## Still rough

- The PCB export is a single-layer draft. Traces cross on most circuits, so check the files in KiCad before you order a board.

Found a bug, or want a part added? [Open an issue](https://github.com/venstqs/Embedded-Studio-AI-/issues).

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
