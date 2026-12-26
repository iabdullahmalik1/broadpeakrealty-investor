# Broad Peak Realty, private website

A separate website that opens with a code of six letters. It is not linked from the public website and asks search engines to leave it out.

- Pages: `index`, `building`, `plans`, `inventory`, `investment`, `location`, `video`, `documents`, `walk`, `look`. Every page has its own address and asks for the code once on each device.
- The content and the documents are in `docs/*.bin`, locked with AES-256. The code, the figures and the scripts that lock them are kept outside this repository. Never commit them.
- `v.css` and `v.js` belong to this website. `s.css`, `s.js`, `js/` and the picture folders are the same as in `broad-peak-realty`.
- `window.BPCFG` in `walk.html` switches parts of the 3D building: `drive:false` hides the drive button and the car controls, and the driving itself stays in the code. `drive:true` shows them again.

## Address

GitHub Pages serves `main` from the root. For an address of its own, add a CNAME record in the domain settings that points to `iabdullahmalik1.github.io`, then write the address under Settings, Pages, Custom domain. All links are relative, so nothing else changes.
