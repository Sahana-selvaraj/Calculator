# CalcPro

CalcPro is a responsive, browser-based calculator with a little extra encouragement built in. It follows the dark, spacious calculator reference and adds a playful receipt-inspired daily math challenge.

## Features

- Standard arithmetic, decimals, percentages, sign toggle, clear and delete
- Scientific mode with trigonometry, square root, logarithms, powers, constants, factorial, and degree/radian modes
- Safe expression parser (no `eval()`), with clear feedback for invalid expressions and division by zero
- Keyboard input: digits and operators, Enter to calculate, Backspace to delete, Escape to clear
- Calculation history stored in local storage; select an entry to reuse its result
- Daily brain snack with hints, a saved streak, and a friendly success moment
- Dark and light themes, copy result, optional sound effects
- Responsive layout for phones, tablets and desktops

## Run locally

Open `index.html` in a browser, or use the Live Server extension in VS Code. There are no build tools or dependencies to install.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `0–9`, `.`, `+`, `-`, `*`, `/`, `%`, `^`, parentheses | Enter an expression |
| `Enter` | Calculate |
| `Backspace` | Delete the last character |
| `Escape` | Clear |

History, theme, challenge streak, and daily completion are saved locally in the browser. No calculation data is sent to a server.

## Project files

- `index.html` — semantic calculator, challenge, and history markup
- `style.css` — visual design and responsive layout
- `script.js` — parser, calculator interactions, local persistence, and challenge behavior
