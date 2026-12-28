/**
 * CSS color strings to numbers: `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `rgb()`, `rgba()`, `hsl()`
 * and `hsla()` with commas or, as in `hsl(120deg 60% 40% / 0.5)`, with spaces, the CSS color names
 * and `transparent`. It reads the colors d3-color knows (all but those with spaces) to the same
 * values (`parse-color.test.ts` compares them). d3-color itself is one
 * file with Lab and HCL colors, which every page would download.
 */

/** Red, green and blue on 0–255 (not rounded or clamped), opacity on 0–1. */
export type ParsedColor = readonly [r: number, g: number, b: number, opacity: number];

/** `name:hex` of every CSS color name; leading zeros are left out. */
const NAMES =
  'aliceblue:f0f8ff antiquewhite:faebd7 aqua:ffff aquamarine:7fffd4 azure:f0ffff beige:f5f5dc ' +
  'bisque:ffe4c4 black:0 blanchedalmond:ffebcd blue:ff blueviolet:8a2be2 brown:a52a2a ' +
  'burlywood:deb887 cadetblue:5f9ea0 chartreuse:7fff00 chocolate:d2691e coral:ff7f50 ' +
  'cornflowerblue:6495ed cornsilk:fff8dc crimson:dc143c cyan:ffff darkblue:8b darkcyan:8b8b ' +
  'darkgoldenrod:b8860b darkgray:a9a9a9 darkgreen:6400 darkgrey:a9a9a9 darkkhaki:bdb76b ' +
  'darkmagenta:8b008b darkolivegreen:556b2f darkorange:ff8c00 darkorchid:9932cc ' +
  'darkred:8b0000 darksalmon:e9967a darkseagreen:8fbc8f darkslateblue:483d8b ' +
  'darkslategray:2f4f4f darkslategrey:2f4f4f darkturquoise:ced1 darkviolet:9400d3 ' +
  'deeppink:ff1493 deepskyblue:bfff dimgray:696969 dimgrey:696969 dodgerblue:1e90ff ' +
  'firebrick:b22222 floralwhite:fffaf0 forestgreen:228b22 fuchsia:ff00ff gainsboro:dcdcdc ' +
  'ghostwhite:f8f8ff gold:ffd700 goldenrod:daa520 gray:808080 green:8000 greenyellow:adff2f ' +
  'grey:808080 honeydew:f0fff0 hotpink:ff69b4 indianred:cd5c5c indigo:4b0082 ivory:fffff0 ' +
  'khaki:f0e68c lavender:e6e6fa lavenderblush:fff0f5 lawngreen:7cfc00 lemonchiffon:fffacd ' +
  'lightblue:add8e6 lightcoral:f08080 lightcyan:e0ffff lightgoldenrodyellow:fafad2 ' +
  'lightgray:d3d3d3 lightgreen:90ee90 lightgrey:d3d3d3 lightpink:ffb6c1 lightsalmon:ffa07a ' +
  'lightseagreen:20b2aa lightskyblue:87cefa lightslategray:778899 lightslategrey:778899 ' +
  'lightsteelblue:b0c4de lightyellow:ffffe0 lime:ff00 limegreen:32cd32 linen:faf0e6 ' +
  'magenta:ff00ff maroon:800000 mediumaquamarine:66cdaa mediumblue:cd mediumorchid:ba55d3 ' +
  'mediumpurple:9370db mediumseagreen:3cb371 mediumslateblue:7b68ee mediumspringgreen:fa9a ' +
  'mediumturquoise:48d1cc mediumvioletred:c71585 midnightblue:191970 mintcream:f5fffa ' +
  'mistyrose:ffe4e1 moccasin:ffe4b5 navajowhite:ffdead navy:80 oldlace:fdf5e6 olive:808000 ' +
  'olivedrab:6b8e23 orange:ffa500 orangered:ff4500 orchid:da70d6 palegoldenrod:eee8aa ' +
  'palegreen:98fb98 paleturquoise:afeeee palevioletred:db7093 papayawhip:ffefd5 ' +
  'peachpuff:ffdab9 peru:cd853f pink:ffc0cb plum:dda0dd powderblue:b0e0e6 purple:800080 ' +
  'rebeccapurple:663399 red:ff0000 rosybrown:bc8f8f royalblue:4169e1 saddlebrown:8b4513 ' +
  'salmon:fa8072 sandybrown:f4a460 seagreen:2e8b57 seashell:fff5ee sienna:a0522d ' +
  'silver:c0c0c0 skyblue:87ceeb slateblue:6a5acd slategray:708090 slategrey:708090 ' +
  'snow:fffafa springgreen:ff7f steelblue:4682b4 tan:d2b48c teal:8080 thistle:d8bfd8 ' +
  'tomato:ff6347 turquoise:40e0d0 violet:ee82ee wheat:f5deb3 white:ffffff whitesmoke:f5f5f5 ' +
  'yellow:ffff00 yellowgreen:9acd32';

let named: Map<string, number> | undefined;

const HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/;
const FUNCTION = /^(rgb|hsl)(a?)\(([^()]*)\)$/;
const INTEGER = /^\s*[+-]?\d+\s*$/;
const NUMBER = /^\s*[+-]?(?:\d*\.)?\d+(?:e[+-]?\d+)?\s*$/;
const PERCENT = /^\s*[+-]?(?:\d*\.)?\d+(?:e[+-]?\d+)?%\s*$/;
/** `120deg 60% 40% / 0.5`: three parts with spaces between them, and maybe an opacity. */
const SPACED = /^\s*([^\s/,]+)\s+([^\s/,]+)\s+([^\s/,]+)\s*(?:\/\s*([^\s/,]+)\s*)?$/;

/** One channel of an HSL color; `h` in degrees from the channel's own peak. */
function hue(h: number, low: number, high: number): number {
  const x = ((h % 360) + 360) % 360;
  if (x < 60) return low + ((high - low) * x) / 60;
  if (x < 180) return high;
  return x < 240 ? low + ((high - low) * (240 - x)) / 60 : low;
}

/** The color `value` names, or `undefined` if it is none. */
export function parseColor(value: string): ParsedColor | undefined {
  const text = value.trim().toLowerCase();
  if (HEX.test(text)) {
    const digits = text.slice(1);
    const wide = digits.length > 4;
    const at = (i: number): number =>
      parseInt(wide ? digits.slice(2 * i, 2 * i + 2) : digits.charAt(i).repeat(2), 16);
    return [at(0), at(1), at(2), digits.length % 4 ? 1 : at(3) / 255];
  }
  const call = FUNCTION.exec(text);
  if (call) {
    const spaced = SPACED.exec(call[3]!);
    const parts = spaced ? spaced.slice(1) : call[3]!.split(',');
    const opacity = parts[3];
    if (!spaced && parts.length !== (call[2] ? 4 : 3)) return;
    if (opacity && !NUMBER.test(spaced ? opacity.replace(/%$/, '') : opacity)) return;
    const all = (kind: RegExp, from: number): boolean =>
      parts.slice(from, 3).every((part) => kind.test(part));
    const [a, b, c] = parts.map(parseFloat) as [number, number, number];
    const alpha = opacity ? parseFloat(opacity) / (opacity.endsWith('%') ? 100 : 1) : 1;
    if (call[1] === 'rgb') {
      if (all(spaced ? NUMBER : INTEGER, 0)) return [a, b, c, alpha];
      if (!all(PERCENT, 0)) return;
      return [(a * 255) / 100, (b * 255) / 100, (c * 255) / 100, alpha];
    }
    if (!NUMBER.test(spaced ? parts[0]!.replace(/deg$/, '') : parts[0]!) || !all(PERCENT, 1))
      return;
    const light = c / 100;
    const saturation = light <= 0 || light >= 1 ? 0 : Math.max(0, b / 100);
    const high = light + Math.min(light, 1 - light) * saturation;
    const low = 2 * light - high;
    const channel = (shift: number): number => 255 * hue(a + shift, low, high);
    return [channel(120), channel(0), channel(-120), alpha];
  }
  if (text === 'transparent') return [0, 0, 0, 0];
  named ??= new Map(
    NAMES.split(' ').map((entry) => {
      const [name, hex] = entry.split(':') as [string, string];
      return [name, parseInt(hex, 16)];
    }),
  );
  const rgb = named.get(text);
  return rgb === undefined ? undefined : [rgb >> 16, (rgb >> 8) & 255, rgb & 255, 1];
}
