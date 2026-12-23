# ShineCars

Website for ShineCars, car detailing studio in CR Park, New Delhi, and Kafe ShineCars.

Live: https://meemansak.github.io/shinecars/ (GitHub Pages, published from `main`)

Plain HTML, CSS and JavaScript. There is no build step: edit, push to `main`, done.

| What | Where |
| --- | --- |
| Page and all copy | `index.html` |
| Styles | `assets/css/style.css` |
| Animations, finish studio, booking wizard | `assets/js/main.js` |
| Customer reviews | `assets/js/reviews.js` (one line per review, 4.5 stars and up are shown) |
| Rendered car, macros, interiors | `assets/render/` |
| Hero orbit frames | `assets/render/spin/` (`d` desktop, `m` phone, 96 frames) |
| Optional booking backend (needs PHP hosting) | `api/book.php` |

## Bookings

On GitHub Pages the wizard opens WhatsApp with the booking filled in. On PHP hosting it also posts to `api/book.php`.

## Phone and WhatsApp numbers

`98119 24347` appears in `index.html`, and as `WA_NUMBER` in `assets/js/main.js`.

## 3D

Every car image is path traced in Blender Cycles. Car model: "Car Concept" by Unity Fan / Khronos Group, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), modified (logos removed, new grille, plates, finishes and lighting). The licence requires this credit: it lives in `credits.html`, linked from the footer. Home and office pictures are renders too.
