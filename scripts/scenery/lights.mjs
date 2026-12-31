// Six kinds of light. Colours are [shadow, lit] pairs; the renderer grades every surface between them.
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const pair = (a, b) => [hex(a), hex(b)];
const unit = (v) => {
  const l = Math.hypot(...v);
  return v.map((c) => c / l);
};

export const lights = {
  dawn: {
    // 4:00 - 5:59, moonset, blue hour
    sun: unit([-0.62, 0.42, -0.5]), key: 0.86, fill: 0.5,
    snow: pair('#2c4166', '#a3b9d8'), rock: pair('#101c36', '#43597f'), alpine: pair('#0f1d33', '#2d4560'), forest: pair('#0a1628', '#21384f'),
    haze: hex('#4a6288'), hazeHigh: hex('#31466c'), ground: hex('#0a1426'),
    trail: hex('#7f93b3'),
    glow: { at: [0.3, 0.5], size: 0.5, color: hex('#8fa3bd'), gain: 0.34 },
    fog: 1.0, mist: 0.62, cloud: { lit: hex('#5b7197'), dark: hex('#2b3d5f'), cover: 0.5, alpha: 0.42 },
  },
  morning: {
    // 6:00 - 11:59, sun clearing the western shoulder
    sun: unit([-0.86, 0.4, -0.36]), key: 1.12, fill: 0.5,
    snow: pair('#9db3c4', '#fff2d9'), rock: pair('#5b6e79', '#cdb091'), alpine: pair('#4f6f60', '#a3ad72'), forest: pair('#2b4a45', '#75905a'),
    haze: hex('#fbdfb4'), hazeHigh: hex('#d9dccd'), ground: hex('#36544a'),
    trail: hex('#e9d3a8'),
    glow: { at: [0.36, 0.47], size: 0.42, color: hex('#ffe3a6'), gain: 0.78 },
    fog: 1.02, mist: 0.72, cloud: { lit: hex('#fff3dc'), dark: hex('#e6c3a6'), cover: 0.46, alpha: 0.72 },
  },
  afternoon: {
    // 12:00 - 16:59, high clear light
    sun: unit([-0.46, 0.78, -0.46]), key: 1.08, fill: 0.58,
    snow: pair('#8fb0cf', '#ffffff'), rock: pair('#54708a', '#c4c0b2'), alpine: pair('#4b7365', '#a5b678'), forest: pair('#27504b', '#6b935f'),
    haze: hex('#d5e8f1'), hazeHigh: hex('#a9cbe2'), ground: hex('#2f594f'),
    trail: hex('#e6dcc2'),
    glow: { at: [0.24, 0.1], size: 0.5, color: hex('#ffffff'), gain: 0.2 },
    fog: 0.86, mist: 0.4, cloud: { lit: hex('#ffffff'), dark: hex('#bcd2e2'), cover: 0.56, alpha: 0.95 },
  },
  evening: {
    // 17:00 - 18:59, sunset from the right
    sun: unit([0.88, 0.3, -0.36]), key: 1.16, fill: 0.44,
    snow: pair('#8a7f9c', '#ffd8a6'), rock: pair('#54495e', '#e39460'), alpine: pair('#434a5a', '#b98a5e'), forest: pair('#212d3d', '#736452'),
    haze: hex('#eeb591'), hazeHigh: hex('#d3a19a'), ground: hex('#252a39'),
    trail: hex('#f0b987'),
    glow: { at: [0.9, 0.5], size: 0.46, color: hex('#ffd08a'), gain: 0.86 },
    fog: 1.0, mist: 0.6, cloud: { lit: hex('#ffcf9d'), dark: hex('#c27f80'), cover: 0.55, alpha: 0.86 },
  },
  night: {
    // 19:00 - 22:59, moonlight from the right
    sun: unit([0.6, 0.6, -0.5]), key: 0.92, fill: 0.44,
    snow: pair('#22365a', '#b4c6de'), rock: pair('#0c172d', '#435b83'), alpine: pair('#0c1930', '#2b4261'), forest: pair('#081222', '#1d334b'),
    haze: hex('#2f486e'), hazeHigh: hex('#1f3357'), ground: hex('#081020'),
    trail: hex('#6f88ad'),
    glow: { at: [0.86, 0.14], size: 0.42, color: hex('#8ba4c6'), gain: 0.24 },
    fog: 0.92, mist: 0.5, cloud: { lit: hex('#4c6488'), dark: hex('#1b2d4d'), cover: 0.42, alpha: 0.42 },
  },
  midnight: {
    // 23:00 - 3:59, nearly nothing but starlight
    sun: unit([0.34, 0.8, -0.5]), key: 0.7, fill: 0.36,
    snow: pair('#131f36', '#697d9c'), rock: pair('#070d1a', '#24344f'), alpine: pair('#070e1b', '#182840'), forest: pair('#050a14', '#101d2f'),
    haze: hex('#14223c'), hazeHigh: hex('#0e182c'), ground: hex('#04080f'),
    trail: hex('#33445f'),
    glow: { at: [0.88, 0.1], size: 0.36, color: hex('#5c7293'), gain: 0.14 },
    fog: 0.84, mist: 0.42, cloud: { lit: hex('#22324c'), dark: hex('#0d1729'), cover: 0.36, alpha: 0.3 },
  },
};
