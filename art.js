// Small editable vector covers, drawn in a 360 × 154 coordinate system.
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
const box = (x, y, w, h, r, fill = "white", extra = "") =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${extra}/>`;
const dot = (x, y, r, c = "white") => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const path = (d, c = "white", s = 0) =>
  `<path d="${d}" fill="${s ? "none" : c}" stroke="${
    s ? c : "none"
  }" stroke-width="${s}" stroke-linecap="round" stroke-linejoin="round"/>`;
const turn = (a, x, y, s) => `<g transform="translate(${x} ${y}) rotate(${a})">${s}</g>`;
const colors = [
  ["e5dcff", "8e65ff", "5125d6"],
  ["ffdfcf", "ff926a", "f04a34"],
  ["c9edff", "49afff", "2153de"],
  ["cdf5e3", "27ccb0", "007668"],
  ["ffdcea", "fb75b0", "cb206c"],
  ["ffedbd", "ffb52c", "ed6919"],
];
export function art(i) {
  const [bg, l, d] = colors[i % 6].map((c) => "#" + c),
    g = "url(#ink" + i + ")",
    white = "#ffffff",
    night = "#24233b";
  const sparkle = (x, y, r) =>
    turn(0, x, y, path(`M0 -${r} Q2 -2 ${r} 0 Q2 2 0 ${r} Q-2 2 -${r} 0 Q-2 -2 0 -${r}`, white));
  const wave = repeat(27, (j) => {
    let h = 8 + Math.abs(Math.sin(j * 0.8)) * 42 * Math.sin((j / 26) * Math.PI);
    return box(j * 5 - 67, -h / 2, 3.4, h, 2);
  });
  const frame = (a, x, y) =>
    turn(
      a,
      x,
      y,
      box(-52, -35, 104, 70, 10) +
        box(-46, -29, 92, 58, 6, g) +
        dot(23, -14, 8, "#fff4b5") +
        path("M-46 16 -20 -8 0 11 12 1 46 22V28H-46Z", d),
    );
  const paper =
    box(-47, -48, 94, 96, 12) +
    dot(-28, -28, 8, l) +
    box(-14, -31, 39, 6, 3, d) +
    repeat(3, (j) => box(-34, -9 + j * 12, 66 - j * 7, 5, 2.5, bg));
  const art = [
    () =>
      turn(
        -7,
        178,
        75,
        box(-79, -45, 158, 90, 13, g) +
          repeat(9, (j) => box(-68 + 16 * j, -38, 8, 5, 1.5) + box(-68 + 16 * j, 33, 8, 5, 1.5)) +
          box(-67, -26, 134, 52, 5, d) +
          path("M-9 -15 16 0 -9 15Z"),
      ) +
      turn(
        13,
        243,
        95,
        dot(0, 0, 27, white) +
          path("M-5 -4 13 11 M-5 4 13 -11", d, 3.6) +
          [-7, 7]
            .map(
              (y) => `<circle cx="-10" cy="${y}" r="5" fill="none" stroke="${d}" stroke-width="3.5"/>`,
            )
            .join(""),
      ),
    () =>
      turn(
        -10,
        175,
        78,
        box(-75, -42, 130, 88, 11, g) +
          box(-66, -32, 110, 65, 5, d) +
          dot(-36, -12, 12, "#ffda7e") +
          path("M-66 29 -30 0 -5 14 13 -1 44 21 V33H-66Z", l),
      ) +
      frame(10, 203, 78) +
      turn(10, 203, 78, dot(0, 0, 17) + path("M-4 -9 9 0 -4 9Z", d)),
    () =>
      turn(
        5,
        180,
        79,
        box(-68, -41, 136, 82, 13, g) +
          path("M-50 -20H28 M-50 -9H-2", white, 5) +
          box(-50, 6, 102, 22, 5, d) +
          path("M-41 17H-12 M-3 17H18 M27 17H41", white, 4),
      ) +
      turn(
        -10,
        228,
        49,
        box(-30, -23, 60, 46, 10) +
          `<text x="0" y="9" fill="${d}" text-anchor="middle" font-family="Arial" font-weight="800" font-size="25">CC</text>`,
      ),
    () =>
      turn(
        -9,
        180,
        78,
        dot(-15, 0, 55, night) +
          repeat(
            6,
            (j) => `<circle cx="-15" r="${26 + j * 4}" stroke="#53536c" stroke-width="1" fill="none"/>`,
          ) +
          dot(-15, 0, 18, l) +
          dot(-15, 0, 5, night) +
          path("M14 15V-25L65 -34V6H55V-14L24 -9V15Z", g) +
          dot(10, 15, 14, l) +
          dot(51, 6, 14, l),
      ),
    () =>
      turn(-6, 180, 78, box(-83, -42, 166, 84, 15, g) + wave) +
      turn(
        10,
        228,
        103,
        dot(0, 0, 23) + path("M-10 -5H10M-10 5H10", d, 3) + dot(-3, -5, 4, d) + dot(5, 5, 4, d),
      ),
    () =>
      turn(-7, 180, 77, paper) +
      turn(
        13,
        212,
        86,
        path("M-23 29 -21 13 25 -40 Q32 -47 40 -39 Q46 -34 40 -26L-7 28Z", g) +
          path("M-23 29 -21 13 -7 28Z", d) +
          path("M22 -36 37 -22", white, 4),
      ),
    () =>
      turn(
        7,
        175,
        77,
        box(-49, -48, 98, 96, 16, g) +
          path("M-31 -22H32 M-31 -10H12", white, 6) +
          dot(-22, 20, 9) +
          box(-5, 16, 33, 7, 3),
      ) + turn(-14, 212, 80, path("M-35 -5 42 -25 7 37 -3 10Z", white) + path("M-3 10 29 -15", d, 4)),
    () =>
      turn(
        -6,
        173,
        76,
        box(-57, -45, 114, 93, 13, white) +
          box(-57, -45, 114, 26, 9, g) +
          repeat(12, (j) =>
            box(-41 + (j % 4) * 23, -10 + Math.floor(j / 4) * 18, 12, 10, 3, j === 5 ? d : bg),
          ),
      ) + turn(8, 226, 94, dot(0, 0, 28, d) + path("M0 -16V0L12 7", white, 4)),
    () =>
      turn(
        -9,
        165,
        67,
        box(-51, -32, 105, 66, 16, g) +
          path("M-34 28 -36 49 -10 28", d) +
          repeat(3, (j) => dot(j * 18 - 18, 0, 5)),
      ) +
      turn(
        8,
        218,
        97,
        box(-35, -23, 70, 46, 12) + path("M17 20 23 34 1 20") + path("M-18 -5H17M-18 6H6", d, 4),
      ),
    () =>
      turn(
        -6,
        180,
        78,
        box(-63, -43, 126, 86, 12) +
          repeat(5, (j) =>
            box(-48 + 20 * j, 27 - [20, 32, 24, 48, 57][j], 14, [20, 32, 24, 48, 57][j], 4, g),
          ) +
          path("M-48 -9 -25 -24 -3 -17 43 -49M24 -48 43 -49 39 -31", d, 5),
      ),
    () =>
      turn(
        -13,
        174,
        80,
        box(-58, -36, 116, 72, 15, g) + dot(-28, 0, 15) + path("M-3 -6H39M-3 7H19", white, 5),
      ) + turn(9, 220, 95, dot(0, 0, 28, white) + path("M0 15C-36 -7 -8 -22 0 -10C8 -22 36 -7 0 15", d)),
    () =>
      turn(
        7,
        178,
        75,
        box(-68, -43, 136, 86, 14, night) +
          path("M-53 22 -31 -9 -11 5 9 -21 27 -8 53 -26", l, 5) +
          dot(53, -26, 6),
      ) + turn(-9, 228, 98, dot(0, 0, 27, g) + path("M-8 7 0 -10 9 7Z", white, 4)),
  ][i]();
  return `<svg class="art" aria-hidden="true" viewBox="0 0 360 154"><defs><linearGradient id="ink${i}" x2=".45" y2="1"><stop stop-color="${l}"/><stop offset="1" stop-color="${d}"/></linearGradient><pattern id="grid${i}" width="22" height="22" patternUnits="userSpaceOnUse"><path d="M0 22V0H22" fill="none" stroke="white" opacity=".42"/></pattern><filter id="shadow${i}" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="7" stdDeviation="6" flood-color="${d}" flood-opacity=".24"/></filter></defs>${box(
    0,
    0,
    360,
    154,
    0,
    bg,
  )}${box(0, 0, 360, 154, 0, "url(#grid" + i + ")")}${sparkle(79, 42, 11)}${sparkle(279, 103, 8)}${dot(
    267,
    34,
    3,
  )}<g filter="url(#shadow${i})">${art}</g></svg>`;
}
